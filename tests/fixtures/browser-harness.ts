// What every synthetic browser fixture shares: the element it renders into and the setup error the audits look for.

/** The page's `#root` element, which each fixture page provides. */
export function syntheticRoot(): HTMLElement {
  const root = document.getElementById("root");
  if (root === null) throw new Error("Synthetic mount missing");
  return root;
}

/** Shows a setup failure as `Synthetic setup error: …`, the text every browser audit checks for. */
export function showSetupError(error: unknown): void {
  const target = document.getElementById("root") ?? document.body;
  target.textContent = `Synthetic setup error: ${error instanceof Error ? error.message : String(error)}`;
}
