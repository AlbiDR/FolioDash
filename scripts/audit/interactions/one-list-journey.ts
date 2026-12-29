// The one list of an import on a synthetic checked device copy: typed months, files, missing months, two versions of a day.
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";
import { scriptLiteral } from "../../lib/page-script.ts";

const FUNDS = [
  { isin: "US0378331005", name: "Synthetic Fund A", fullName: "Synthetic Fund A", firstDate: "2026-02-28" },
  { isin: "AU0000XVGZA3", name: "Synthetic Fund B", fullName: "Synthetic Fund B", firstDate: "2026-02-28" },
];

/** A checked copy of a spreadsheet, as this device keeps it. */
function deviceCopy(): string {
  const holdings = (action: string) =>
    Object.fromEntries(
      FUNDS.map((fund) => [
        fund.isin,
        {
          value: 100000,
          netInvested: 100000,
          moneyIn: 0,
          moneyOut: 0,
          status: "active",
          action,
          cashVerified: true,
          comment: "",
        },
      ]),
    );
  return JSON.stringify({
    version: 1,
    workbook: { id: "synthetic-audit", url: "https://example.invalid/synthetic-audit" },
    ledger: {
      revision: "synthetic-revision",
      funds: FUNDS,
      snapshots: [
        { date: "2026-02-28", fundsSubtotal: 200000, holdings: holdings("Start") },
        { date: "2026-03-31", fundsSubtotal: 200000, holdings: holdings("Keep") },
      ],
    },
    syncedAt: 1,
  });
}

export async function oneListJourney({
  call,
  evaluate,
  waitFor,
  check,
  visit,
  openDetails,
  survey,
}: JourneyContext): Promise<void> {
  const until = (expression: string, label: string): Promise<void> =>
    waitFor(async () => (await evaluate(expression)) === true, label);
  // A part on its way out is inert, and the picture of the step before is only for the eye.
  const press = async (label: string): Promise<void> => {
    const button = `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${scriptLiteral(label)}&&!b.disabled&&!b.closest('[inert],.step-copy'))`;
    await until(`!!${button}`, `the button "${label}"`);
    await evaluate(`${button}.click()`);
    await delay(WAIT.expand);
  };
  const fill = async (selector: string, value: string, at = 0): Promise<void> => {
    const field = `[...document.querySelectorAll(${scriptLiteral(selector)})].filter(n=>!n.closest('[inert],.step-copy'))[${String(at)}]`;
    await until(`!!${field}`, selector);
    await evaluate(
      `(()=>{const n=${field};n.value=${scriptLiteral(value)};n.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    );
    await delay(WAIT.click);
  };

  await visit("import");
  await evaluate(`localStorage.setItem('foliodash.ledger.v1',${JSON.stringify(deviceCopy())})`);
  // A release build has a Google client ID and prepares sign-in for a remembered workbook. This offline fixture never
  // signs in or saves to Google.
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "window.google={accounts:{oauth2:{initTokenClient:()=>({requestAccessToken:()=>{throw new Error('Synthetic audit must not sign in')}})}}}",
  });
  await call("Page.reload", { ignoreCache: true });
  await press("Add several or older statements");
  await survey("One list / empty / desktop");
  await press("Type a month");
  await fill(".type-month input[type=date]", "2025-11-30");
  await survey("One list / type a month / desktop");
  await fill(".type-month input[id*='-value-']", "1.000,00", 0);
  await fill(".type-month input[id*='-value-']", "900,00", 1);
  await press("Add to your history");
  await check(
    "[...document.querySelectorAll('.history-line')].map(n=>n.textContent).join('|').includes('30 November 2025') && document.querySelector('.history-list').textContent.includes('December 2025 to January 2026')",
    "One list: an older month typed by hand is in the list, and the months missing after it are named",
  );
  const page = await call("DOM.getDocument");
  const input = await call("DOM.querySelector", {
    nodeId: (page["root"] as { nodeId: number }).nodeId,
    selector: "#history-more",
  });
  await call("DOM.setFileInputFiles", {
    nodeId: input["nodeId"],
    files: [resolve("dist/acceptance/onboarding/individual/synthetic-bank-2026-01-31.xlsx")],
  });
  await until("document.querySelector('.history-list').textContent.includes('31 January 2026')", "the bank file added");
  await check(
    "document.querySelectorAll('.history-list > li:not([inert]) .history-line').length===3 && !document.querySelector('.history-list').textContent.includes('to January 2026')",
    "One list: a file joins the typed month, and the missing month shrinks to the one left",
  );
  await openDetails();
  await survey("One list / typed, missing and from a file / desktop");
  await press("Type a month");
  await fill(".type-month input[type=date]", "2026-01-31");
  await fill(".type-month input[id*='-value-']", "1.000,00", 0);
  await fill(".type-month input[id*='-value-']", "900,00", 1);
  await press("Add to your history");
  await until("document.body.innerText.includes('Two versions of this day')", "two versions of one day");
  await openDetails();
  await survey("One list / two versions of a day / desktop");
  await press("Keep what I typed");
  await press("Continue");
  await until("!!document.querySelector('.money-page input[type=text]')", "the money of the list");
  await fill(".money-page input[type=text]", "950,00");
  await delay(WAIT.expand);

  await call("Page.reload", { ignoreCache: true });
  await until("document.body.innerText.includes('You have an unfinished import')", "the unfinished import offered");
  await survey("One list / unfinished import / desktop");
  await press("Go on");
  await until(
    "[...document.querySelectorAll('.money-page input[type=text]')].some(n=>n.value==='950,00')",
    "the answer given before the app was closed",
  );
  await press("Back to the list");
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 1, mobile: true });
  await call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await openDetails();
  await survey("One list / typed, missing and from a file / phone");
  await evaluate("document.documentElement.style.fontSize='200%'");
  await check(
    "document.documentElement.scrollWidth<=innerWidth",
    "One list: the phone list has no horizontal overflow at 200% text",
  );
  await press("Type a month");
  await check(
    "document.documentElement.scrollWidth<=innerWidth",
    "One list: the phone form for a month has no horizontal overflow at 200% text",
  );
  await evaluate("document.documentElement.style.fontSize=''");
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await press("Back to the list");
  await check(
    "document.querySelector('.review').getAnimations({subtree:true}).every(a=>a.playState!=='running')",
    "One list: with reduced motion the list is back without a transition",
  );
  await evaluate("localStorage.removeItem('foliodash.ledger.v1');localStorage.removeItem('foliodash.import-draft.v1')");
}
