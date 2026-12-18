import type { JSX } from "preact";

/**
 * The one link to the privacy policy. The app shell shows it once on every screen (under Your data in the sidebar, and
 * at the end of the page where the sidebar is not shown), so the home page links the policy as Google's brand
 * verification asks, without a link beside every sign-in button. It opens the static policy page in a new tab.
 *
 * @catalogue Layout and navigation
 * @instead a second link to the privacy page
 */
export function PrivacyLink(props: { readonly class?: string }): JSX.Element {
  return (
    <a
      class={props.class === undefined ? "privacy-link" : `privacy-link ${props.class}`}
      href="./privacy/"
      target="_blank"
      rel="noopener"
    >
      Privacy policy
    </a>
  );
}
