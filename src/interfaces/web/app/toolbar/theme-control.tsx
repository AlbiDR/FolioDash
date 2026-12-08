import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { useMediaQuery } from "../../shared/ui/use-media-query";
import { browserPrivacyStorage } from "../app-model";
import {
  THEME_KEY,
  type ThemeChoice,
  applyThemeChoice,
  readThemeChoice,
  resolvedTheme,
  writeThemeChoice,
} from "../platform/system-theme";
import { ThemeSwitch } from "./theme-switch";

/**
 * The toolbar's theme control, which owns the person's theme. Only it draws again when the theme changes: every colour
 * follows the root's `data-theme` (shared/tokens.css), so the page itself has nothing to draw, and the change commits at
 * once inside the circle reveal (theme-morph.ts).
 */
export function ThemeControl(): JSX.Element {
  // System by default; a chosen light or dark is kept on this device and drawn from the first frame (index.html).
  const [theme, setTheme] = useState<ThemeChoice>(() => readThemeChoice(browserPrivacyStorage));
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const adopt = (choice: ThemeChoice): void => {
    applyThemeChoice(choice);
    setTheme(choice);
  };
  // A choice made in another tab of the app applies here too.
  useEffect(() => {
    const follow = (event: StorageEvent): void => {
      if (event.key !== null && event.key !== THEME_KEY) return;
      adopt(readThemeChoice(browserPrivacyStorage));
    };
    window.addEventListener("storage", follow);
    return () => {
      window.removeEventListener("storage", follow);
    };
  }, []);
  return (
    <ThemeSwitch
      choice={theme}
      shown={resolvedTheme(theme, systemDark)}
      system={resolvedTheme("system", systemDark)}
      onChoose={(choice) => {
        writeThemeChoice(browserPrivacyStorage, choice);
        adopt(choice);
      }}
    />
  );
}
