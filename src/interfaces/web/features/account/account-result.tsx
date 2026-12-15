import type { JSX } from "preact";
import { Presence } from "../../shared/ui/presence";
import type { Message } from "./account-text";
import { Notice } from "../../shared/controls/notice";

export function Result(props: { readonly message: Message | null }): JSX.Element | null {
  return (
    <Presence show={props.message !== null}>
      {props.message !== null && (
        <Notice tone={props.message.good ? "success" : "error"} title={props.message.title}>
          <p>{props.message.body}</p>
        </Notice>
      )}
    </Presence>
  );
}
