// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../styles/forms-and-buttons.css";
import "../styles/choices-and-files.css";
import "../styles/phone.css";
import type { SessionState } from "../../../../applications/session/session-model";
import type { usePageMotion } from "../../shared/ui/use-page-motion";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import { AppTopbar } from "../app-chrome";
import type { Session } from "../session/session";

const host = document.createElement("div");
host.className = "shell";
host.style.display = "block";
document.body.append(host);
document.body.style.margin = "0";
// The button for the latest version is made in the released app only.
beforeEach(async () => {
  vi.stubEnv("PROD", true);
  await document.fonts.load("600 16px Inter");
});
afterEach(() => {
  render(null, host);
  vi.unstubAllEnvs();
});

function draw(status = true): void {
  render(
    <div class="content">
      <div class="content-inner">
        <PrivacyProvider hidden={false}>
          <AppTopbar
            header={createRef<HTMLElement>()}
            wide
            route={{ name: "checkpoints" }}
            pageTitle="Checkpoints"
            back={{ label: "Back to Portfolio", to: "#overview" }}
            data={{ mode: "signed-in", connection: "connected" } as unknown as SessionState}
            source={status ? ["Sheet needs attention", "Needs attention"] : null}
            reviewLocked={false}
            session={{} as unknown as Session}
            pageMotion={{ finish: () => undefined } as unknown as ReturnType<typeof usePageMotion>}
            updateReady={false}
            updatedTo={null}
            leaveDemo={null}
          />
        </PrivacyProvider>
      </div>
    </div>,
    host,
  );
}

const find = (selector: string): HTMLElement => host.querySelector(selector) as HTMLElement;

/** Gives the bar itself this much room, whatever stands around it. */
function room(rem: number): void {
  const around = host.getBoundingClientRect().width - find(".topbar").getBoundingClientRect().width;
  host.style.width = `calc(${String(rem)}rem + ${String(around)}px)`;
}

/** The room the bar has beside the open sidebar, in rem at the usual text size and at twice it, as measured in the app. */
const ROOM = [63, 48, 45.5, 36, 30, 25, 22, 17];

it("keeps the whole title and every control in the window at any size of its text", async () => {
  draw();
  await page.viewport(1280, 800);
  for (const rem of ROOM) {
    room(rem);
    const at = `${String(rem)}rem`;
    const title = find(".topbar-title h1");
    expect(title.scrollWidth - title.clientWidth, `title, ${at}`).toBeLessThanOrEqual(1);
    expect(find(".topbar").scrollWidth - find(".topbar").clientWidth, `bar, ${at}`).toBeLessThanOrEqual(0);
    expect(find(".privacy-toggle").textContent, `privacy name, ${at}`).toMatch(/hide amounts/i);
  }
});

it("draws the wide bar as before at the usual text size, and the short one with large text", async () => {
  draw(false);
  await page.viewport(1280, 800);
  const shown = (selector: string): boolean => find(selector).getBoundingClientRect().width > 1;
  room(45.5);
  expect([shown(".toggle-label"), shown(".theme-split")]).toEqual([true, true]);
  draw();
  expect(shown(".toggle-label"), "beside a status").toBe(false);
  room(22);
  expect([shown(".toggle-label"), shown(".theme-split"), shown(".theme-one")]).toEqual([false, false, true]);
});
