// Portfolio journey: sorting, orientation and the direct route to the reports.
import { setTimeout as delay } from "node:timers/promises";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";
import { DOUBLE_PRESS_MS } from "../../../src/interfaces/web/shared/controls/actions/stray-press.ts";

export async function portfolioJourney({
  call,
  evaluate,
  evaluateWith,
  waitFor,
  check,
  visit,
  survey,
}: JourneyContext): Promise<void> {
  // Portfolio: inspect the complete range-to-chart journey, not only selector declarations.
  for (const width of [390, 1440]) {
    await visit("overview", width);
    for (const [route, down] of [
      ["#connection", true],
      ["#overview", false],
    ] as const) {
      const stretched = await evaluateWith(
        async (destination, movingDown, horizontal) => {
          const pill = document.querySelector<HTMLElement>(".nav-pill");
          const link = document.querySelector<HTMLAnchorElement>(`.nav-link[href="${destination}"]`);
          if (!pill || !link) return false;
          const edges = () => {
            const box = pill.getBoundingClientRect();
            return horizontal ? ([box.left, box.right] as const) : ([box.top, box.bottom] as const);
          };
          const [top, bottom] = edges();
          // A view transition is followed for its whole life, not only in the frames that happen to sample its outgoing
          // image, so a busy renderer cannot miss it (FD-029).
          const transition = { running: false };
          const start = (
            document as { startViewTransition?: Document["startViewTransition"] }
          ).startViewTransition?.bind(document);
          if (start !== undefined) {
            document.startViewTransition = ((update: ViewTransitionUpdateCallback) => {
              const started = start(update);
              transition.running = true;
              void started.finished.finally(() => {
                transition.running = false;
              });
              return started;
            }) as typeof document.startViewTransition;
          }
          link.click();
          try {
            let expanded = false;
            let movedDuringExit = false;
            const deadline = performance.now() + 2500;
            while (performance.now() < deadline) {
              await new Promise(requestAnimationFrame);
              const [nextTop, nextBottom] = edges();
              const lead = movingDown ? nextBottom - bottom : top - nextTop;
              const trail = movingDown ? nextTop - top : bottom - nextBottom;
              // The old page leaves through its exit animation, or as a view transition's outgoing page (FD-029).
              const leaving = document.querySelector("[data-page-exiting]") !== null || transition.running;
              movedDuringExit ||= lead > 1 && leaving;
              expanded ||= lead - trail > bottom - top;
              const box = link.getBoundingClientRect();
              if (
                !transition.running &&
                Math.abs(nextTop - (horizontal ? box.left : box.top)) < 1 &&
                Math.abs(nextBottom - (horizontal ? box.right : box.bottom)) < 1
              ) {
                const icon = link.querySelector("svg")?.getBoundingClientRect();
                if (!icon) return false;
                // Make the pill participate in hit testing to detect a fill painted over the icon.
                pill.style.pointerEvents = "auto";
                const hit = document.elementFromPoint(icon.left + icon.width / 2, icon.top + icon.height / 2);
                pill.style.pointerEvents = "";
                return (
                  movedDuringExit && expanded && link.contains(hit) && link.getAttribute("aria-current") === "page"
                );
              }
            }
            return false;
          } finally {
            if (start !== undefined) document.startViewTransition = start;
          }
        },
        route,
        down,
        width === 390,
      );
      await check(
        String(stretched),
        `sidebar starts during page exit, stretches and settles moving ${down ? "down" : "up"}`,
      );
    }
  }
  await visit("overview");
  await survey("Portfolio / desktop / initial");
  // The wide Performance card sits beside the Portfolio value card and ends level with it: its plot uses the spare height
  // instead of leaving a void (the plot fills whatever the Portfolio value card leaves), never shorter than a phone's 200px.
  await waitFor(
    async () =>
      (await evaluate(
        "(()=>{const card=document.querySelector('.portfolio-trend .chart');const last=card.lastElementChild.getBoundingClientRect();const hero=document.querySelector('.portfolio-dashboard > .hero').getBoundingClientRect();return card.getBoundingClientRect().bottom-last.bottom<=40&&Math.abs(card.getBoundingClientRect().bottom-hero.bottom)<1&&document.querySelector('.portfolio-trend .chart-svg').getBoundingClientRect().height>=200})()",
      )) === true,
    "wide Performance plot filling its card",
  );
  await check(
    "(()=>{const svg=document.querySelector('.portfolio-trend .chart-svg');const box=svg.getBoundingClientRect();return box.height<=box.width*0.75+1&&box.height<=601})()",
    "filled Performance plot stays a wide, bounded shape",
  );
  // Each fact once while reading: the card says what, the date pill says when, and the figures above keep the latest
  // statement. They name no date (portfolio-mobile-redesign.md, Performance).
  const restFigures = JSON.stringify(
    await evaluate("document.querySelector('.portfolio-trend .chart-readout')?.textContent ?? null"),
  );
  // Inspect both ends of the plot and then move the same selection with the keyboard.
  for (const endpoint of ["first", "last"]) {
    const point = (await evaluateWith((end) => {
      const svg = document.querySelector<SVGSVGElement>(".portfolio-trend .chart-plot svg");
      if (!svg) throw new Error("Performance plot missing");
      svg.scrollIntoView({ block: "center", behavior: "instant" });
      const bounds = svg.getBoundingClientRect();
      // The line starts at the first observation and the solid dot is the newest one.
      const line = svg.querySelector<SVGPathElement>("path[data-curve=value]");
      const mark = svg.querySelector<SVGCircleElement>(".chart-series:first-child circle:last-of-type");
      if (!line || !mark) throw new Error("Performance observation missing");
      const at = end === "first" ? line.getPointAtLength(0).x : mark.cx.baseVal.value;
      return {
        x: bounds.left + (at * bounds.width) / svg.viewBox.baseVal.width,
        y: bounds.top + bounds.height / 2,
      };
    }, endpoint)) as { x: number; y: number };
    await call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await check(
      `(() => {
      const plot=document.querySelector('.portfolio-trend .chart-plot');
      const tooltip=plot.querySelector('.chart-inspection-tooltip');
      if (!tooltip) return false;
      const guide=plot.querySelector('.chart-guide').x1.baseVal.value;
      const marks=[...plot.querySelectorAll('.chart-series circle.is-active')];
      const dots=[...plot.querySelectorAll('.chart-inspection-dot')];
      const bounds=plot.getBoundingClientRect(), tip=tooltip.getBoundingClientRect();
      const exact=marks.map(mark=>Number(mark.dataset.value).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'}).replaceAll('.','\\u02d9')+'€');
      const readout=plot.parentElement.querySelector('.chart-readout');
      const pill=plot.querySelector('.date-pill-primary');
      const latest=readout.textContent;
      return dots.length===2 && marks.length===2 &&
        dots.every((dot,i)=>dot.cx.baseVal.value===guide && dot.cy.baseVal.value===marks[i].cy.baseVal.value) &&
        plot.querySelectorAll('.chart-inspection-halo').length===2 &&
        exact.every(value=>tooltip.textContent.includes(value)) &&
        !!pill && !tooltip.textContent.includes(pill.textContent) &&
        latest===${restFigures} && !readout.querySelector('.chart-readout-date') &&
        tip.left>=bounds.left-1 && tip.right<=bounds.right+1;
    })()`,
      `Performance hover aligns the exact values, guide and halos at the ${endpoint} endpoint`,
    );
  }
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
  await check(
    "!document.querySelector('.chart-reading:not(.leaving) .chart-inspection-tooltip')",
    "leaving Performance clears hover inspection",
  );
  await evaluate("document.querySelector('.portfolio-trend input[type=range]').focus({preventScroll:true})");
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Home", code: "Home" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Home", code: "Home" });
  await check(
    "(()=>{const tip=document.querySelector('.chart-inspection-tooltip');const slider=document.activeElement;return !!tip&&slider.value==='0'&&[...tip.querySelectorAll('strong')].every(value=>slider.getAttribute('aria-valuetext').includes(value.textContent))})()",
    "keyboard scrubbing shares exact Performance values with the tooltip",
  );
  // The tooltip and the readout keep one size at every observation, so nothing shifts as the selection moves. Heights
  // are compared in Chrome's own layout steps of 1/64 px: a reported height can differ by less from float arithmetic.
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Home", code: "Home" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Home", code: "Home" });
  const observations = Number(await evaluate("document.querySelector('.portfolio-trend input[type=range]').max"));
  const sizes = new Set<string>();
  for (let step = 0; step <= observations; step++) {
    sizes.add(
      String(
        await evaluate(
          "(()=>{const tip=document.querySelector('.chart-inspection-tooltip');const readout=document.querySelector('.portfolio-trend .chart-readout');const steps=(node)=>Math.round(node.getBoundingClientRect().height*64)/64;return tip&&readout?steps(tip)+'/'+steps(readout):'missing'})()",
        ),
      ),
    );
    await call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight" });
  }
  await check(
    String(observations > 10 && sizes.size === 1 && !sizes.has("missing")),
    `the tooltip and readout keep one size across ${String(observations + 1)} observations (saw ${[...sizes].join(", ")})`,
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  await check(
    "(()=>{const tip=document.querySelector('.chart-inspection-tooltip');return !!tip&&[...tip.querySelectorAll('strong')].every(value=>!/[0-9]/.test(value.textContent))})()",
    "privacy immediately masks tooltip amounts",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
  await check(
    "!document.querySelector('.chart-reading:not(.leaving) .chart-inspection-tooltip')",
    "Escape dismisses Performance inspection",
  );
  // The Portfolio value card's ledger carries the month's change, amount and percentage, under the total.
  await check(
    "!!document.querySelector('.hero .value-ledger-month .value-ledger-percent') && document.querySelector('.hero .value-ledger-month').getBoundingClientRect().top>document.querySelector('.hero .hero-value').getBoundingClientRect().top",
    "the Portfolio value card shows the month's change under the total",
  );
  // Each held fund's box gives its share with a colour key, and the shares of the held funds add up to the whole.
  await check(
    "(()=>{const boxes=[...document.querySelectorAll('.holdings-list > li')].filter(li=>!li.textContent.includes('Closed \\u00b7'));const shares=boxes.map(li=>parseFloat(li.querySelector('.holding-share').textContent.replace(/\\./g,'').replace(',','.')));return boxes.length>0&&boxes.every(li=>!!li.querySelector('.holding-share .holding-key'))&&Math.abs(shares.reduce((a,b)=>a+b,0)-100)<0.6})()",
    "each held fund's box shows its share with a colour key, and the shares add up to the whole",
  );
  // The decided Month on month gain card (portfolio-mobile-redesign.md): it replaces What moved, its header names the
  // month and gives the one large figure, and the By fund rows add up to that figure, largest move first, each opening
  // its fund except the summed "others" row, which opens the month's report.
  // The month before may still be leaving as a picture (shared/motion/step/step-camera.ts), which is not on the page.
  const monthCard = `(()=>{const n=t=>{const neg=/[\u2212-]/.test(t);const v=parseFloat(t.replace(/\\./g,'').replace(/[^0-9,]/g,'').replace(',','.'));return neg?-v:v};const card=document.querySelector('.monthly-card');const rows=[...card.querySelectorAll('.month-fund:not(.step-copy *, .step-copy)')];const gain=r=>n(r.querySelector('.month-fund-figures').firstElementChild.textContent);const total=n(card.querySelector('.month-change-amount:not(.step-copy *, .step-copy)').textContent);const linked=rows.filter(r=>r.getAttribute('href')?.startsWith('#fund/'));const others=rows.filter(r=>!linked.includes(r));const report=card.querySelector('.month-change-label a:not(.step-copy *)').getAttribute('href');const shown=linked.map(gain).map(Math.abs);return !document.querySelector('.movers-card')&&!document.getElementById('portfolio-analysis')&&!document.querySelector('.portfolio-rail')&&!!document.querySelector('.portfolio-dashboard > .about-data')&&rows.length>=1&&rows.length<=6&&/^#reports\\/\\d{4}-\\d{2}$/.test(report)&&others.length<=1&&others.every(r=>r.getAttribute('href')===report)&&shown.every((v,i)=>i===0||shown[i-1]>=v)&&Math.abs(rows.reduce((sum,r)=>sum+gain(r),0)-total)<0.02&&!card.querySelector('.month-fund-list svg')&&!!card.querySelector('.bars-svg .chart-tick')})()`;
  await check(
    monthCard,
    "the Month on month gain card gives the month's figure and funds that add up to it, with no chevrons, and leads to its report",
  );
  // Tapping a bar chooses its month and the figures follow; a double click chooses it as well (UXC-15), and tapping it
  // again later returns to the latest month.
  await evaluate(
    "(()=>{const svg=document.querySelector('.monthly-card .bars-svg');const bars=[...svg.querySelectorAll('.bar')];const box=bars[bars.length-8].getBoundingClientRect();const frame=svg.getBoundingClientRect();window.__monthLabel=document.querySelector('.month-change-label').textContent;for(let half=0;half<2;half++)svg.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:box.left+box.width/2,clientY:frame.top+frame.height/2}))})()",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "/^[A-Z][a-z]+ \\d{4}$/.test(document.querySelector('.month-change-label')?.textContent??'')&&document.querySelector('.month-change-label').textContent!==window.__monthLabel",
      )) === true,
    "double-clicking a bar chooses its month",
  );
  await check(monthCard, "a chosen month's rows still add up to its figure");
  await delay(DOUBLE_PRESS_MS);
  await evaluate(
    "(()=>{const svg=document.querySelector('.monthly-card .bars-svg');const bars=[...svg.querySelectorAll('.bar')];const box=bars[bars.length-8].getBoundingClientRect();const frame=svg.getBoundingClientRect();svg.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:box.left+box.width/2,clientY:frame.top+frame.height/2}))})()",
  );
  await waitFor(
    async () =>
      (await evaluate("document.querySelector('.month-change-label')?.textContent===window.__monthLabel")) === true,
    "tapping the chosen bar again returns to the latest month",
  );
  // The boxes add up to the Portfolio value card's headline, which stays the one place the total is shown.
  await check(
    "(()=>{const n=text=>parseFloat(text.replace('\\u2212','-').replace(/[^0-9,\\-]/g,'').replace(',','.'));const boxes=[...document.querySelectorAll('.holdings-list > li')];const sum=boxes.reduce((acc,li)=>acc+(Number.isNaN(n(li.querySelector('.holding-value').textContent.replace('Value','')))?0:n(li.querySelector('.holding-value').textContent.replace('Value',''))),0);return boxes.length>0&&Math.abs(n(document.querySelector('.hero-value').textContent)-sum)<0.05})()",
    "the fund boxes add up to the Portfolio value headline",
  );
  await check(
    "(()=>{const boxes=[...document.querySelectorAll('.holdings-list > li')];return boxes.length===10&&boxes.filter(li=>li.textContent.includes('Closed \\u00b7')).length===2&&!document.querySelector('.portfolio-holdings table, .holdings-group')})()",
    "the default showcase lists eight held funds and two closed funds as boxes, with no table",
  );
  // The boxes fit their card: nothing sideways, and no name or figure is clipped at a box edge.
  await check(
    "(()=>{const list=document.querySelector('.holdings-list');return getComputedStyle(list).display==='grid'&&list.scrollWidth<=list.clientWidth+1&&[...list.querySelectorAll('.holding-fact, .holding-value, .holding-gain')].every(part=>part.scrollWidth<=part.clientWidth+1)})()",
    "no holdings figure is clipped by its box or the card edge",
  );
  // Holdings sort, from the one control: a choice sorts, the order is announced, and the default order comes back.
  await evaluate(
    "window.auditHoldingNames=()=>[...document.querySelectorAll('.holdings-list .holding-name')].map(a=>a.textContent);window.auditSort=value=>{const select=document.getElementById('holdings-sort');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))};window.auditPercents=()=>[...document.querySelectorAll('.holdings-list > li:not(.row-leaving)')].filter(li=>!li.textContent.includes('Closed \\u00b7')).map(li=>parseFloat(li.querySelector('.holding-gain').lastElementChild.textContent.replace('+','').replace('\\u2212','-').replace(/\\./g,'').replace(',','.').replace(/[^0-9.\\-]/g,'')))",
  );
  await evaluate("window.auditDefaultOrder=window.auditHoldingNames().join('|')");
  await evaluate("window.auditSort('gainPercent:desc')");
  await delay(WAIT.move);
  await check(
    "(()=>{const held=window.auditPercents();const names=document.querySelectorAll('.holdings-list > li');const last=names[names.length-1];return held.length>1&&held.every((v,i)=>i===0||held[i-1]>=v)&&last.textContent.includes('Closed \\u00b7')&&document.querySelector('.holdings-sort-field').textContent.trim()==='Gain %'&&document.body.textContent.includes('Holdings sorted by Gain %, highest first.')})()",
    "a choice sorts holdings high to low, keeps sold funds last and announces it",
  );
  await evaluate("window.auditSort('gainPercent:asc')");
  await delay(WAIT.move);
  await check(
    "(()=>{const held=window.auditPercents();return held.every((v,i)=>i===0||held[i-1]<=v)&&document.body.textContent.includes('Holdings sorted by Gain %, lowest first.')})()",
    "choosing the reverse order sorts low to high",
  );
  await evaluate("window.auditSort('')");
  await delay(WAIT.move);
  await check(
    "window.auditHoldingNames().join('|')===window.auditDefaultOrder",
    "the default order restores the saved order",
  );
  // Journey order: summary and performance, then the fund list, then analysis. Analysis cards end with their content.
  await check(
    "(()=>{const holdings=document.querySelector('.portfolio-holdings');const analysis=document.querySelector('.dashboard-analysis');return !!holdings&&!!analysis&&holdings.getBoundingClientRect().top<analysis.getBoundingClientRect().top&&!!(holdings.compareDocumentPosition(analysis)&Node.DOCUMENT_POSITION_FOLLOWING)})()",
    "holdings come before trends and comparisons",
  );
  await check(
    "[...document.querySelectorAll('.analysis-grid > .card')].every(card=>{const style=getComputedStyle(card);const room=card.getBoundingClientRect().bottom-card.lastElementChild.getBoundingClientRect().bottom;return room<=parseFloat(style.paddingBottom)+16})",
    "analysis cards end with their content instead of stretching into empty space",
  );
  await evaluate(
    "[...document.querySelectorAll('.portfolio-dashboard > .page-nav button')].find(button=>button.textContent==='Holdings').click()",
  );
  await check(
    "document.activeElement?.id==='holdings-heading' && location.hash==='#overview'",
    "the section bar moves focus to holdings without changing route",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "document.querySelector('.portfolio-dashboard > .page-nav [aria-current]')?.textContent==='Holdings'",
      )) === true,
    "the section bar marks the section it moved to",
  );
  await evaluate(
    "[...document.querySelectorAll('.portfolio-dashboard > .page-nav button')].find(button=>button.textContent==='Trends').click()",
  );
  await check(
    "document.activeElement?.id==='monthly-change-title' && !!document.activeElement.closest('.dashboard-analysis') && !document.activeElement.closest('details:not([open])')",
    "the section bar focuses the Month on month gain card, the first of the trends",
  );
  // Compare funds opens a panel above the page and builds its content on first opening; opened and closed, the
  // explanation stays in the page for the check below.
  await evaluate(
    "(async()=>{const row=document.getElementById('funds-chart-title').closest('figure').querySelector('.card-dialog > button');row.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));row.parentElement.querySelector('.detail-dialog-close').click();await new Promise(r=>setTimeout(r,400))})()",
  );
  // The decided Value of each fund (portfolio-mobile-redesign.md): a two-column legend of nickname, dotted key with what was
  // put in, solid key with what it is worth, a value axis that starts at 0, and the explanation inside Compare funds.
  await check(
    "(()=>{const fig=document.getElementById('funds-chart-title').closest('figure');const legend=fig.querySelector('.fund-legend');const items=[...legend.children];const cols=new Set(items.map(li=>Math.round(li.getBoundingClientRect().left))).size;const labels=[...fig.querySelectorAll('.chart-grid text')].map(t=>t.textContent);const note=fig.querySelector('.chart-highlight .chart-note')?.textContent??'';const stroke=(el)=>getComputedStyle(el).stroke;return items.length>0&&cols>=2&&items.every(li=>li.querySelector('.fund-legend-key.dotted')&&li.querySelector('.fund-legend-value .fund-legend-key:not(.dotted)')&&stroke(li.querySelector('.dotted'))===stroke(li.querySelector('.fund-legend-value svg')))&&labels[0]==='0'&&!labels.some(t=>t.startsWith('-'))&&note.startsWith('Dotted line: net invested.')&&!fig.querySelector('.chart-subtitle')&&!legend.matches('[aria-hidden=true]')})()",
    "Value of each fund reads put in and now worth in two or more columns, on an axis from 0",
  );
  // A wide screen fills what it is given: the Portfolio value card shares the Performance card's height with its action at the
  // foot and no empty band under it, the legend takes more columns with every fund's figures on shared rows, and each
  // year of returns is one row of twelve.
  await check(
    "(()=>{const hero=document.querySelector('.hero');const last=[...hero.children].at(-1);return hero.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom<=parseFloat(getComputedStyle(hero).paddingBottom)+2})()",
    "the Portfolio value card keeps its action at its foot with no empty band under it",
  );
  await check(
    "(()=>{const items=[...document.querySelectorAll('.fund-legend > li')];const rows=new Map();items.forEach(li=>{const k=Math.round(li.getBoundingClientRect().top);rows.set(k,[...(rows.get(k)??[]),li])});const cols=new Set(items.map(li=>Math.round(li.getBoundingClientRect().left))).size;return cols>=3&&[...rows.values()].every(row=>new Set(row.map(li=>Math.round(li.querySelector('.fund-legend-value').getBoundingClientRect().top))).size===1)})()",
    "the legend of a wide card has three or more columns, with every fund's figures on shared rows",
  );
  await check(
    "[...document.querySelectorAll('.returns-year')].every(year=>{const halves=[...year.querySelectorAll('.returns-half')];return halves.length<2||Math.round(halves[0].getBoundingClientRect().top)===Math.round(halves[1].getBoundingClientRect().top)})",
    "each year of returns is one row of twelve on a wide card",
  );
  // The decided About this data card: the last card, a context line, Activity, Reports and Checkpoints with a right chevron,
  // Definitions last and opening in a panel above the page, and no free-standing footer under it.
  await check(
    "(()=>{const card=document.querySelector('.portfolio-dashboard > .about-data');const parts=[...card.children].map(e=>e.className.split(' ')[0]||e.tagName.toLowerCase());const rows=[...card.querySelectorAll('a.row-link')];return card===card.parentElement.lastElementChild&&/^\\d+ statements? over \\d+ months? since \\d{1,2} [A-Z][a-z]+ \\d{4} \u00b7 \\d+ funds? ever held$/.test(card.querySelector('.about-context').textContent.trim())&&rows.map(r=>r.textContent.trim()).join()==='Activity,Reports,Checkpoints'&&rows.every(r=>!!r.querySelector('svg'))&&card.lastElementChild.matches('.card-dialog')&&card.lastElementChild.querySelector(':scope > button').textContent.trim()==='Definitions'&&!document.querySelector('.portfolio-dashboard > .more')})()",
    "About this data is the last card, with its context line, three linked rows and Definitions last",
  );
  await evaluate("document.querySelector('.about-data .card-dialog > button').click()");
  await check(
    "(()=>{const d=document.querySelector('.about-data dialog');return d.open&&d.matches(':modal')&&d.querySelectorAll('.glossary dt').length>5&&d.textContent.includes('Exact definitions')})()",
    "Definitions opens in a panel with the plain meanings and the exact definitions",
  );
  await evaluate(
    "(async()=>{document.querySelector('.about-data .detail-dialog-close').click();await new Promise(r=>setTimeout(r,400))})()",
  );
  await evaluate("document.querySelector('.about-data a[href=\"#reports\"]').click()");
  await waitFor(
    async () =>
      (await evaluate(
        "location.hash==='#reports'&&document.querySelector('h1').textContent==='Reports'&&!!document.querySelector('.report-row')",
      )) === true,
    "direct navigation to Reports",
  );
  await check(
    "(()=>{const shown=e=>e!==null&&e.checkVisibility();const months=[...document.querySelectorAll('.report-row')].map(row=>row.dataset.month);const years=[...document.querySelectorAll('.report-year')];return shown(document.querySelector('.reports-funds select'))&&shown(document.querySelector('.reports-sort select'))&&months.length>12&&months.every((month,i)=>i===0||months[i-1]>month)&&years.every(year=>{const title=year.querySelector('.card-title').textContent;return [...year.querySelectorAll('.report-row')].every(row=>row.dataset.month.startsWith(title+'-'))})&&[...document.querySelectorAll('.report-row')].every(row=>row.querySelector('a').getAttribute('href')==='#reports/'+row.dataset.month)&&!document.querySelector('.reports details')})()",
    "Reports lists every month in its year, newest first, each the way into its own report, with its choices on show",
  );
  const reportShown = (month: string): Promise<void> =>
    waitFor(
      async () =>
        (await evaluate(
          `location.hash==='#reports/${month}'&&document.querySelector('.month-summary time')?.dateTime.startsWith('${month}')===true&&document.querySelector('[data-page-exiting]')===null`,
        )) === true,
      `the report of ${month}`,
    );
  await evaluate("document.querySelector('.report-row[data-month=\"2026-10\"] a').click()");
  await reportShown("2026-10");
  await check(
    "(()=>{const order=[...document.querySelector('.report').children].map(n=>['page-nav','month-summary','report-change','month-funds-card'].find(name=>n.classList.contains(name)));return document.querySelector('h1').textContent==='October 2026'&&order.join()==='page-nav,month-summary,report-change,month-funds-card'&&document.querySelectorAll('.month-funds-card .holdings-list > li').length>0&&!document.querySelector('.month-funds-card .holdings-list > li').closest('details:not([open])')})()",
    "a report reads its months, where the month ended, what changed in it, then its funds",
  );
  // A step takes the place of the month shown, so one Back returns to the list however many months were read.
  await evaluate("document.querySelector('.month-step.previous').click()");
  await reportShown("2026-09");
  await evaluate("history.back()");
  await waitFor(
    async () => (await evaluate("location.hash==='#reports'&&!!document.querySelector('.report-row')")) === true,
    "one Back from a stepped report returns to the list",
  );
  // On Portfolio, the month's name and a month of Monthly returns are both the way into that month's report.
  for (const link of [".monthly-card .month-change-label a", ".returns-card a.returns-cell:not([href$='-12'])"]) {
    await visit("overview", 1440);
    const href = String(await evaluate(`document.querySelector(${JSON.stringify(link)}).getAttribute('href')`));
    await evaluate(`document.querySelector(${JSON.stringify(link)}).click()`);
    await reportShown(href.slice("#reports/".length));
  }
  await visit("overview", 1440, "different");
  await check(
    "document.querySelectorAll('.holdings-list > li').length===4&&!document.querySelector('.holdings-group')",
    "a short list is four boxes, with no group headers",
  );
}
