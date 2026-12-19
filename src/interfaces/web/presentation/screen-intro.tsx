import type { ComponentChildren, JSX } from "preact";

/**
 * The one sentence under a page's title that says what the page is for. The top bar names the page; this line says what
 * it does, in the same place, size and colour on every screen. Keep it to one plain sentence, ended with a full stop.
 *
 * @catalogue Messages and status
 * @instead a lead paragraph written for one screen
 */
export function ScreenIntro(props: { readonly children: ComponentChildren; readonly class?: string }): JSX.Element {
  return <p class={["screen-intro", "cell-12", props.class].filter(Boolean).join(" ")}>{props.children}</p>;
}
