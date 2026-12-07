import { afterEach, describe, expect, it, vi } from "vitest";
import { restore, restoreAtEnd, strip } from "./layout-morph-strip";

interface Ending {
  readonly finished: Promise<Animation>;
  readonly end: () => void;
  readonly animation: Animation;
}

/** An animation on `pseudo` whose `finished` settles when `end` is called. */
function ending(pseudo: string | null): Ending {
  let end = (): void => undefined;
  const finished = new Promise<Animation>((resolve) => {
    end = () => {
      resolve(animation);
    };
  });
  const animation = { effect: { pseudoElement: pseudo }, finished } as unknown as Animation;
  return { finished, end, animation };
}

/** A part that records whether its surface is held away. */
function part(): { readonly element: HTMLElement; readonly held: () => boolean } {
  let held = false;
  const element = {
    animate: () => {
      held = true;
      return {
        pause: () => undefined,
        cancel: () => {
          held = false;
        },
      };
    },
  } as unknown as HTMLElement;
  return { element, held: () => held };
}

const settled = async (): Promise<void> => {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
};

describe("layout morph surfaces", () => {
  afterEach(() => {
    restore();
    vi.unstubAllGlobals();
  });

  it("gives the surfaces back and ends the transition in the step its last animation ends", async () => {
    const first = ending("::view-transition-group(glide-1)");
    const last = ending("::view-transition-old(glide-2)");
    const other = ending(null);
    vi.stubGlobal("document", { getAnimations: () => [first.animation, other.animation, last.animation] });
    const card = part();
    strip([card.element]);
    const skipTransition = vi.fn();
    restoreAtEnd({ skipTransition } as unknown as ViewTransition, () => true);
    first.end();
    await settled();
    expect(card.held()).toBe(true);
    expect(skipTransition).not.toHaveBeenCalled();
    last.end();
    await settled();
    expect(card.held()).toBe(false);
    expect(skipTransition).toHaveBeenCalledOnce();
  });

  it("leaves a transition alone once another has replaced it", async () => {
    const only = ending("::view-transition-group(glide-1)");
    vi.stubGlobal("document", { getAnimations: () => [only.animation] });
    const card = part();
    strip([card.element]);
    const skipTransition = vi.fn();
    restoreAtEnd({ skipTransition } as unknown as ViewTransition, () => false);
    only.end();
    await settled();
    expect(card.held()).toBe(true);
    expect(skipTransition).not.toHaveBeenCalled();
  });
});
