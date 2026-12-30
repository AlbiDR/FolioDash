import { useEffect } from "preact/hooks";
import { armGestureRenewal } from "../../../../adapters/browser/connection/gesture-renewal";
import { watchGoogleFreshness } from "../../../../adapters/browser/connection/google-freshness";
import { prepareGoogleIdentity } from "../../../../adapters/browser/connection/google-identity";
import { watchOtherWindows } from "./browser-session";
import type { Session } from "./session";
import { DRIVE_FILE_SCOPE } from "./stack/session-policy";

/** Keeps the connection to Google fresh while the app is open, without a window of its own and without touching a draft. */
export function useGoogleAccess(props: {
  /** The session on screen, which in demo mode is the made-up one. */
  readonly session: Session;
  /** The person's own session. */
  readonly own: Session;
  readonly clientId: string;
  readonly inDemo: boolean;
  /** A spreadsheet of the person's own is connected on this device. */
  readonly remembered: boolean;
  /** A review or a draft is open, so nothing is read again under it. */
  readonly held: boolean;
}): void {
  const { session, own, clientId, inDemo, remembered, held } = props;
  useEffect(
    () =>
      watchGoogleFreshness(
        () => session.refreshIfNeeded(),
        () => held,
      ),
    [session, held],
  );
  // A remembered connection loads Google's script and builds its token client ahead of time, so the first
  // renewal can start inside a click. The signed-out demo never loads it.
  useEffect(() => {
    if (remembered && clientId !== "") prepareGoogleIdentity(clientId, DRIVE_FILE_SCOPE);
  }, [remembered, clientId]);
  // Google access lasts an hour and its window needs a click, so it is renewed quietly on the next click,
  // naming the remembered account. Drafts being edited pause only the check that follows, never the renewal.
  useEffect(
    () =>
      armGestureRenewal(
        document,
        {
          needed: () => navigator.onLine && session.needsRenewal(),
          renew: () => {
            void session.renewFromGesture({ sync: !held });
          },
        },
        navigator.userActivation,
      ),
    [session, held],
  );
  useEffect(() => {
    const resume = (): void => {
      session.resumeRenewal();
    };
    window.addEventListener("online", resume);
    return () => {
      window.removeEventListener("online", resume);
    };
  }, [session]);
  // Another window of this browser (a tab, or the installed app) may renew access or forget the device.
  useEffect(
    () =>
      watchOtherWindows({
        adopt: () => {
          if (own.adoptStoredAccess() && !(inDemo || held)) void own.refreshIfNeeded();
        },
        forgotten: () => {
          own.forgetFromElsewhere();
        },
      }),
    [own, inDemo, held],
  );
}
