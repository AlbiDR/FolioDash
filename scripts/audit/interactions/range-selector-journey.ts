// Range selector journey: selection, keys, motion, reduced motion and privacy.
import { setTimeout as delay } from "node:timers/promises";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";

export async function rangeSelectorJourney({ call, evaluate, waitFor, check, visit }: JourneyContext): Promise<void> {
  await visit("overview");
  await check(
    "[...document.querySelectorAll('.range-selector button')].every(n=>getComputedStyle(n).getPropertyValue('--interaction-family').trim()==='period-option')",
    "period options retain their specific contract classification",
  );
  await evaluate(
    "window.auditSelector=document.querySelector('.range-selector');window.auditOption=window.auditSelector.querySelector('button');window.auditChart=document.querySelector('#total-chart-title').closest('figure');window.auditPaths=[...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d'));window.auditOption.focus();window.auditOption.click()",
  );
  await delay(WAIT.selectorReady);
  await check(
    "document.querySelector('.range-selector')===window.auditSelector && document.querySelector('.range-selector button')===window.auditOption && document.activeElement===window.auditOption",
    "range change retains DOM and keyboard focus",
  );
  await check(
    // One roving tab stop per segmented group; the chart's line choice beside it is a group of its own.
    "window.auditSelector.querySelector('button[aria-pressed=true]').textContent==='1M' && window.auditSelector.querySelectorAll('button[tabindex=\"0\"]').length===1",
    "range selection and roving tab stop",
  );
  await check(
    "window.auditSelector.getAnimations({subtree:true}).some(a=>a.transitionProperty==='translate'&&a.playState==='running')",
    "selection underline is moving between positions",
  );
  await check(
    "window.auditChart.querySelector('.chart-svg').getAnimations().some(a=>a.playState==='running')",
    "resulting chart has an update cue",
  );
  await check(
    "JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))!==JSON.stringify(window.auditPaths)",
    "range applies actual chart geometry immediately",
  );
  await evaluate(
    "window.auditGeometry=[...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d'))",
  );
  await delay(WAIT.transition);
  await check(
    "JSON.stringify(window.auditGeometry)===JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))",
    "chart cue never interpolates financial paths",
  );
  // Slow CI renderers can still be settling the preceding real range change.
  // Wait for it to finish before proving that a reselect starts no new cue.
  await waitFor(
    async () =>
      (await evaluate(
        "window.auditChart.querySelector('.chart-svg').getAnimations().every(a=>a.playState!=='running')",
      )) === true,
    "initial range update settles before its active-period reselect",
  );
  await evaluate(
    "window.auditPaths=[...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d'));window.auditOption.click()",
  );
  await delay(WAIT.key);
  await check(
    "!window.auditChart.querySelector('.chart-svg').getAnimations().some(a=>a.playState==='running') && JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))===JSON.stringify(window.auditPaths)",
    "active-period reselect does not restart chart or change data",
  );
  // A real period change morphs the plotted lines between axes and settles to no transform at all.
  await evaluate(
    "window.auditLayer=window.auditChart.querySelector('.chart-svg > g:not([class]) > g:not([class])');[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6M').click()",
  );
  await delay(WAIT.frame);
  await check(
    "window.auditLayer.getAnimations().some(a=>a.playState==='running'&&a.effect.getComputedTiming().progress<1)&&getComputedStyle(window.auditLayer).transform!=='none'",
    "period change morphs the plotted lines between axes",
  );
  await check(
    "[...document.querySelectorAll('.desktop-holdings .sparkline > g')].some(g=>g.getAnimations().some(a=>a.playState==='running'))",
    "holdings trends reshape with the period",
  );
  await check(
    "[...document.querySelectorAll('.bars-item')].some(g=>g.getAnimations().some(a=>a.playState==='running'))",
    "monthly bars glide to their places for the new period",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "window.auditLayer.getAnimations().length===0&&getComputedStyle(window.auditLayer).transform==='none'",
      )) === true,
    "morph settles to the exact new geometry",
  );
  await check(
    "JSON.stringify([...window.auditChart.querySelectorAll('path.line')].map(p=>p.getAttribute('d')))!==JSON.stringify(window.auditPaths)",
    "morphed chart keeps the exact new path data",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='3M').click()");
  await delay(WAIT.frame);
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight" });
  await delay(WAIT.frame);
  await check(
    "document.activeElement.textContent==='6M' && document.activeElement.getAttribute('aria-pressed')==='true'",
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
  await check("document.activeElement.textContent==='1M'", "Home selects 1M");
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='All').click()");
  await delay(WAIT.key);
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6M').click()");
  await delay(WAIT.frame);
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='3M').click()");
  await delay(WAIT.rangeRedraw);
  await check(
    "window.auditSelector===document.querySelector('.range-selector') && window.auditSelector.querySelector('[aria-pressed=true]').textContent==='3M'",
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
        "(()=>{window.auditSelector.querySelector('.tab-underline').getBoundingClientRect();return window.auditSelector.getAnimations({subtree:true}).every(a=>a.playState!=='running')})()",
      )) === true,
    "RTL selection underline animation settlement",
  );
  // The measured underline sits under the chosen label exactly as drawn, focused: a period tab does not lift on focus.
  await check(
    "(()=>{const s=window.auditSelector.querySelector('.tab-underline').getBoundingClientRect(),a=document.activeElement,b=a.getBoundingClientRect(),l=a.querySelector('.range-tab-label').getBoundingClientRect();return a.matches(':focus-visible')&&Math.abs(s.left-l.left)<1&&Math.abs(s.width-l.width)<1&&Math.abs(s.bottom-b.bottom)<1})()",
    "RTL selection underline sits under the selected label",
  );
  await evaluate("window.auditSelector.dir='ltr';window.auditOption.focus()");
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate("window.auditOption.click()");
  await delay(WAIT.frame);
  await check(
    "window.auditChart.getAnimations({subtree:true}).every(a=>a.playState!=='running') && document.activeElement===window.auditOption",
    "reduced-motion range update retains focus with no running motion",
  );
  await evaluate("[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6M').click()");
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
    "reduced motion keeps card hover edge without lifting it",
  );
  await evaluate("window.auditOption.click()");
  await delay(WAIT.frame);
  const reducedDocument = await call("DOM.getDocument");
  const reducedOption = await call("DOM.querySelector", {
    nodeId: (reducedDocument["root"] as { nodeId: number }).nodeId,
    selector: ".range-selector button",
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
    "document.querySelector('.privacy-toggle').click();[...window.auditSelector.querySelectorAll('button')].find(b=>b.textContent==='6M').click()",
  );
  await delay(WAIT.pointer);
  await check(
    "document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true' && window.auditChart.querySelector('.chart-svg').getAnimations().some(a=>a.playState==='running') && !window.auditChart.querySelector('[data-value]')",
    "hidden-amount range changes retain motion without exposing values",
  );
  await evaluate("document.querySelector('.privacy-toggle').click()");
  await delay(WAIT.frame);
  await check(
    "window.auditChart.querySelector('.chart-svg').getAnimations().every(a=>a.playState!=='running')",
    "privacy changes immediately cancel a running plot cue",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  const hoverCard = (await evaluate(
    // The richer summary can put this card below the first viewport. Inspect it where a real pointer can reach it.
    "(()=>{window.auditCard.scrollIntoView({block:'center',behavior:'instant'});const r=window.auditCard.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()",
  )) as { x: number; y: number };
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: hoverCard.x, y: hoverCard.y });
  // Hover feedback is restricted to fine pointers. Some renderers, including the Linux headless Chrome in CI, report no fine
  // pointer, and no CDP emulation can change that. So a hovered card must lift where a fine pointer exists and must not lift
  // where it does not. The lift is a 220ms transition, so a lift is awaited rather than sampled after a fixed delay.
  const finePointer = (await evaluate("matchMedia('(hover: hover) and (pointer: fine)').matches")) === true;
  await waitFor(
    async () =>
      (await evaluate(
        finePointer
          ? "window.auditCard.matches(':hover')&&getComputedStyle(window.auditCard).translate==='0px -2px'&&getComputedStyle(window.auditCard).boxShadow.includes('inset')"
          : "window.auditCard.matches(':hover')&&getComputedStyle(window.auditCard).translate==='none'",
      )) === true,
    finePointer
      ? "fine-pointer card hover lifts the card and brightens its edge"
      : "a renderer without a fine pointer leaves a hovered card unlifted",
  );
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
