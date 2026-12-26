// Disclosures, fund page and Month by month matrix journey.
import { setTimeout as delay } from "node:timers/promises";
import { ANIMATIONS } from "../browsers/page-overflow-probes.ts";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";

/**
 * Defines window.auditFigureOf(cell) on the page: a Month by month cell's figure, or null unless the cell holds exactly
 * one figure element and, beside it, nothing but at most one known best or lowest phrase for assistive technology. A
 * stray visible figure, a second figure, a missing figure element or any other hidden wording all give null.
 */
export const DEFINE_FIGURE_OF =
  "window.auditFigureOf=cell=>{const figures=cell.querySelectorAll(':scope > .matrix-figure');if(figures.length!==1)return null;const figure=figures[0].textContent.replace(/\\s+/g,' ').trim();const notes=cell.querySelectorAll(':scope > .visually-hidden');if(notes.length>1)return null;const note=notes.length===1?notes[0].textContent.replace(/\\s+/g,' ').trim():'';if(note!==''&&!['Best by amount','Lowest by amount','Best by percentage','Lowest by percentage'].includes(note))return null;const whole=cell.textContent.replace(/\\s+/g,' ').trim();return whole===(note===''?figure:figure+' '+note)?figure:null}";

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
  // The Portfolio value card says "Month so far" exactly while the latest month has no closing statement; Month by month leaves
  // that month out of its marks, so the marks are checked against this.
  const latestInProgress =
    (await evaluate("document.querySelector('.value-ledger-month dt')?.textContent==='Month so far'")) === true;
  await openDetails();
  await survey("Portfolio / desktop / disclosures open");
  await check(
    "(()=>{const groups=[...document.querySelectorAll('.recent-fund-history-group')];return groups.length>0&&groups.every(group=>group.querySelectorAll('tbody tr').length===3)&&document.querySelector('.recent-fund-history a[href=\"#months\"]')!==null})()",
    "recent fund history shows three dated statements and the full comparison link",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  await check(
    "[...document.querySelectorAll('.recent-fund-history .amount')].every(amount=>amount.classList.contains('masked')||amount.textContent.trim()==='-')",
    "recent fund history hides amounts immediately",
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
    "(async()=>{const row=document.querySelector('.fund-history .card-dialog > button');const dialog=row.parentElement.querySelector('dialog.detail-dialog');const firstScreen=dialog.querySelector('tbody').rows.length<=40;row.click();for(let i=0;i<80&&!dialog.hasAttribute('data-settled');i++)await new Promise(r=>setTimeout(r,50));const tables=[...document.querySelectorAll('.fund-history table')];const dates=tables.flatMap(table=>[...table.querySelectorAll('tbody th')].map(cell=>Date.parse(cell.textContent)));const ok=firstScreen&&tables.length===3&&tables[0].tBodies[0].rows.length+tables[1].tBodies[0].rows.length===12&&dates.length>64&&tables[2].tBodies[0].rows.length===dates.length-12&&dates.every((date,index)=>index===0||dates[index-1]>date)&&!!tables[2].closest('dialog.detail-dialog')&&row.textContent.includes('Earlier statements');dialog.querySelector('.detail-dialog-close').click();await new Promise(r=>setTimeout(r,800));return ok})()",
    "fund history shows the 12 newest statements first, in two halves, and the rest in the Earlier statements panel, which holds only its first screen while closed",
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
  await visit("months");
  await openDetails();
  // Best and lowest marks are always shown, with a legend. Only Growth from previous month and from
  // previous year are ranked, their euro and percentage lines separately, by the figure as displayed; the month in
  // progress is left out; euro marks are withheld while amounts are hidden; every mark is written in text; and a mark
  // takes no layout space.
  await evaluate(`window.auditLatestInProgress=${String(latestInProgress)}`);
  await evaluate(DEFINE_FIGURE_OF);
  // Recomputes the expected marks of every totals row from the displayed figures and compares them with the cells.
  await evaluate(
    "window.auditMarksExact=()=>{const n=text=>{const t=text.replace('\\u2212','-').replace(/[^0-9,\\-+]/g,'');return t===''||t==='-'||t==='+'?null:parseFloat(t.replace(',','.'))};const hidden=document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true';const inProgress=window.auditLatestInProgress;let label='';return [...document.querySelectorAll('.matrix.totals tbody tr')].every(row=>{const head=row.querySelector('th.matrix-label');if(head)label=head.textContent.trim();const measure=[...row.querySelectorAll('th')].pop().textContent.trim();const cells=[...row.querySelectorAll('td')];const ranked=label==='Growth from previous month'||label==='Growth from previous year';const counts=ranked&&!(measure==='Currency'&&hidden);const figures=cells.map(cell=>label==='Total portfolio value'?cell.textContent:window.auditFigureOf(cell));if(figures.some(figure=>figure===null))return false;const values=figures.map((figure,i)=>inProgress&&i===cells.length-1?null:n(figure));const present=values.filter(v=>v!==null);if(!counts||present.length<3||Math.max(...present)===Math.min(...present))return cells.every(cell=>!cell.matches('.matrix-best, .matrix-worst'));const high=Math.max(...present),low=Math.min(...present);const by=measure==='Currency'?'by amount':'by percentage';return cells.every((cell,i)=>{const best=cell.classList.contains('matrix-best'),worst=cell.classList.contains('matrix-worst'),text=cell.querySelector('.visually-hidden')?.textContent??'';return best===(values[i]===high)&&worst===(values[i]===low)&&(best?text.includes('Best '+by):worst?text.includes('Lowest '+by):text==='')})})}",
  );
  await check(
    "document.querySelectorAll('.matrix td.matrix-best, .matrix td.matrix-worst').length>0&&window.auditMarksExact()",
    "only the previous month and previous year rows are marked, each line by its own displayed figures",
  );
  await check(
    "document.querySelectorAll('.month-matrices .table-scroll')[1].querySelectorAll('.matrix-best, .matrix-worst').length===0&&document.querySelectorAll('.matrix-mark, .matrix-marks').length===0",
    "the fund table carries no marks, and there is no glyph and no switch",
  );
  await check(
    "[...document.querySelectorAll('.matrix td.matrix-best .matrix-figure, .matrix td.matrix-worst .matrix-figure')].every(figure=>{const pill=getComputedStyle(figure,'::before');return pill.position==='absolute'&&getComputedStyle(figure).display==='inline'})",
    "a mark is a pill behind the figure and takes no layout space",
  );
  await check(
    "(()=>{const legend=document.querySelector('.month-matrices .matrix-marks-legend');if(legend===null)return false;const text=legend.textContent;return legend.querySelector('.matrix-key-best')?.textContent==='Filled'&&legend.querySelector('.matrix-key-worst')?.textContent==='outlined'&&!/[0-9]/.test(text)&&text.includes('month in progress')===window.auditLatestInProgress&&text.includes('Amount marks appear only while amounts are shown.')})()",
    "a legend beside the matrix names both marks, carries no figure and says what is left out",
  );
  // The legend's height and the table's top, each as \"height,top\", go into the message when this fails, with what was
  // moving when the first was measured: getBoundingClientRect includes a running transform.
  await keptPlace(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const box=()=>{const legend=document.querySelector('.matrix-marks-legend').getBoundingClientRect();const table=document.querySelector('.matrix.totals').getBoundingClientRect();return [legend.height,table.top].map(v=>Math.round(v*10)/10).join(',')};const before=box();window.auditKeptPlace='before '+before+', running then: '+(" +
      `(${ANIMATIONS})` +
      ".join(' | ')||'none');toggle.click();await frame();const flipped=box();toggle.click();await frame();const after=box();window.auditKeptPlace+='; flipped '+flipped+', after '+after;return flipped===before&&after===before})()",
    "the legend and the table keep their place when amounts are hidden or shown",
  );
  // Flipping the privacy choice changes the euro marks in the same render as the amounts: after one frame the toggle,
  // the amounts and the marks all agree, both ways, with no fade on the way out.
  await check(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const flip=async()=>{const was=toggle.getAttribute('aria-pressed');toggle.click();await frame();return toggle.getAttribute('aria-pressed')!==was&&window.auditMarksExact()};const first=await flip();const second=await flip();return first&&second})()",
    "euro marks follow the privacy choice at once, and percentage marks stay",
  );
  await check(
    "(async()=>{const toggle=document.querySelector('.privacy-toggle');const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const was=toggle.getAttribute('aria-pressed');if(was!=='true'){toggle.click();await frame()}const currency=[...document.querySelectorAll('.matrix.totals tbody tr')].filter(row=>[...row.querySelectorAll('th')].pop().textContent.trim()==='Currency');const none=toggle.getAttribute('aria-pressed')==='true'&&currency.every(row=>row.querySelectorAll('.matrix-best, .matrix-worst, .visually-hidden').length===0);const percent=document.querySelectorAll('.matrix.totals td.matrix-best, .matrix.totals td.matrix-worst').length>0;if(was!=='true'){toggle.click();await frame()}return none&&percent})()",
    "no euro line is marked while amounts are hidden",
  );
  await survey("Months / desktop / disclosures open");
}
