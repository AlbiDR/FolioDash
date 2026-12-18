import type { JSX } from "preact";
import { Presence } from "./presence";

/** A value that leaves nothing to show. */
type Nothing = undefined | null | false | "" | readonly [];

/** Zero counts as something to show, because an amount of 0,00 is a figure; an empty text or list holds nothing. */
function isSomething<T>(value: T): value is Exclude<T, Nothing> {
  return !(
    value === undefined ||
    value === null ||
    value === false ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * Content that is there only while its value is: an error, a message, a list, or a plain yes or no. The condition is
 * written once, and the content comes and goes with Presence's motion.
 *
 * The content is an element, or a function that receives the value without its empty cases. The function runs only while
 * there is something to show, so content that reads or works out anything is a function. What is leaving keeps its last
 * words and can no longer be used, but still follows the privacy choice: a figure inside is an `Amount`, never plain text.
 *
 * @catalogue Messages and status
 * @instead `{value && ...}` for an error, message or list that comes and goes
 */
export function ShowWhen<T>(props: {
  readonly value: T;
  readonly children: JSX.Element | ((value: Exclude<T, Nothing>) => JSX.Element);
  /** Places the wrapper, where the parent lays its children out by class. */
  readonly class?: string;
}): JSX.Element {
  const { value, children } = props;
  const shown = isSomething(value);
  return (
    <Presence show={shown} {...(props.class === undefined ? {} : { class: props.class })}>
      {shown && (typeof children === "function" ? children(value) : children)}
    </Presence>
  );
}
