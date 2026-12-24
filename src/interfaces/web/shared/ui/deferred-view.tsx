import type { ComponentChildren, JSX } from "preact";
import { Suspense } from "preact/compat";
import { useErrorBoundary, useLayoutEffect, useState } from "preact/hooks";
import { LiveStatus } from "../controls/live-status";
import { Button } from "../controls/actions/button";
import { CardHeader } from "../controls/cards/card-header";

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
      <LiveStatus as="section" class="review-problem" urgent>
        <CardHeader title="This view could not load" />
        <p>Check your connection before reloading. Reloading discards unsaved entries.</p>
        <Button
          level="primary"
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload view
        </Button>
      </LiveStatus>
    );
  }
  return <Suspense fallback={<ViewLoading />}>{props.children}</Suspense>;
}

function ViewLoading(): JSX.Element | null {
  const [visible, setVisible] = useState(false);
  useLayoutEffect(() => {
    // Short chunk loads should leave the shell steady, without flashing a status card.
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  if (!visible) return null;
  return (
    <LiveStatus as="section" class="notice" busy>
      <p>Loading view…</p>
    </LiveStatus>
  );
}
