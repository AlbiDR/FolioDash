import type { JSX } from "preact";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { ScreenIntro } from "../../../presentation/screen-intro";
import { ShowWhen } from "../../../shared/ui/show-when";
import { type Step, StepTrail, type StepWay } from "./step-trail";

/** What the import page says above its sheet: the longer way in it is on, or where the history stands, and the steps. */
export function ImportHeader(props: {
  /** Empty on the page's own first look, which needs no title that is seen. */
  readonly title: string;
  readonly latest: IsoDate | undefined;
  readonly connected: boolean;
  readonly replacing: boolean;
  /** Null before a way in is chosen. */
  readonly step: Step | null;
  readonly way: StepWay;
}): JSX.Element {
  const { title, latest } = props;
  return (
    <div class="import-header">
      {title === "" && (
        <h2 id="import-heading" class="visually-hidden">
          New statement
        </h2>
      )}
      <div class="import-title">
        <ShowWhen value={title}>
          {(words) => (
            <h2 id="import-heading" class="import-heading">
              {words}
            </h2>
          )}
        </ShowWhen>
        <ShowWhen value={title === "" && !props.replacing && props.step === null}>
          {() => (
            <ScreenIntro class="import-context">
              {latest !== undefined
                ? `Latest statement: ${formatDateLong(latest)}.`
                : props.connected
                  ? "Your first statement. Have ready how much you have put into each fund."
                  : "For your first statement, have ready how much you have put into each fund."}
            </ScreenIntro>
          )}
        </ShowWhen>
      </div>
      <ShowWhen value={props.step}>{(step) => <StepTrail step={step} way={props.way} />}</ShowWhen>
    </div>
  );
}
