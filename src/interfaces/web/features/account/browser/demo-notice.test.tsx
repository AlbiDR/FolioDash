import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import type { ConnectOutcome } from "../../../../../applications/session/session-model";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/content-and-notices.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { DemoNotice } from "../demo-notice";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const neverSettles = (): Promise<ConnectOutcome> => new Promise(() => undefined);

function sentence(): string {
  return (host.querySelector(".demo-notice > p") as HTMLParagraphElement).textContent;
}

it("asks to continue with Google when a Google client is configured", () => {
  render(<DemoNotice thing="portfolio" next="see your own statements" clientConfigured connect={neverSettles} />, host);
  expect(sentence()).toBe("Sample portfolio. Continue with Google to see your own statements.");
  expect(sentence()).not.toContain("Your data");
  expect((host.querySelector(".demo-notice > button") as HTMLButtonElement).disabled).toBe(false);
  expect(host.querySelector(".demo-notice a[href='./privacy/']")).toBeNull();
});

it("sends the person to Your data in one line, with no button, when no client is configured", () => {
  render(
    <DemoNotice
      thing="checkpoint log"
      next="record your own checkpoints"
      clientConfigured={false}
      connect={neverSettles}
    />,
    host,
  );
  expect(sentence()).toBe("Sample checkpoint log. Start your own on Your data.");
  expect(host.querySelector(".demo-notice > p a")?.getAttribute("href")).toBe("#connection");
  expect(host.querySelector(".demo-notice > button")).toBeNull();
});

it("points below and offers no button or privacy link where the screen connects itself", () => {
  render(<DemoNotice thing="connection" next="use your own data" clientConfigured />, host);
  expect(sentence()).toBe("Sample connection. Continue with Google below to use your own data.");
  expect(host.querySelector(".demo-notice > button")).toBeNull();
});

it("keeps the first sentence while the Google sign-in is open", async () => {
  render(<DemoNotice thing="fund" next="see your own funds" clientConfigured connect={neverSettles} />, host);
  (host.querySelector(".demo-notice > button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(sentence()).toBe("Sample fund. Complete the Google sign-in to continue.");
  });
  expect(host.querySelector(".demo-notice")?.getAttribute("data-busy")).toBe("true");
});

it.each([390, 1000])(
  "opens for a failed connection from the height it had, at %i px, and keeps the reason through a second try",
  async (width) => {
    await page.viewport(width, 800);
    document.documentElement.style.setProperty("--time-notice", "60000ms");
    try {
      let fail: (outcome: ConnectOutcome) => void = () => undefined;
      const connect = (): Promise<ConnectOutcome> =>
        new Promise((resolve) => {
          fail = resolve;
        });
      render(<DemoNotice thing="fund" next="see your own funds" clientConfigured connect={connect} />, host);
      const notice = host.querySelector(".demo-notice") as HTMLElement;
      const button = notice.querySelector("button") as HTMLButtonElement;
      const problem = (): string => notice.querySelector(".field-error")?.textContent ?? "";
      /** Every part of the change at one share of its way: the notice, or the room inside it. */
      const holdAt = (share: number): void => {
        for (const part of [notice, notice.querySelector(".presence")])
          for (const animation of part?.getAnimations() ?? []) {
            animation.pause();
            animation.currentTime = share * 60_000;
          }
      };
      button.click();
      await expect.poll(() => button.disabled).toBe(true);
      const waiting = notice.getBoundingClientRect().height;
      fail({ status: "sign-in-failed", reason: "closed" });
      await expect.poll(problem).not.toBe("");
      holdAt(0);
      expect(notice.getBoundingClientRect().height).toBeCloseTo(waiting, 0);
      holdAt(0.9999);
      const whole = notice.getBoundingClientRect().height;
      expect(whole).toBeGreaterThan(waiting + 15);

      await expect.poll(() => button.disabled).toBe(false);
      const reason = problem();
      button.click();
      await expect.poll(() => button.disabled).toBe(true);
      expect(problem()).toBe(reason);
      fail({ status: "sign-in-failed", reason: "closed" });
      await expect.poll(() => button.disabled).toBe(false);
      expect(problem()).toBe(reason);
      expect(notice.getBoundingClientRect().height).toBeCloseTo(whole, 0);
    } finally {
      document.documentElement.style.removeProperty("--time-notice");
    }
  },
);
