import { useEffect, useState } from "preact/hooks";
import { holdsUnsavedWork } from "../../shared/hooks/use-leave-guard";
import { browserPrivacyStorage } from "../app-model";
import { buildLabelOf } from "./build-label";
import { watchForUpdate } from "./service-worker";
import { updateSeen } from "./update-notice";

/** A newer version that waits for the person, and the one that was just installed. `page` is the page shown. */
export function useAppUpdate(page: string) {
  // A newer version of the app swaps in by itself when nobody could notice; otherwise it waits for the person's choice.
  const [apply, setApply] = useState<(() => void) | null>(null);
  // Told once, after the start that follows an update, which version is now running.
  const [build] = useState(() => buildLabelOf(document));
  const [updatedFrom] = useState(() => updateSeen(browserPrivacyStorage, build));
  // The notice stays on the page the app opened on, and leaves with it.
  const [openedOn] = useState(page);
  const [acknowledged, setAcknowledged] = useState(false);
  useEffect(() => {
    if (page !== openedOn) setAcknowledged(true);
  }, [page, openedOn]);
  useEffect(
    () =>
      watchForUpdate((ready) => {
        setApply(() => ready);
      }, holdsUnsavedWork),
    [],
  );
  return { apply, updatedTo: updatedFrom !== null && !acknowledged ? build : null };
}
