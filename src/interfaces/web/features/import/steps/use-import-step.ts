import type { RefObject } from "preact";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { useStepCamera } from "../../../shared/motion/step/step-camera";

/**
 * Slides one stage of adding a statement out as the next one slides in, as the weeks in Expenses do: on to the left, and
 * back to the right. `place` sorts as text in the order the stages come, and `shown` finds what of the sheet belongs to the
 * stage on it.
 */
export function useImportStep(sheet: RefObject<HTMLElement | null>, place: string, shown: string): void {
  useStepCamera(sheet, place, [shown], usePrivacy());
}
