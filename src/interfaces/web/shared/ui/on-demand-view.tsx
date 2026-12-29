import type { ComponentType, JSX } from "preact";
import { lazy } from "preact/compat";
import { useState } from "preact/hooks";
import { toldWait } from "../hooks/told-wait";
import { untoldLoading } from "../motion/page/page-settled";

export interface OnDemandView<Props> {
  (props: Props): JSX.Element;
  /** Fetches the view, once. After a failure the next call tries again. */
  readonly load: () => Promise<void>;
  readonly loaded: () => boolean;
}

/** The view's code did not arrive, as opposed to a view that arrived and then failed. */
export class ViewNotLoaded extends Error {
  override readonly name = "ViewNotLoaded";
}

/**
 * A view whose code loads apart from the startup file. Once it has loaded it is drawn at once, like any other component.
 * `lazy` alone cannot do that: it always leaves its first frame empty, even when the code is already there. Shown before
 * it has loaded, it waits inside the DeferredView around it.
 *
 * @catalogue Behaviour
 * @instead `lazy` from preact/compat
 */
export function onDemandView<Props extends object>(
  fetchView: () => Promise<ComponentType<Props>>,
): OnDemandView<Props> {
  let view: ComponentType<Props> | null = null;
  let loading: Promise<ComponentType<Props>> | null = null;
  const fetchOnce = (): Promise<ComponentType<Props>> => {
    loading ??= fetchView().then(
      (fetched) => {
        view = fetched;
        return fetched;
      },
      (error: unknown) => {
        loading = null;
        throw new ViewNotLoaded("A view's code could not be loaded.", { cause: error });
      },
    );
    return loading;
  };
  // DeferredView says that it is loading while this waits: at once, or after a moment on the page the app opens with.
  // Each showing waits for itself, so a page left and opened again while its code is on the way does not blink either.
  const waiting = (): ComponentType<Props> =>
    lazy<ComponentType<Props>>(async () => ({
      default: await toldWait(fetchOnce(), () => undefined, untoldLoading()),
    }));
  function View(props: Props): JSX.Element {
    // Kept for as long as the view is shown: changing it when the code arrives would draw the view anew and lose its state.
    const [Shown] = useState<{ readonly view: ComponentType<Props> }>(() => ({ view: view ?? waiting() }));
    return <Shown.view {...props} />;
  }
  return Object.assign(View, {
    load: async () => {
      await fetchOnce();
    },
    loaded: () => view !== null,
  });
}
