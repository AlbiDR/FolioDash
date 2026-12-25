import type { JSX } from "preact";
import { ShowWhen } from "../../shared/ui/show-when";
import type { Message } from "./account-text";
import { Notice } from "../../shared/controls/notice";

export function Result(props: { readonly message: Message | null }): JSX.Element | null {
  return (
    <ShowWhen value={props.message}>
      {(message) => (
        <Notice
          tone={message.good ? "success" : message.uncertain === true ? "unknown" : "error"}
          title={message.title}
        >
          <p>{message.body}</p>
        </Notice>
      )}
    </ShowWhen>
  );
}
