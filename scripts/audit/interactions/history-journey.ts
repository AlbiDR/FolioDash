// Whole-history import and cash movement review journey.
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";

export async function historyJourney({
  call,
  evaluate,
  waitFor,
  check,
  visit,
  openDetails,
  survey,
}: JourneyContext): Promise<void> {
  await visit("history");
  await openDetails();
  const document = await call("DOM.getDocument");
  const input = await call("DOM.querySelector", {
    nodeId: (document["root"] as { nodeId: number }).nodeId,
    selector: "#statement-file",
  });
  await call("DOM.setFileInputFiles", {
    nodeId: input["nodeId"],
    files: [resolve("dist/acceptance/onboarding/combined/synthetic-history.xlsx")],
  });
  await waitFor(
    async () => (await evaluate("document.body.innerText.includes('Your history')")) === true,
    "synthetic history review",
  );
  await openDetails();
  await survey("History / generated synthetic XLSX selection review");
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Continue').click()");
  await waitFor(
    async () => (await evaluate("document.querySelectorAll('.money-amount input[type=text]').length===2")) === true,
    "one money page for every statement",
  );
  await check(
    "document.querySelector('#excel-history-heading').textContent==='Bought and sold' && [...document.querySelectorAll('.money-amount input')].map(n=>n.value).join('|')==='1˙200,00|1˙500,00'",
    "Money page: the starting amounts are worked out from the shares and the average cost, in euros for a dollar fund",
  );
  const goOn = async (): Promise<void> => {
    await evaluate("[...document.querySelectorAll('.money-page button')].find(b=>b.textContent==='Continue').click()");
    await delay(WAIT.expand);
  };
  await goOn();
  await check(
    "document.activeElement.matches('.money-page fieldset[aria-invalid=true] .yes-or-no button') && document.querySelector('.money-foot').textContent.includes('1 answer is still missing')",
    "Money page: nothing goes on until the person says that no other money moved, and the button leads to that question",
  );
  // Clearing a worked-out amount makes it a question again: it is never taken as zero.
  await evaluate(
    "(()=>{const n=document.querySelector('.money-amount input');n.value='';n.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await delay(WAIT.click);
  await check(
    "document.querySelector('.money-foot').textContent.includes('2 answers are still missing')",
    "Money page: an amount that is cleared is asked again",
  );
  await evaluate(
    "(()=>{const n=document.querySelector('.money-amount input');n.value='1.000,00';n.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  const moreMoney = async (answer: "Yes" | "No"): Promise<void> => {
    await evaluate(
      `[...document.querySelectorAll('.money-page :is([aria-label$="sell any funds?"],[aria-label$="sell anything else?"]) > button')].find(b=>b.textContent.trim()==='${answer}').click()`,
    );
    await delay(WAIT.expand);
  };
  await moreMoney("Yes");
  await survey("History / money page, somewhere else open");
  const choose = async (at: number): Promise<void> => {
    await evaluate(
      `(()=>{const n=document.querySelectorAll('.money-where select')[${String(at)}];n.selectedIndex=1;n.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
    await delay(WAIT.click);
  };
  await choose(0);
  await choose(1);
  await evaluate(
    "[...document.querySelectorAll('.money-page button')].find(b=>b.textContent==='Add the amounts').click()",
  );
  await waitFor(
    async () => (await evaluate("document.querySelectorAll('.cash-movements input').length===2")) === true,
    "movement fields revealed",
  );
  await evaluate(
    "(()=>{const n=document.querySelector('.cash-movements input');n.value='abc';n.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await delay(WAIT.expand);
  await goOn();
  await check(
    "document.activeElement.matches('.money-page .cash-movements input') && document.querySelector('.fund-question .field-error')?.textContent.includes('cannot be read')",
    "Money page: an amount that cannot be read stops the way on and is explained at its fund",
  );
  await check(
    "[...document.querySelectorAll('.cash-movements label')].every(n=>/You (paid|received)/.test(n.textContent))",
    "Money page: plain-language labels identify money direction",
  );
  await check(
    "(()=>{const inputs=[...document.querySelectorAll('.cash-movements input')];return inputs.length===2&&document.querySelectorAll('.money-page [id$=\"-help\"]').length===1&&inputs.every(input=>(input.getAttribute('aria-describedby')??'').split(' ').some(id=>document.getElementById(id)?.textContent.includes('You received')))})()",
    "Money page: what was paid and received is explained once and every amount field points to that explanation",
  );
  await evaluate(
    "['200','50'].forEach((v,i)=>{const n=document.querySelectorAll('.cash-movements input')[i];n.focus();n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));n.blur()})",
  );
  await delay(WAIT.click);
  await survey("History / paid and received / desktop");
  await moreMoney("No");
  await evaluate("[...document.querySelectorAll('.money-page button')].find(b=>b.textContent==='Continue').click()");
  await waitFor(
    async () => (await evaluate("!!document.querySelector('.excel-order')")) === true,
    "summary before saving",
  );
  await check(
    "(()=>{const lines=[...document.querySelectorAll('.excel-order li')].map(n=>n.textContent);return lines[0].includes('Put in until then: 2˙500,00€')&&lines[1].includes('You paid: 200,00€')&&lines[1].includes('You received: 50,00€')&&!/You (paid|received)/.test(lines[2])})()",
    "Money page: the summary names the money of each statement, and none where none moved",
  );
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='No, go back').click()");
  await waitFor(
    async () =>
      (await evaluate(
        "[...document.querySelectorAll('.cash-movements input')].map(n=>n.value).join('|')==='200,00|50,00'",
      )) === true,
    "Money page: going back keeps every answer, each amount as it was read",
  );
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 1, mobile: true });
  await call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await survey("History / paid and received / phone");
  await evaluate("document.documentElement.style.fontSize='200%'");
  await check(
    "document.documentElement.scrollWidth<=innerWidth",
    "Money page: phone layout has no horizontal overflow at 200% text",
  );
  await evaluate("document.documentElement.style.fontSize=''");
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate(
    "[...document.querySelectorAll('.money-page button')].find(b=>b.textContent==='Remove this movement').click()",
  );
  await delay(WAIT.click);
  await check(
    "!document.querySelector('.cash-movements:not([inert] *)') && [...document.querySelectorAll('.money-page')].every(n=>n.getAnimations({subtree:true}).every(a=>a.playState!=='running'))",
    "Money page: a removed movement leaves at once with reduced motion",
  );
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Back to the list').click()");
  await delay(WAIT.expand);
  await visit("connection");
  await openDetails();
  await survey("Your data / signed out / advanced controls");
}
