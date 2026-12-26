import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { TurningIcon } from "../../shared/ui/drawings/turning-icon";
import { UPDATE_LIMITS, type UpdateCheck, checkForUpdateNow } from "../platform/service-worker";
import { LiveStatus } from "../../shared/controls/live-status";
import { IconButton } from "../../shared/controls/actions/icon-button";

const UPDATE_WORDS: Readonly<Record<UpdateCheck, string>> = {
  updating: "Loading the latest version…",
  later: "A newer version is ready. It loads when you finish.",
  slow: "A newer version is still downloading. You can load it when it's ready.",
  failed: "The newer version couldn't be downloaded. Try again.",
  current: "This is the latest version",
  offline: "Can't reach the server",
  unavailable: "Updates aren't available here",
};

/** The answers shown as a mark: no update came. */
const FAILED: ReadonlySet<string> = new Set<UpdateCheck>(["offline", "failed", "unavailable"]);

/**
 * Asks the server for the latest version now, so a tester need not reload or wait. A newer version reloads the page;
 * otherwise the answer shows briefly on the button, a tick or a mark, and as its tooltip and status. Production builds only, since development has
 * no service worker, and unavailable while an import or expense review could be lost.
 */
export function UpdateNowButton(props: { readonly locked: boolean; readonly ready?: boolean }): JSX.Element | null {
  const [state, setState] = useState<"idle" | "checking" | UpdateCheck>("idle");
  // The check outlasts a render, so it reads the lock as it is when the new version is ready.
  const locked = useRef(props.locked);
  locked.current = props.locked;
  useEffect(() => {
    if (state === "idle" || state === "checking") return;
    // The reload ends "updating". Where none came, because a review began or the browser ignored it, the arrows stop too.
    const timer = window.setTimeout(
      () => {
        setState("idle");
      },
      state === "updating" ? 2 * UPDATE_LIMITS.takeover : 4000,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [state]);
  if (!import.meta.env.PROD) return null;
  const words =
    state === "idle"
      ? props.ready === true
        ? "A new version is ready. Press to load it."
        : "Get the latest version"
      : state === "checking"
        ? "Checking for a newer version…"
        : UPDATE_WORDS[state];
  const busy = state === "checking" || state === "updating";
  // The accent asks for a press, so it stays while the version loads, and is not there while a review locks the button.
  const waiting = props.ready === true && !props.locked && (state === "idle" || busy);
  return (
    <>
      <IconButton
        label="Get the latest version"
        class="update-now"
        title={props.locked ? "Finish or cancel the review first" : words}
        disabled={props.locked || busy}
        aria-busy={busy}
        data-state={state}
        data-ready={waiting ? "true" : undefined}
        onClick={() => {
          setState("checking");
          void checkForUpdateNow(() => locked.current).then(setState, () => {
            setState("offline");
          });
        }}
      >
        {/* The answer is shown on the button too, for as long as it is kept: the arrows turn into a tick, or into a mark when
            no update came. */}
        <TurningIcon
          size={20}
          icons={["refresh", "check", "alert"]}
          shown={state === "current" ? "check" : FAILED.has(state) ? "alert" : "refresh"}
          working={busy}
        />
      </IconButton>
      <LiveStatus as="span" hidden>
        {state === "idle" ? "" : words}
      </LiveStatus>
    </>
  );
}
