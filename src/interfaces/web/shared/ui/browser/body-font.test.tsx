import { expect, it } from "vitest";
import "../../tokens.css";

// The body font is shipped with the app (FD-032), so every engine and every runner sets the same text. A path or
// stylesheet change that loses it would leave each engine on its own system font with no other visible failure.
it("draws the body font the app ships, in every weight it uses, at the width of the font it replaced", async () => {
  const text = document.createElement("p");
  text.textContent = "Total portfolio value 55.830,91 €";
  text.style.cssText = "font-family: var(--font-body); font-size: 16px; position: absolute; white-space: nowrap";
  document.body.append(text);
  try {
    for (const weight of [400, 500, 600]) {
      const faces = await document.fonts.load(`${String(weight)} 16px Inter`);
      expect(faces.length, `weight ${String(weight)}`).toBe(1);
      expect(faces[0]?.status).toBe("loaded");
    }
    expect(getComputedStyle(text).fontFamily.startsWith("Inter")).toBe(true);
    expect(document.fonts.check("600 16px Inter")).toBe(true);
    // Scaled to 97%: Inter at its own size sets this line about 3% wider than the system font it replaced.
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
    const face = rules.find(
      (rule) => rule instanceof CSSFontFaceRule && rule.style.getPropertyValue("font-family").includes("Inter"),
    );
    expect(face instanceof CSSFontFaceRule ? face.style.getPropertyValue("size-adjust") : null).toBe("97%");
  } finally {
    text.remove();
  }
});
