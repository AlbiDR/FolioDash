import type { ComponentChildren, JSX } from "preact";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { Message } from "../connect-text";
import { Notice } from "../../../shared/controls/notice";

export function Result(props: {
  readonly message: Message | null;
  /** What the person can do about it. */
  readonly action?: ComponentChildren;
}): JSX.Element | null {
  return (
    <ShowWhen value={props.message}>
      {(message) => (
        <Notice
          tone={message.good ? "success" : message.uncertain === true ? "unknown" : "error"}
          title={message.title}
          action={props.action}
        >
          <p>{message.body}</p>
        </Notice>
      )}
    </ShowWhen>
  );
}
