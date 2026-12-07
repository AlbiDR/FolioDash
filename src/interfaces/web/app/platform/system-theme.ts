import type { PrivacyStorage } from "../../presentation/privacy/privacy-choice";

/** The person's theme: the system's light or dark, or one of them chosen for this device. */
export type ThemeChoice = "system" | "light" | "dark";

/** Also read by the pre-paint script in index.html, so a chosen theme is drawn from the first frame. */
export const THEME_KEY = "foliodash.theme.v1";

/** Follows the system unless light or dark was chosen here. Only the choice is kept, never any figure. */
export function readThemeChoice(open: () => PrivacyStorage): ThemeChoice {
  try {
    const stored = open().getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

/** Remembers light or dark; the system choice is the absence of one, so it keeps following later system changes. */
export function writeThemeChoice(
  open: () => PrivacyStorage & { removeItem(key: string): void },
  choice: ThemeChoice,
): void {
  try {
    const store = open();
    if (choice === "system") store.removeItem(THEME_KEY);
    else store.setItem(THEME_KEY, choice);
  } catch {
    // Not remembered on this device; the theme still changes now.
  }
}

/** The theme a choice draws now. */
export function resolvedTheme(choice: ThemeChoice, systemDark: boolean): "light" | "dark" {
  return choice === "system" ? (systemDark ? "dark" : "light") : choice;
}

/**
 * Applies a choice: the `data-theme` attribute on the root decides every light-dark() colour (shared/tokens.css), the
 * color-scheme meta tag tells the browser's own parts, and Android Chrome's single theme-color tag follows the
 * background once it is drawn. That colour is read after the next frame, never while a theme change is being made,
 * so reading it costs no extra style work.
 */
export function applyThemeChoice(choice: ThemeChoice): void {
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (scheme !== null) scheme.content = choice === "system" ? "light dark" : choice;
  if (choice === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", choice);
  requestAnimationFrame(() => {
    setTimeout(syncThemeColour, 0);
  });
}

function syncThemeColour(): void {
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const colour = getComputedStyle(document.body).backgroundColor;
  if (theme !== null && colour !== "") theme.content = colour;
}

/** Keeps the theme-color tag in step with the drawn background when the system theme changes. */
export function watchSystemTheme(): () => void {
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  syncThemeColour();
  preference.addEventListener("change", syncThemeColour);
  // Also refresh on returning from Android settings or a suspended app window.
  document.addEventListener("visibilitychange", syncThemeColour);
  return () => {
    preference.removeEventListener("change", syncThemeColour);
    document.removeEventListener("visibilitychange", syncThemeColour);
  };
}
