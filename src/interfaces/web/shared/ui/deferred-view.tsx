import type { ComponentChildren, JSX } from "preact";
import { Suspense } from "preact/compat";
import { useErrorBoundary, useLayoutEffect, useState } from "preact/hooks";
import { cameFromAnotherPage } from "../motion/page/page-settled";
import { Button } from "../controls/actions/button";
import { CardHeader } from "../controls/cards/card-header";
import { Notice } from "../controls/notice";

/**
 * A screen loaded on demand, with a readable loading state and a way back when loading fails. On-demand screens retain a readable loading and recovery path, including offline failures.
 *
 * @catalogue Layout and navigation
 * @instead a lazily loaded screen without loading and error states
 */
export function DeferredView(props: { readonly children: ComponentChildren }): JSX.Element {
  const failure: unknown = useErrorBoundary()[0];
  if (failure !== undefined && failure !== null) {
    return (
      <Notice
        tone="error"
        action={
          <Button
            level="primary"
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload view
          </Button>
        }
      >
        <CardHeader title="This view could not load" />
        <p>Check your connection before reloading. Reloading discards unsaved entries.</p>
      </Notice>
    );
  }
  return <Suspense fallback={<ViewLoading />}>{props.children}</Suspense>;
}

function ViewLoading(): JSX.Element | null {
  // A press inside the app has already waited with the old page in view, so what is still missing now is said at once.
  const [visible, setVisible] = useState(cameFromAnotherPage);
  useLayoutEffect(() => {
    // On the page the app opens with, a short load leaves the shell steady, without flashing a status card.
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  if (!visible) return null;
  return (
    <Notice tone="busy">
      <p>Loading view…</p>
    </Notice>
  );
}
