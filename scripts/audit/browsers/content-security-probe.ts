// What the page's Content Security Policy lets through, asked of the browser itself (docs/operations/content-security-policy.md).
// The audit's network block does not matter here: a browser judges the policy before it sends anything, and says so in an event.

import type { BrowserContext } from "playwright";

interface Asked {
  readonly inline: boolean;
  readonly refused: readonly string[];
}

const NEEDED = [
  "https://sheets.googleapis.com/v4/spreadsheets/synthetic",
  "https://www.googleapis.com/drive/v3/files",
  "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",
  "https://accounts.google.com/gsi/log",
  "https://oauth2.googleapis.com/revoke",
];
const FOREIGN = ["https://example.com/collect", "https://www.googleapis.com/upload/drive/v3/files"];
const SIGN_IN_SCRIPT = "https://accounts.google.com/gsi/client";
const FOREIGN_SCRIPT = "https://example.com/code.js";

/** What is wrong with the policy in this browser, in words; empty when it allows what the app needs and nothing else. */
export async function policyProblems(context: BrowserContext, url: string): Promise<string[]> {
  // A page of its own, so the refusals it provokes are not read as faults of the audited page.
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const asked = await page.evaluate(
      async ({ requests, scripts }): Promise<Asked> => {
        const refused: string[] = [];
        document.addEventListener("securitypolicyviolation", (event) => refused.push(event.blockedURI));
        await Promise.all(requests.map((address) => fetch(address).catch(() => undefined)));
        await Promise.all(
          scripts.map(
            (address) =>
              new Promise<void>((done) => {
                const script = document.createElement("script");
                script.onload = script.onerror = () => {
                  done();
                };
                script.src = address;
                document.head.append(script);
              }),
          ),
        );
        const inline = document.createElement("script");
        inline.textContent = "document.documentElement.dataset.slipped = 'yes'";
        document.head.append(inline);
        // The events are delivered in tasks of their own, after the requests have failed.
        await new Promise((done) => setTimeout(done, 200));
        return { inline: document.documentElement.dataset["slipped"] === "yes", refused };
      },
      { requests: [...NEEDED, ...FOREIGN], scripts: [SIGN_IN_SCRIPT, FOREIGN_SCRIPT] },
    );
    // An engine may report only the origin of a refused address, so each is matched by what it starts with.
    const wasRefused = (address: string): boolean =>
      asked.refused.some((uri) => uri !== "" && uri !== "inline" && address.startsWith(uri));
    return [
      ...[...NEEDED, SIGN_IN_SCRIPT].filter((address) => asked.refused.includes(address)).map((a) => `it refuses ${a}`),
      ...[...FOREIGN, FOREIGN_SCRIPT].filter((address) => !wasRefused(address)).map((a) => `it lets ${a} through`),
      ...(asked.inline ? ["it runs an inline script it was never told of"] : []),
    ];
  } finally {
    await page.close();
  }
}
