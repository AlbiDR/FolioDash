import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { ConnectOutcome } from "../../../../../applications/session/session-model";
import "../../../shared/tokens.css";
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
  expect(sentence()).toBe("This is a sample portfolio. Continue with Google to see your own statements.");
  expect(sentence()).not.toContain("Set up Google");
  expect((host.querySelector(".demo-notice > button") as HTMLButtonElement).disabled).toBe(false);
  const privacy = host.querySelector(".demo-notice-privacy") as HTMLAnchorElement;
  expect(privacy.getAttribute("href")).toBe("./privacy/");
  expect(privacy.target).toBe("_blank");
  expect(privacy.rel).toBe("noopener");
});

it("asks to set Google up first, in the same second sentence, when no client is configured", () => {
  render(
    <DemoNotice
      thing="set of checkpoints"
      next="record your own checkpoints"
      clientConfigured={false}
      connect={neverSettles}
    />,
    host,
  );
  expect(sentence()).toBe(
    "This is a sample set of checkpoints. Set up Google on Your data to record your own checkpoints.",
  );
  expect(host.querySelector(".demo-notice > p a")?.getAttribute("href")).toBe("#connection");
  expect((host.querySelector(".demo-notice > button") as HTMLButtonElement).disabled).toBe(true);
});

it("points below and offers no button or privacy link where the screen connects itself", () => {
  render(<DemoNotice thing="connection" next="use your own data" clientConfigured />, host);
  expect(sentence()).toBe("This is a sample connection. Continue with Google below to use your own data.");
  expect(host.querySelector(".demo-notice > button")).toBeNull();
  expect(host.querySelector(".demo-notice-privacy")).toBeNull();
});

it("keeps the first sentence while the Google sign-in is open", async () => {
  render(<DemoNotice thing="fund" next="see your own funds" clientConfigured connect={neverSettles} />, host);
  (host.querySelector(".demo-notice > button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(sentence()).toBe("This is a sample fund. Complete the Google sign-in to continue.");
  });
  expect(host.querySelector(".demo-notice")?.getAttribute("data-busy")).toBe("true");
});
