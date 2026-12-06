import type { JSX } from "preact";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { Icon } from "./icons";

/**
 * In-page orientation for a long screen, in one band on every screen that has one: each jump scrolls to a section
 * heading and moves focus there without changing the route, so the address bar and bookmarks stay as they are.
 * Links to related screens close the band after a divider. They share the jumps' pill and take a chevron, so a place on
 * this page and a different screen read apart by shape, not by colour or fill.
 */
export function PageNav(props: {
  readonly items: readonly { readonly id: string; readonly label: string }[];
  readonly links?: readonly { readonly href: string; readonly label: string }[];
}): JSX.Element {
  const links = props.links ?? [];
  return (
    <div class="page-nav">
      <nav class="page-nav-jumps" aria-label="On this page">
        <p class="page-nav-label" aria-hidden="true">
          Jump to
        </p>
        <ul>
          {props.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                class="page-nav-item"
                onClick={() => {
                  const target = document.getElementById(item.id);
                  if (target === null) return;
                  // A disclosure is opened first and its summary focused, so the jump lands on readable content.
                  if (target instanceof HTMLDetailsElement) target.open = true;
                  // The page glides to the section; reduced motion jumps at once.
                  target.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
                  if (target instanceof HTMLDetailsElement)
                    target.querySelector("summary")?.focus({ preventScroll: true });
                  else target.focus({ preventScroll: true });
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {links.length > 0 && (
        <nav class="page-nav-links" aria-label="Related screens">
          <ul>
            {links.map((link) => (
              <li key={link.href}>
                <a class="page-nav-item" href={link.href}>
                  <span>{link.label}</span>
                  <Icon name="chevron" size={16} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
