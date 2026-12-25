// Reduced-motion audit (docs/architecture/cleanstack.md UXC-5): with prefers-reduced-motion set, nothing in the
// real renderer may transition or animate, smooth scrolling is off, and hiding amounts is immediate. Every screen
// of the signed-out synthetic demo is checked at a desktop and a phone width; any finding fails the run.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { createSteps } from "./interactions/browser-steps.ts";
import { REDUCED_MOTION_SETTLE_CAP, untilSettled } from "../lib/audit-timing.ts";

const ROUTES = [
  "overview",
  "months",
  "checkpoints",
  "expenses",
  "activity",
  "import",
  "history",
  "connection",
] as const;
const WIDTHS = [1440, 390] as const;
// Under one millisecond counts as none: it is how a motion rule is switched off without removing it.
const NEGLIGIBLE_MS = 1;

const INSPECT = `(() => {
  const ms = (list) => list.split(",").map((part) => { const s = part.trim(); return s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000; });
  const sig = (el, pseudo) => el.tagName.toLowerCase() + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "") + pseudo;
  const found = new Set();
  for (const el of document.querySelectorAll("*")) {
    for (const pseudo of ["", "::before", "::after"]) {
      const style = getComputedStyle(el, pseudo || null);
      if (style.transitionProperty !== "none" && ms(style.transitionDuration).some((v) => v > ${String(NEGLIGIBLE_MS)})) found.add("transition " + sig(el, pseudo) + " " + style.transitionDuration);
      if (style.animationName !== "none" && ms(style.animationDuration).some((v) => v > ${String(NEGLIGIBLE_MS)})) found.add("animation " + sig(el, pseudo) + " " + style.animationName + " " + style.animationDuration);
    }
  }
  const running = document.getAnimations().filter((a) => a.playState === "running" && a.effect && a.effect.getComputedTiming().activeDuration > ${String(NEGLIGIBLE_MS)}).map((a) => "running " + (a.animationName || a.transitionProperty || "animation"));
  return JSON.stringify({ findings: [...found, ...new Set(running)], smooth: getComputedStyle(document.documentElement).scrollBehavior });
})()`;

/**
 * Opens or closes the sidebar and names every card or chart that is not in its last place, to a pixel, in the first
 * frame drawn after it. A height set by script on every frame is no transition or animation, so INSPECT cannot see it.
 */
const TOGGLE_SIDEBAR = `new Promise((done) => {
  const toggle = document.querySelector(".sidebar-toggle");
  if (toggle === null || toggle.offsetWidth === 0) { done("no sidebar"); return; }
  const parts = [...document.querySelectorAll("main .card, main figure.chart, main svg")];
  const places = () => parts.map((part) => { const box = part.getBoundingClientRect(); return [box.left, box.top + scrollY, box.width, box.height]; });
  const drawn = (then) => requestAnimationFrame(() => { const { port1, port2 } = new MessageChannel(); port1.onmessage = then; port2.postMessage(0); });
  const width = document.querySelector("main").offsetWidth;
  toggle.click();
  drawn(() => {
    const first = places();
    setTimeout(() => {
      const last = places();
      const late = parts.filter((_, index) => first[index].some((value, side) => Math.abs(value - last[index][side]) > 1));
      const names = late.map((part) => part.tagName.toLowerCase() + "." + (part.className.baseVal ?? part.className).trim().split(/\\s+/).slice(0, 3).join("."));
      done(document.querySelector("main").offsetWidth === width ? "the page kept its width" : [...new Set(names)].join(", "));
    }, 600);
  });
})`;

const findings: string[] = [];
let checks = 0;

await withLocalBrowser(
  async (browser) => {
    const { call, evaluate } = browser;
    await call("DOM.enable");
    const steps = createSteps(browser);
    for (const route of ROUTES) {
      for (const width of WIDTHS) {
        await steps.visit(route, width);
        await call("Emulation.setEmulatedMedia", {
          features: [
            { name: "prefers-color-scheme", value: "light" },
            { name: "prefers-reduced-motion", value: "reduce" },
          ],
        });
        await untilSettled(evaluate, REDUCED_MOTION_SETTLE_CAP);
        const where = `${route} / ${width < 600 ? "phone" : "desktop"}`;
        const result = JSON.parse((await evaluate(INSPECT)) as string) as { findings: string[]; smooth: string };
        checks += 2;
        for (const finding of result.findings) findings.push(`${where}: ${finding}`);
        if (result.smooth === "smooth") findings.push(`${where}: smooth scrolling stays on`);
        // Hiding amounts is immediate: right after the toggle nothing is transitioning or animating.
        const immediate = (await evaluate(
          `new Promise((done) => { const toggle = document.querySelector(".privacy-toggle"); toggle.click(); requestAnimationFrame(() => requestAnimationFrame(() => { const slow = document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().activeDuration > ${String(NEGLIGIBLE_MS)}).length; const hidden = toggle.getAttribute("aria-pressed") === "true"; toggle.click(); done(hidden && slow === 0); })); })`,
        )) as boolean;
        checks += 1;
        if (!immediate) findings.push(`${where}: hiding amounts is not immediate`);
        if (width < 600) continue;
        for (const change of ["the sidebar's first change", "its change back"]) {
          const late = (await evaluate(TOGGLE_SIDEBAR)) as string;
          checks += 1;
          if (late !== "") findings.push(`${where}: after ${change}, still settling: ${late}`);
        }
      }
    }
  },
  Number(process.env["FOLIODASH_MOTION_PORT"] ?? 4194),
);

const output = resolve("dist/reduced-motion-audit");
mkdirSync(output, { recursive: true });
writeFileSync(resolve(output, "report.json"), `${JSON.stringify({ checks, findings }, null, 2)}\n`);
if (findings.length > 0) {
  console.error(
    `Reduced-motion audit failed: ${String(findings.length)} findings.\n${findings.slice(0, 40).join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `Reduced-motion audit passed: ${String(ROUTES.length * WIDTHS.length)} screens, ${String(checks)} checks, nothing moves and amounts hide at once.`,
);
