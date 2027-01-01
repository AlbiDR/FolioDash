// Expenses, manual entry and single statement import journey.
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";

export async function expensesImportJourney({
  call,
  evaluate,
  waitFor,
  check,
  visit,
  openDetails,
  survey,
}: JourneyContext): Promise<void> {
  await visit("expenses");
  await openDetails();
  // Early in January the new year has few days or none: the year before holds the long record this looks at.
  const longRecord =
    "Number(/of (\\d+) recorded/.exec(document.querySelector('.expense-record > .hint')?.textContent ?? '')?.[1] ?? 0) > 6";
  if ((await evaluate(longRecord)) !== true) {
    await evaluate("document.querySelectorAll('.expense-year-chip')[1].click()");
    await waitFor(async () => (await evaluate(longRecord)) === true, "the long expense record of the year before");
    // The card grows to the longer list; what follows compares its height, so it has to stand still first.
    await waitFor(
      async () =>
        (await evaluate(
          "(async()=>{const card=document.querySelector('.expense-record');const height=()=>card.getBoundingClientRect().height;const before=height();await new Promise(r=>setTimeout(r,250));return height()===before&&!card.getAnimations({subtree:true}).some(a=>a.playState==='running')})()",
        )) === true,
      "the expense record at rest",
    );
  }
  // A long record uses the wide card's width (two columns of tiles, newest first, read across) without overflowing; the phone keeps one column.
  await check(
    "(()=>{const list=document.querySelector('.expense-record-list');const rows=[...list.children];return rows.length>=6&&getComputedStyle(list).gridTemplateColumns.split(' ').length===2&&list.scrollWidth<=list.clientWidth+1&&rows.every(row=>row.getBoundingClientRect().width>200)&&document.documentElement.scrollWidth<=innerWidth})()",
    "a long expense record flows into two columns on a wide screen",
  );
  // The record card shows its newest six days; the rest open in a panel, so the card keeps its height. A day chosen in the
  // panel closes it and opens in the editor, which takes the focus.
  await check(
    "(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const card=document.querySelector('.expense-record');const row=card.querySelector(':scope > .card-dialog > button');const shown=card.querySelectorAll(':scope > .expense-record-list > li').length;const before=card.getBoundingClientRect().height;row.click();const dialog=row.parentElement.querySelector('dialog.detail-dialog');for(let i=0;i<80&&!dialog.hasAttribute('data-settled');i++)await wait(50);const days=[...dialog.querySelectorAll('.expense-record-list > li button')];const counted=card.querySelector(':scope > .hint').textContent.includes('Showing '+shown+' of '+days.length+' recorded days');const kept=card.getBoundingClientRect().height===before;const pick=days.at(-1);const date=pick.querySelector('.day-row-date').textContent;pick.click();for(let i=0;i<40&&dialog.open;i++)await wait(50);await wait(100);const heading=document.getElementById('expense-entry-heading');return shown===6&&days.length>6&&counted&&kept&&!dialog.open&&heading.textContent.includes(date)&&document.activeElement===heading})()",
    "the record card keeps its newest days and opens the rest in a panel, whose days open in the editor",
  );
  await survey("Expenses / desktop / initial and disclosures");
  if (
    (await evaluate(
      "![...document.querySelectorAll('.expense-week-list button')].some(b=>b.querySelector('.day-row-state').textContent==='Complete')",
    )) === true
  ) {
    await evaluate("document.querySelector('.expense-week-controls button[aria-label=\"Previous week\"]').click()");
    await waitFor(
      async () =>
        (await evaluate(
          "[...document.querySelectorAll('.expense-week-list button')].some(b=>b.querySelector('.day-row-state').textContent==='Complete')",
        )) === true,
      "a complete synthetic workday in the previous week",
    );
  }
  await evaluate(
    "[...document.querySelectorAll('.expense-week-list button')].find(b=>b.querySelector('.day-row-state').textContent==='Complete').click()",
  );
  await delay(WAIT.click);
  await evaluate(
    "const addedCost=document.querySelector('#expense-4');addedCost.value='4,50';addedCost.dispatchEvent(new Event('input',{bubbles:true}))",
  );
  await delay(WAIT.click);
  await check(
    "document.querySelector('.expense-save-button').textContent==='Save added expenses'",
    "Expenses: adding to a saved blank is a direct save",
  );
  await evaluate("document.querySelector('.expense-save-button').click()");
  await delay(WAIT.transition);
  await check(
    "!document.querySelector('.expense-review') && document.querySelector('#expense-4').value==='4,50' && document.querySelector('.expense-save-button').disabled",
    "Expenses: incremental addition saved without correction review",
  );
  await evaluate(
    "const input=document.querySelector('#expense-0');if(input){input.value='7,50';input.dispatchEvent(new Event('input',{bubbles:true}))}",
  );
  await delay(WAIT.click);
  await evaluate(
    "[...document.querySelectorAll('.expense-entry button')].find(b=>b.textContent==='Review correction')?.click()",
  );
  await delay(WAIT.transition);
  await check(
    "document.querySelector('.expense-review dl').children.length===1",
    "Expenses: correction review shows only changed fields",
  );
  await survey("Expenses / correction review / synthetic draft only");
  await evaluate(
    "[...document.querySelectorAll('.expense-review button')].find(b=>b.textContent==='Keep editing')?.click()",
  );
  await delay(WAIT.click);
  await evaluate(
    "[...document.querySelectorAll('.expense-entry button')].find(b=>b.textContent==='Discard draft')?.click()",
  );
  await delay(WAIT.discard);
  await visit("import");
  await check(
    "(()=>{const h=document.querySelector('.import-header').getBoundingClientRect();const card=document.querySelector('.import-workspace').getBoundingClientRect();const pick=document.querySelector('.file-pick').getBoundingClientRect();const choices=[...document.querySelectorAll('.import-file > .import-choice')].map(e=>e.getBoundingClientRect());return Math.abs(h.left-card.left)<1&&Math.abs(h.right-card.right)<1&&pick.height>=40&&pick.height<=64&&choices.length===2&&Math.abs(choices[0].top-choices[1].top)<1&&choices[0].right<=choices[1].left})()",
    "Import aligns its working surface with the header and shows its two ways in side by side",
  );
  await check(
    "(()=>{const pick=document.querySelector('.import-file .file-pick').getBoundingClientRect();const hand=document.querySelector('.import-file .method-switch').getBoundingClientRect();return Math.abs(pick.top-hand.top)<2&&Math.abs(pick.height-hand.height)<2})()",
    "the two ways in start their buttons on the same line at the same height",
  );
  await openDetails();
  await survey("Import / file entry and JSON tools");
  await evaluate("document.querySelector('[aria-controls=manual-entry-panel]').click()");
  await delay(WAIT.transition);
  await survey("Import / manual, first step");
  const pressIn = (words: string) =>
    evaluate(
      `[...document.querySelectorAll('.manual-step:not([hidden]) button')].findLast(b=>b.textContent.trim()===${JSON.stringify(words)}).click()`,
    );
  await pressIn("Continue");
  await delay(WAIT.transition);
  await check(
    "!document.querySelector('.manual-fund button[aria-label^=Remove]')",
    "Manual entry: the only fund of a first statement cannot be removed",
  );
  await pressIn("Add another fund");
  await delay(WAIT.expand);
  await survey("Import / manual fields");
  await check(
    "document.querySelectorAll('.manual-fund button[aria-label^=Remove]').length===2",
    "Manual entry: a new row has a draft-removal action",
  );
  await pressIn("Remove fund");
  await delay(WAIT.frame);
  // A notice that appears moves the content after it with an additive shift, so the presence shift is running.
  await check(
    "document.getAnimations().some(a=>a.effect?.composite==='add'&&a.playState==='running')",
    "a notice that appears shifts the notices after it",
  );
  await delay(WAIT.noticeShift);
  await check(
    "document.querySelector('.manual-entry .notice').textContent.includes('Nothing has been saved.') && !document.querySelector('.manual-entry .notice').textContent.includes('sale')",
    "Manual entry: new-row removal has no sale implication",
  );
  await survey("Import / removal and undo notice");
  await evaluate("document.querySelector('#undo-removed-fund').click()");
  await delay(WAIT.frame);
  // A notice that collapses shifts the content after it back, from wherever its shift had reached.
  await check(
    "document.getAnimations().some(a=>a.effect?.composite==='add'&&a.playState==='running')",
    "a notice that collapses shifts the notices after it back",
  );
  await delay(WAIT.expand);
  await check(
    "!!document.querySelector('.manual-fund') && document.activeElement?.id.endsWith('-name')",
    "Manual entry: undo restores the row and field focus",
  );
  // One statement, start to review: the journey shows what is done, the categories are reference, and each explanation is said once.
  await visit("import", 1440, "many");
  const singleDocument = await call("DOM.getDocument");
  const singleInput = await call("DOM.querySelector", {
    nodeId: (singleDocument["root"] as { nodeId: number }).nodeId,
    selector: "input[type=file]",
  });
  await call("DOM.setFileInputFiles", {
    nodeId: singleInput["nodeId"],
    files: [resolve("dist/acceptance/onboarding/individual/synthetic-bank-2026-03-31.xlsx")],
  });
  await waitFor(
    async () => (await evaluate("document.body.innerText.includes('Read from your file')")) === true,
    "single statement review",
  );
  await check(
    "(()=>{const steps=[...document.querySelectorAll('.journey-steps li')];return steps[0].dataset.done==='true'&&steps[1].getAttribute('aria-current')==='step'&&!steps[2].dataset.done&&steps[0].textContent.includes('completed')})()",
    "the import journey marks finished steps and the current one",
  );
  await check(
    "(()=>{const details=[...document.querySelectorAll('.review .more details')].find(d=>d.querySelector('summary')?.textContent.includes('Categories in the file'));return !!details&&!details.open&&!!details.querySelector('table')})()",
    "the file's categories are reference material behind a closed disclosure",
  );
  await check(
    "(()=>{const figure=document.querySelector('.review-holdings .statement-figure').getBoundingClientRect();const funds=[...document.querySelectorAll('.review-holdings details')].find(d=>d.querySelector('summary')?.textContent.includes('Funds found')).getBoundingClientRect();return figure.bottom<=funds.top&&Math.abs(figure.left-funds.left)<1&&funds.top-figure.bottom<=20})()",
    "the statement value stands above the funds found, on one edge",
  );
  await check(
    "(()=>{const inputs=[...document.querySelectorAll('.fund-question input[type=text]')];return inputs.length>0&&inputs.every(input=>{const ids=(input.getAttribute('aria-describedby')??'').split(' ').filter(Boolean);return ids.length>0&&ids.every(id=>!!document.getElementById(id))})&&document.querySelectorAll('.fund-question .field > .hint').length===0})()",
    "starting balance fields share one explanation and every field still points to real help text",
  );
  await check(
    "(()=>{const rows=[...document.querySelectorAll('.review .fund-question')].map(e=>e.getBoundingClientRect());return rows.length>=2&&Math.abs(rows[0].top-rows[1].top)<2&&rows[0].right<=rows[1].left})()",
    "fund answers use two aligned columns when the review has room",
  );
  await check(
    "(()=>{const rail=document.querySelector('.questions-rail');const body=document.querySelector('.questions-body');const r=rail.getBoundingClientRect();const b=body.getBoundingClientRect();const cards=[...body.querySelectorAll('.fund-question')];const last=cards[cards.length-1].getBoundingClientRect();const follows=cards.length>4?getComputedStyle(rail).position==='sticky':r.bottom>=last.bottom-2;return follows&&r.left>=b.right-1&&Math.abs(r.top-b.top)<4&&rail.querySelector('progress').max>0&&rail.querySelector('[data-spoken=polite]').textContent.includes('answered')})()",
    "a wide import review keeps its summary beside the questions with its progress: reaching the last row of cards up to four funds, sticky beyond",
  );
}
