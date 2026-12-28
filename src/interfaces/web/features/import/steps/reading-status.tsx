import type { JSX } from "preact";
import { LiveStatus } from "../../../shared/controls/live-status";
import { Notice } from "../../../shared/controls/notice";
import { ShowWhen } from "../../../shared/ui/show-when";

/** Says that the chosen file is being read, and that problems were found in it. */
export function ReadingStatus(props: { readonly reading: boolean; readonly problems: boolean }): JSX.Element {
  return (
    <LiveStatus as="div" busy={props.reading} class="status">
      <ShowWhen value={props.reading}>
        <Notice tone="busy" role="static">
          <p>Reading and checking the file…</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={props.problems}>
        <Notice tone="warning" role="static">
          <p>The file was checked. It has problems, described below.</p>
        </Notice>
      </ShowWhen>
    </LiveStatus>
  );
}
