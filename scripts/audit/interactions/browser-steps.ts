// Navigation and assertion steps shared by every journey.
import { setTimeout as delay } from "node:timers/promises";
import type { LocalBrowser } from "../../lib/local-browser.ts";
import { counters } from "./state.ts";
import type { surveyStates } from "./survey.ts";
import { SCREEN_HEADINGS, screenArrived } from "../../lib/demo-page.ts";
import { untilSettled, VISIT_SETTLE_CAP, WAIT } from "../../lib/audit-timing.ts";

export type JourneyContext = LocalBrowser & ReturnType<typeof createSteps> & ReturnType<typeof surveyStates>;

export function createSteps({ origin, call, evaluate, waitFor }: LocalBrowser) {
  const check = async (expression: string, label: string): Promise<void> => {
    if ((await evaluate(expression)) !== true) throw new Error(`Interaction regression: ${label}`);
    counters.assertions++;
  };
  const visit = async (route: string, width = 1440, variant = "typical"): Promise<void> => {
    // AUDIT_CPU_THROTTLE=10 slows the page tenfold, which reproduces what a slow device does to frame timing. Off by
    // default; the sidebar flake of 2026-11-27 only appeared this way (docs/design/polished-by-default.md, phase 6 tail).
    await call("Emulation.setCPUThrottlingRate", {
      rate: Math.max(1, Number(process.env["AUDIT_CPU_THROTTLE"] ?? "1")),
    });
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 600,
    });
    await call("Emulation.setTouchEmulationEnabled", { enabled: width < 600 });
    await call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: "light" },
        { name: "prefers-reduced-motion", value: "no-preference" },
      ],
    });
    const url = `${origin}/?demo=${variant}#${route}`;
    await call("Page.navigate", { url });
    await waitFor(
      async () =>
        (await evaluate(screenArrived(url, SCREEN_HEADINGS[route] ?? null, { privacyToggle: true }))) === true,
      route,
    );
    await evaluate(
      "if(document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true')document.querySelector('.privacy-toggle').click()",
    );
    await untilSettled(evaluate, VISIT_SETTLE_CAP);
    await check(
      "document.querySelector('.topbar')?.dataset.source==='demo' && !!document.querySelector('.demo-notice') && !document.querySelector('.status-chip')",
      `${route}: signed-out synthetic boundary`,
    );
  };
  const openDetails = async (): Promise<void> => {
    // A card's detail panel (CardDialog) builds its content on first opening and keeps it. Each is opened, given a frame
    // to render open, and closed with its own button, so its content is in the page without a modal covering it.
    await evaluate(
      "(async()=>{document.querySelectorAll('details').forEach(d=>d.open=true);for(const b of document.querySelectorAll('.card-dialog > button')){b.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));b.parentElement.querySelector('.detail-dialog-close')?.click()}await new Promise(r=>setTimeout(r,400))})()",
    );
    await delay(WAIT.expand);
  };
  return { check, visit, openDetails };
}
