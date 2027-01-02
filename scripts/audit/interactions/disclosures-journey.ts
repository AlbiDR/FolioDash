// Disclosures, fund page and Reports journey.
import { setTimeout as delay } from "node:timers/promises";
import { ANIMATIONS } from "../browsers/page-overflow-probes.ts";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";
import { DEMO_REPORT } from "../../lib/demo-page.ts";

/**
 * Defines window.auditFigureOf(mark) on the page: the figure in one part of a Reports row, or null unless the part holds
 * exactly one figure and, after it, nothing but the phrase for assistive technology that its own mark calls for. A stray
 * visible figure, a second figure, a missing figure, a mark without its phrase or any other hidden wording all give null.
 */
export const DEFINE_FIGURE_OF =
  "window.auditFigureOf=part=>{const [figure,note,...rest]=part.childNodes;if(rest.length>0||figure?.nodeType!==1||figure.matches('.visually-hidden')||figure.querySelector('.visually-hidden')!==null)return null;const phrase={best:' best month',lowest:' lowest month'}[part.dataset.mark];if(phrase===undefined?note!==undefined:!(note?.nodeType===1&&note.matches('.visually-hidden')&&note.textContent===phrase))return null;const text=figure.textContent.replace(/\\s+/g,' ').trim();return text===''?null:text}";

/**
 * Defines window.auditMarksExact() on the page: recomputes the best and lowest month of every gain from the displayed
 * figures of each year's months and compares them with the marks. Only Month on month gain and Year on year gain are
 * ranked, amounts and percentages apart; the month in progress is left out, and amounts mark nothing while hidden.
 */
const DEFINE_MARKS_EXACT =
  "window.auditMarksExact=()=>{const n=text=>{const t=text.replace('\\u2212','-').replace(/[^0-9,\\-+]/g,'');return t===''||t==='-'||t==='+'?null:parseFloat(t.replace(',','.'))};const hidden=document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true';const rows=[...document.querySelectorAll('.report-row')];const gains=[...new Set([...document.querySelectorAll('.report-row-gain')].map(gain=>gain.dataset.figure))];return rows.length>=3&&gains.length>=2&&document.querySelectorAll('.report-row [data-mark]').length===document.querySelectorAll('.report-row-gain > .figure-pair > .month-mark[data-mark]').length&&[...document.querySelectorAll('.report-year')].map(year=>[...year.querySelectorAll('.report-row')]).every(rows=>gains.every(gain=>[0,1].every(at=>{const parts=rows.map(row=>row.querySelector(`.report-row-gain[data-figure=\"${gain}\"] > .figure-pair`).querySelectorAll(':scope > .month-mark')[at]);const figures=parts.map(part=>part===undefined?'-':window.auditFigureOf(part));if(figures.some(figure=>figure===null))return false;const values=figures.map((figure,i)=>rows[i].matches('.report-row-open')?null:n(figure));const present=values.filter(v=>v!==null);const counts=(gain==='month'||gain==='year')&&!(at===0&&hidden);const high=Math.max(...present),low=Math.min(...present);if(!counts||present.length<3||high===low)return parts.every(part=>part?.dataset.mark===undefined);return parts.every((part,i)=>part?.dataset.mark===(values[i]===high?'best':values[i]===low?'lowest':undefined))})))}";

export async function disclosuresJourney({
  evaluate,
  check,
  visit,
  openDetails,
  survey,
}: JourneyContext): Promise<void> {
  /** The same check, naming the boxes it compared and what was moving when it fails. */
  const keptPlace = async (expression: string, label: string): Promise<void> => {
    try {
      await check(expression, label);
    } catch (error) {
      throw new Error(`${(error as Error).message}: ${String(await evaluate("window.auditKeptPlace"))}`, {
        cause: error,
      });
    }
  };
  // The Portfolio value card says "Month so far" exactly while the latest month has no closing statement; Reports leaves
  // that month out of its marks, so the marks are checked against this.
  const latestInProgress =
    (await evaluate("document.querySelector('.value-ledger-month dt')?.textContent==='Month so far'")) === true;
  await openDetails();
  await survey("Portfolio / desktop / disclosures open");
  await check(
    "document.querySelector('.holdings-foot > a[href=\"#reports\"]')!==null",
    "the Holdings card ends on the row to Reports",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  await check(
    "[...document.querySelectorAll('.holdings-list .amount')].every(amount=>amount.classList.contains('masked')||amount.textContent.trim()==='-')",
    "the funds hide their amounts immediately",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  const fund = (await evaluate(
    "[...document.querySelectorAll('.holdings-list a')].find(link=>link.querySelector('.holding-name').textContent.trim()==='Global Equity')?.getAttribute('href')",
  )) as string;
  await visit(fund.slice(1));
  await openDetails();
  // Fund journey: figures first, then the chart, then the statement history, newest first, in reading order. The demo
  // scatters extra statement days through its early months, so the count is only bounded below (the 64 of the regular
  // monthly and recent-month statements); every date still has to be strictly older than the one before it.
  await check(
    "(()=>{const hero=document.querySelector('.value-card');const chart=document.querySelector('#fund-chart, .chart');const history=document.querySelector('.fund-history');return !!hero&&!!chart&&!!history&&!!(hero.compareDocumentPosition(chart)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(chart.compareDocumentPosition(history)&Node.DOCUMENT_POSITION_FOLLOWING)&&hero.querySelectorAll('.value-ledger-row').length===4&&!!hero.querySelector('.value-card-identity .isin-code')})()",
    "fund page leads with its Fund value card, then the chart, then its history",
  );
  await check(
    "(async()=>{const card=document.querySelector('.fund-history');const read=()=>[...card.querySelectorAll('.history-list tbody time')].map(time=>time.dateTime);const newestFirst=dates=>dates.every((date,index)=>index===0||dates[index-1]>date);const year=card.querySelector('.history-year select').value;const first=read();const ok=first.length>0&&first.length<=12&&newestFirst(first)&&first.every(date=>date.startsWith(year))&&!card.querySelector('.history-fix');const more=card.querySelector('.history-foot button');if(!more)return ok;more.click();await new Promise(r=>setTimeout(r,400));const all=read();const grown=ok&&all.length>first.length&&newestFirst(all)&&all.every(date=>date.startsWith(year));more.click();await new Promise(r=>setTimeout(r,400));return grown&&read().length===first.length})()",
    "fund history shows one year, its 12 newest statements first, shows the whole year on request and back, and offers no change in the demo",
  );
  await check(
    "(()=>{const card=document.querySelector('.value-card').getBoundingClientRect();const performance=document.querySelector('.portfolio-trend').getBoundingClientRect();const share=document.querySelector('.fund-price').getBoundingClientRect();return Math.abs(card.bottom-performance.bottom)<2&&card.width<performance.width&&share.top>=card.bottom&&share.width>=card.width+performance.width})()",
    "the Fund value card ends level with Performance beside it, and Value per share spans the row below, so neither leaves an empty band",
  );
  await survey("Fund / desktop / disclosures open");
  await evaluate(
    "window.auditFundSelector=document.querySelector('.range-selector[data-size=range]');window.auditFundOption=window.auditFundSelector.querySelectorAll('button')[0];window.auditFundOption.focus();window.auditFundOption.click()",
  );
  await delay(WAIT.key);
  await check(
    "document.querySelector('.range-selector[data-size=range]')===window.auditFundSelector && document.activeElement===window.auditFundOption",
    "fund period change also preserves selector and focus",
  );
  await visit("reports");
  await openDetails();
  // Best and lowest marks are always shown, with a legend. Only Month on month gain and Year on year gain are ranked,
  // their amounts and percentages separately, over the months of each year and by the figure as displayed; the month in
  // progress is left out; amount marks are withheld while amounts are hidden; every mark is written in text; and a mark
  // takes no layout space.
  await check(
    `document.querySelectorAll('.report-row-open').length===${latestInProgress ? "1" : "0"}&&document.querySelector('.report-row').matches('.report-row-open')===${String(latestInProgress)}`,
    "the month in progress is the newest row, exactly when Portfolio says so",
  );
  await evaluate(DEFINE_FIGURE_OF);
  await evaluate(DEFINE_MARKS_EXACT);
  await check(
    "document.querySelectorAll('.report-row [data-mark=best]').length>0&&document.querySelectorAll('.report-row [data-mark=lowest]').length>0&&window.auditMarksExact()",
    "only month on month and year on year are marked, amounts and percentages each by their own displayed figures",
  );
  await check(
    "document.querySelectorAll('.report-row-funds [data-mark], .list-row-figure [data-mark], .report-year-result [data-mark]').length===0",
    "values, funds and the year's result carry no marks",
  );
  await check(
    "(()=>{const parts=[...document.querySelectorAll('.report-row .month-mark[data-mark]')];const box=part=>[part.firstElementChild,part.closest('.figure-pair'),part.closest('.report-row')].flatMap(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]});return parts.length>0&&parts.every(part=>{const mark=part.dataset.mark;const marked=box(part);delete part.dataset.mark;const plain=box(part);part.dataset.mark=mark;return marked.every((v,i)=>Math.abs(v-plain[i])<0.1)})})()",
    "a mark is drawn around the figure and takes no layout space",
  );
  await check(
    `(()=>{const legend=document.querySelector('.marks-legend');if(legend===null)return false;const text=legend.parentElement.textContent;return legend.querySelector('[data-mark=best]')?.textContent==='Filled'&&legend.querySelector('[data-mark=lowest]')?.textContent==='outlined'&&!/[0-9]/.test(text)&&text.includes('month in progress')===${String(latestInProgress)}&&text.includes('Amount marks appear only while amounts are shown.')})()`,
    "a legend under the list names both marks, carries no figure and says what is left out",
  );
  // The top and height of every year and row, hidden and shown, go into the message when this fails as the first that
  // moved, with what was moving when they were first measured: getBoundingClientRect includes a running transform.
  await keptPlace(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const boxes=()=>[...document.querySelectorAll('.reports-top, .report-year, .report-row')].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.height].map(v=>Math.round(v*10)/10).join(',')});const before=boxes();const running=(" +
      `(${ANIMATIONS})` +
      ".join(' | ')||'none');toggle.click();await frame();const flipped=boxes();toggle.click();await frame();const after=boxes();const at=before.findIndex((box,i)=>flipped[i]!==box||after[i]!==box);window.auditKeptPlace='box '+at+' before '+before[at]+', flipped '+flipped[at]+', after '+after[at]+', running then: '+running;return before.length>3&&at===-1&&flipped.length===before.length&&after.length===before.length})()",
    "every year and month keeps its place when amounts are hidden or shown",
  );
  // Flipping the privacy choice changes the amount marks in the same render as the amounts: after one frame the toggle,
  // the amounts and the marks all agree, both ways, with no fade on the way out.
  await check(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const flip=async()=>{const was=toggle.getAttribute('aria-pressed');toggle.click();await frame();return toggle.getAttribute('aria-pressed')!==was&&window.auditMarksExact()};const first=await flip();const second=await flip();return first&&second})()",
    "amount marks follow the privacy choice at once, and percentage marks stay",
  );
  await check(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const was=toggle.getAttribute('aria-pressed');if(was!=='true'){toggle.click();await frame()}const amounts=[...document.querySelectorAll('.report-row-gain > .figure-pair > .month-mark:first-child')];const none=toggle.getAttribute('aria-pressed')==='true'&&amounts.length>0&&amounts.every(part=>part.dataset.mark===undefined&&part.querySelector('.visually-hidden')===null);const percent=document.querySelectorAll('.report-row-gain .month-mark:nth-child(2)[data-mark]').length>0;const order=document.querySelector('.reports-sort option[value=amount]').disabled;if(was!=='true'){toggle.click();await frame()}return none&&percent&&order&&!document.querySelector('.reports-sort option[value=amount]').disabled})()",
    "no amount is marked and no order by amount is offered while amounts are hidden",
  );
  await survey("Reports / desktop / disclosures open");
  await visit(DEMO_REPORT);
  await openDetails();
  await check(
    "!!document.querySelector('.report .month-summary')&&document.querySelectorAll('.report [data-mark]').length===0",
    "a report carries no marks: they compare months, and it shows one",
  );
  await survey("Report / desktop / disclosures open");
}
