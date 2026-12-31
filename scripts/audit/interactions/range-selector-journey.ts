// Range selector journey: selection, keys, motion, reduced motion and privacy.
import { setTimeout as delay } from "node:timers/promises";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";

/** A pressed period must move the line within this many frames. */
const PROMPT_FRAMES = 6;

export async function rangeSelectorJourney({ call, evaluate, waitFor, check, visit }: JourneyContext): Promise<void> {
  await visit("overview");
  await check(
    "[...document.querySelectorAll('.range-selector button')].every(n=>getComputedStyle(n).getPropertyValue('--interaction-family').trim()==='period-option')",
    "period options retain their specific contract classification",
  );
  // The line of the period chosen next, as it is drawn when nothing moves: what the moving line must come to rest on.
  const linePaths = `JSON.stringify([...document.querySelector('#total-chart-title').closest('figure').querySelectorAll('path.line')].map(p=>p.getAttribute('d')))`;
  const barPaths = `JSON.stringify([...document.querySelectorAll('.bars-now .bar')].map(p=>p.getAttribute('d')))`;
  const pressPeriod = (name: string): string =>
    `[...document.querySelectorAll('.range-selector[data-size=range] button')].find(b=>b.textContent==='${name}').click()`;
  // How many frames pass until the line is drawn somewhere else, and what is true on that frame. Frames and not
  // milliseconds: the line moves on the fourth frame, which a slow machine shows long after any fixed wait.
  const watchLine = `window.auditMoved=(async()=>{const was=${linePaths};for(let frame=1;frame<=60;frame++){await new Promise(requestAnimationFrame);const now=${linePaths};if(now!==was){const layer=window.auditChart.querySelector('.chart-lines > g');return {frame,now,running:layer.getAnimations().some(a=>a.playState==='running'&&a.effect.getComputedTiming().progress<1),transform:getComputedStyle(layer).transform}}}return {frame:Infinity}})();`;
  const opened = await evaluate(
    "document.querySelector('.range-selector[data-size=range] button[aria-pressed=true]').textContent",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate(pressPeriod("1 week"));
  await delay(WAIT.transition);
  const still = await evaluate(linePaths);
  await evaluate(pressPeriod(String(opened)));
  await delay(WAIT.transition);
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await evaluate(
    "window.auditSelector=document.querySelector('.range-selector[data-size=range]');window.auditOption=window.auditSelector.querySelector('button');window.auditChart=document.querySelector('#total-chart-title').closest('figure');window.auditPaths=[...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d'));window.auditOption.focus();" +
      watchLine +
      "window.auditOption.click()",
  );
  await delay(WAIT.selectorReady);
  await check(
    "document.querySelector('.range-selector[data-size=range]')===window.auditSelector && document.querySelector('.range-selector[data-size=range] button')===window.auditOption && document.activeElement===window.auditOption",
    "range change retains DOM and keyboard focus",
  );
  await check(
    // One roving tab stop per segmented group; the chart's line choice beside it is a group of its own.
    "window.auditSelector.querySelector('button[aria-pressed=true]').textContent==='1 week' && window.auditSelector.querySelectorAll('button[tabindex=\"0\"]').length===1",
    "range selection and roving tab stop",
  );
  await check(
    "window.auditSelector.querySelector('.choice-thumb').getAnimations().some(a=>a.playState==='running')",
    "selection thumb is moving between positions",
  );
  await check(
    "[...window.auditChart.querySelectorAll('.chart-lines > g')].some(g=>g.getAnimations({subtree:true}).some(a=>a.playState==='running'))",
    "resulting chart has an update cue",
  );
  await check(
    `window.auditMoved.then(moved=>moved.frame<=${String(PROMPT_FRAMES)})`,
    "range applies actual chart geometry immediately",
  );
  // Slow CI renderers can still be settling the preceding real range change.
  // Wait for it to finish before proving that a reselect starts no new cue.
  await waitFor(
    async () =>
      (await evaluate(
        "[...window.auditChart.querySelectorAll('.chart-lines > g')].every(g=>g.getAnimations({subtree:true}).every(a=>a.playState!=='running'))",
      )) === true,
    "initial range update settles before its active-period reselect",
  );
  // On its way the line may take shapes between two periods (owner, 2026-12-26). At rest it is exactly the computed one.
  await waitFor(
    async () => (await evaluate(linePaths)) === still,
    "moving chart line comes to rest exactly on the recorded values",
  );
  await delay(WAIT.transition);
  await check(`${linePaths}===${JSON.stringify(still)}`, "chart line at rest never leaves the recorded values");
  await evaluate(
    "window.auditPaths=[...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d'));window.auditOption.click()",
  );
  await delay(WAIT.key);
  await check(
    "![...window.auditChart.querySelectorAll('.chart-lines > g')].some(g=>g.getAnimations({subtree:true}).some(a=>a.playState==='running')) && JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))===JSON.stringify(window.auditPaths)",
    "active-period reselect does not restart chart or change data",
  );
  // A real period change moves the view along the one curve: on the way the line is drawn afresh at places that are
  // neither the old period's nor the new one's, and no picture of it is stretched.
  await evaluate(
    "window.auditLayer=window.auditChart.querySelector('.chart-lines > g');" +
      watchLine +
      "[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='1 year').click()",
  );
  await check(
    `window.auditMoved.then(moved=>{window.auditMidway=moved.now;return moved.frame<=${String(PROMPT_FRAMES)}&&moved.running&&moved.transform==='none'})`,
    "period change moves the plotted lines between axes",
  );
  await check(
    `(()=>{window.auditBars=${barPaths};return [...document.querySelectorAll('.bars-svg > g')].some(g=>g.getAnimations().some(a=>a.playState==='running'))})()`,
    "monthly bars glide to their places for the new period",
  );
  await waitFor(
    async () =>
      (await evaluate(`window.auditLayer.getAnimations().length===0&&${linePaths}!==window.auditMidway`)) === true,
    "moving line settles to the exact new geometry",
  );
  await waitFor(
    async () =>
      (await evaluate(
        `![...document.querySelectorAll('.bars-svg > g')].some(g=>g.getAnimations().length>0)&&${barPaths}!==window.auditBars`,
      )) === true,
    "moving bars come to rest in other places than they had on the way",
  );
  await check(
    "JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))!==JSON.stringify(window.auditPaths)",
    "moved chart keeps the exact new path data",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='3 months').click()");
  await delay(WAIT.frame);
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight" });
  await delay(WAIT.frame);
  await check(
    "document.activeElement.textContent==='6 months' && document.activeElement.getAttribute('aria-pressed')==='true'",
    "arrow key synchronizes focus and selection",
  );
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "End", code: "End" });
  await delay(WAIT.key);
  await check(
    "document.activeElement.textContent==='All' && document.activeElement.getAttribute('aria-pressed')==='true'",
    "End selects All",
  );
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Home", code: "Home" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Home", code: "Home" });
  await delay(WAIT.frame);
  await check("document.activeElement.textContent==='1 week'", "Home selects 1W");
  // Slid along with the mouse from All: nothing is chosen on the way, and the choice is where it lets go.
  const placeOf = async (name: string): Promise<{ x: number; y: number }> =>
    JSON.parse(
      String(
        await evaluate(
          `(()=>{const b=[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='${name}').getBoundingClientRect();return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2})})()`,
        ),
      ),
    ) as { x: number; y: number };
  const mouse = (type: string, at: { x: number; y: number }): Promise<unknown> =>
    call("Input.dispatchMouseEvent", {
      type,
      ...at,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  await evaluate("window.auditSelector.scrollIntoView({block:'center'})");
  await delay(WAIT.frame);
  await mouse("mousePressed", await placeOf("1 week"));
  await mouse("mouseMoved", await placeOf("1 month"));
  await mouse("mouseMoved", await placeOf("6 months"));
  await check(
    "window.auditSelector.hasAttribute('data-sliding')&&window.auditSelector.querySelector('[aria-pressed=true]').textContent==='1 week'",
    "a slide along the periods chooses none of those it passes",
  );
  await mouse("mouseReleased", await placeOf("6 months"));
  await delay(WAIT.rangeRedraw);
  await check(
    "!window.auditSelector.hasAttribute('data-sliding')&&window.auditSelector.querySelector('[aria-pressed=true]').textContent==='6 months'",
    "a slide chooses the period it ends on",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='All').click()");
  await delay(WAIT.key);
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6 months').click()");
  await delay(WAIT.frame);
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='3 months').click()");
  await delay(WAIT.rangeRedraw);
  await check(
    "window.auditSelector===document.querySelector('.range-selector[data-size=range]') && window.auditSelector.querySelector('[aria-pressed=true]').textContent==='3 months'",
    "rapid range changes settle on the latest period",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='All').focus()");
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    text: "\r",
    unmodifiedText: "\r",
  });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await delay(WAIT.key);
  await check(
    "document.activeElement.textContent==='All' && document.activeElement.getAttribute('aria-pressed')==='true'",
    "Enter activates the focused period",
  );
  await evaluate("window.auditOption.focus()");
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: " ",
    code: "Space",
    windowsVirtualKeyCode: 32,
    text: " ",
    unmodifiedText: " ",
  });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await delay(WAIT.key);
  await check(
    "document.activeElement===window.auditOption && document.activeElement.getAttribute('aria-pressed')==='true'",
    "Space activates the focused period",
  );
  await evaluate("window.auditSelector.dir='rtl'");
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight" });
  await delay(WAIT.key);
  await check("document.activeElement.textContent==='All'", "RTL arrow navigation reverses correctly");
  // Renderer scheduling on CI can outlast a fixed delay; inspect final geometry only after actual settlement.
  await waitFor(
    async () =>
      (await evaluate(
        "(()=>{window.auditSelector.querySelector('.choice-thumb').getBoundingClientRect();return window.auditSelector.getAnimations({subtree:true}).every(a=>a.playState!=='running')})()",
      )) === true,
    "RTL selection thumb settlement",
  );
  // The thumb lies over the chosen option exactly as drawn, also while the option has the focus.
  await check(
    "(()=>{const s=window.auditSelector.querySelector('.choice-thumb').getBoundingClientRect(),a=document.activeElement,b=a.getBoundingClientRect();return a.matches(':focus-visible')&&['left','right','top','bottom'].every(side=>Math.abs(s[side]-b[side])<0.5)})()",
    "RTL selection thumb lies over the selected option",
  );
  await evaluate("window.auditSelector.dir='ltr';window.auditOption.focus()");
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate("window.auditOption.click()");
  await delay(WAIT.frame);
  await check(
    "window.auditChart.getAnimations({subtree:true}).every(a=>a.playState!=='running') && document.activeElement===window.auditOption",
    "reduced-motion range update retains focus with no running motion",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6 months').click()");
  await delay(WAIT.frame);
  await check(
    "window.auditLayer.getAnimations().length===0&&getComputedStyle(window.auditLayer).transform==='none'",
    "reduced motion draws a period change at once without a morph",
  );
  const reducedCard = (await evaluate(
    "(()=>{window.auditCard=document.querySelector('.portfolio-holdings');window.auditCard.scrollIntoView({block:'center',behavior:'instant'});const r=window.auditCard.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()",
  )) as { x: number; y: number };
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: reducedCard.x, y: reducedCard.y });
  await delay(WAIT.frame);
  await check(
    "window.auditCard.matches(':hover')&&getComputedStyle(window.auditCard).translate==='none'",
    "reduced motion leaves a hovered card where it is",
  );
  await evaluate("window.auditOption.click()");
  await delay(WAIT.frame);
  const reducedDocument = await call("DOM.getDocument");
  const reducedOption = await call("DOM.querySelector", {
    nodeId: (reducedDocument["root"] as { nodeId: number }).nodeId,
    selector: ".range-selector[data-size=range] button",
  });
  await call("CSS.forcePseudoState", { nodeId: reducedOption["nodeId"], forcedPseudoClasses: ["active"] });
  await check(
    "(()=>{const s=getComputedStyle(window.auditOption);return (s.scale==='none'||s.scale==='1')&&(s.translate==='none'||/^0px(?: 0px)?$/.test(s.translate))})()",
    "reduced-motion press stays geometrically still",
  );
  await call("CSS.forcePseudoState", { nodeId: reducedOption["nodeId"], forcedPseudoClasses: [] });
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  await evaluate(
    "document.querySelector('.privacy-toggle').click();[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6 months').click()",
  );
  await delay(WAIT.pointer);
  await check(
    "document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true' && [...window.auditChart.querySelectorAll('.chart-lines > g')].some(g=>g.getAnimations({subtree:true}).some(a=>a.playState==='running')) && !window.auditChart.querySelector('[data-value]')",
    "hidden-amount range changes retain motion without exposing values",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  // Showing amounts leaves the line on its way, which says no amount, and it comes to rest as before.
  await waitFor(
    async () =>
      (await evaluate(
        "[...window.auditChart.querySelectorAll('.chart-lines > g')].every(g=>g.getAnimations({subtree:true}).every(a=>a.playState!=='running'))",
      )) === true,
    "the line comes to rest after a privacy change on its way",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  // A card cannot be pressed, so nothing about its surface may answer a pointer, on any kind of pointer. The look is taken
  // before the pointer arrives and compared once a transition of the shared lift's length would have ended. The holdings
  // come last, so the page stays where the next check expects it.
  const cardLook =
    "(()=>{const s=getComputedStyle(window.auditCard);return [s.translate,s.transform,s.scale,s.boxShadow,s.backgroundColor,s.backgroundImage,s.borderColor,s.outlineStyle].join('|')})()";
  for (const [name, selector] of [
    ["the deep card", ".hero"],
    ["a chart", ".chart"],
    ["a card", ".portfolio-holdings"],
  ] as const) {
    await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
    const middle = (await evaluate(
      // The richer summary can put a card below the first viewport. Inspect it where a real pointer can reach it.
      `(()=>{window.auditCard=document.querySelector('${selector}');window.auditCard.scrollIntoView({block:'center',behavior:'instant'});const r=window.auditCard.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`,
    )) as { x: number; y: number };
    await waitFor(
      async () =>
        (await evaluate(
          "!window.auditCard.matches(':hover')&&window.auditCard.getAnimations().every(a=>a.playState!=='running')",
        )) === true,
      `${name} has arrived and is at rest`,
    );
    await delay(WAIT.indicatorLeave);
    const atRest = await evaluate(cardLook);
    await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: middle.x, y: middle.y });
    await waitFor(
      async () => (await evaluate("window.auditCard.matches(':hover')")) === true,
      `the pointer rests on ${name}`,
    );
    await delay(WAIT.indicatorLeave);
    await check(
      `window.auditCard.matches(':hover')&&(${cardLook})===${JSON.stringify(atRest)}`,
      `${name} under a pointer keeps the look it has at rest`,
    );
  }
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
  await delay(WAIT.indicatorLeave);
  // A route change moves the current page out before the next screen mounts, and the next page arrives afterwards.
  // The exit is the page's own animation, or a view transition's outgoing image where the browser has them (FD-029).
  await check(
    `new Promise((resolve) => {
      const deadline = performance.now() + 500;
      location.hash = '#expenses';
      const sample = () => {
        const exit = document.getElementById('main-content').getAnimations()
          .some((a) => a.playState === 'running' && a.effect.getComputedTiming().fill === 'forwards');
        const outgoing = document.getAnimations()
          .some((a) => a.playState === 'running' && String(a.effect?.pseudoElement ?? '').startsWith('::view-transition-old(root)'));
        if (exit || outgoing) resolve(true);
        else if (performance.now() > deadline) resolve(false);
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    })`,
    "a route change moves the current page out before the next one mounts",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "!document.getElementById('main-content').inert&&!document.querySelector('[data-page-exiting]')&&document.getElementById('main-content').getAnimations().every(a=>a.playState!=='running')",
      )) === true,
    "the next page settles in and is interactive",
  );
  await check("location.hash==='#expenses'", "the route change reaches the expenses screen");
  // The journeys that follow start from the Portfolio, as they always have.
  await visit("overview");
}
