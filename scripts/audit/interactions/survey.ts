// Control inspection: samples every rendered control at rest, hover, focus, press and release, and measures the contrast
// of every ring keyboard focus draws, in the light and the dark theme.
import type { LocalBrowser } from "../../lib/local-browser.ts";
import { TIME_DRIVEN_MOTION } from "../../lib/demo-page.ts";
import { pageScript } from "../../lib/page-script.ts";
import { MIN_RING_CONTRAST } from "../contrast/painted-colors.ts";
import { animatedFeedback, movingProperties, visibleStyles, type Styles } from "./feedback.ts";
import { faintRing, type RingReport } from "./ring-policy.ts";
import { counters, metRings, problems, recordedRings, report, type RenderedControl } from "./state.ts";

const MARK = "data-interaction-audit";
/** What stands around a control and answers for it: the row of a tick box, and the box of an amount. A pointer or
 * a press on the control is on them as well, which a forced state is not, so they are forced with it. */
const HOSTS = "label.check,.expense-field,.fund-card";
const HOST_MARK = "data-interaction-audit-host";
const ringScript = await pageScript(new URL("./ring-probe.ts", import.meta.url), "__rings");
/** The syntax of every custom property the page's stylesheets register, by name. */
const REGISTERED = `(()=>{const found={};const read=rules=>{for(const rule of rules){if(rule instanceof CSSPropertyRule)found[rule.name]=rule.syntax;else if(rule.cssRules)read(rule.cssRules)}};for(const sheet of document.styleSheets)read(sheet.cssRules);return found})()`;

/** The styles of one control, or of its host, and which of their properties move. */
type Sampled = Pick<RenderedControl, "signature" | "animated">;

export function surveyStates({ call, evaluate, evaluateWith, waitFor }: LocalBrowser) {
  const settled = `${TIME_DRIVEN_MOTION}.every(a=>a.playState!=='running'||a.effect?.getComputedTiming().iterations===Infinity)`;
  const snapshot = async (assign = false): Promise<RenderedControl[]> => {
    const controls = (await evaluate(`(()=>{
    const selector='button,a[href],input:not([type="hidden"]),select,textarea,summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="radio"],[role="menuitem"],[role="option"],[role="slider"],[role="link"],[tabindex]:not([tabindex="-1"]),.chart-svg';
    const nodes=[...document.querySelectorAll(selector)].filter(n=>{const r=n.getBoundingClientRect();let p=n.parentElement;while(p){if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope > summary')?.contains(n))return false;p=p.parentElement}return r.width>0&&r.height>0&&!n.closest('[hidden],[inert],[aria-hidden=true]')&&getComputedStyle(n).visibility!=='hidden'});
    if(${String(assign)})document.querySelectorAll('[${MARK}],[${HOST_MARK}]').forEach(n=>{n.removeAttribute('${MARK}');n.removeAttribute('${HOST_MARK}')});
    const styles=n=>{const s=getComputedStyle(n);return {signature:JSON.stringify({'box-shadow':s.boxShadow,'border-color':s.borderColor,'background-color':s.backgroundColor,opacity:s.opacity,filter:s.filter,scale:s.scale,translate:s.translate,transform:s.transform,'text-underline-offset':s.textUnderlineOffset,'background-image':s.backgroundImage,'outline-color':s.outlineColor,'outline-style':s.outlineStyle,'outline-width':s.outlineWidth,'outline-offset':s.outlineOffset,...Object.fromEntries(s.transitionProperty.split(',').map(p=>p.trim()).filter(p=>p.startsWith('--')).map(p=>[p,s.getPropertyValue(p).trim()]))}),animated:s.transitionProperty.split(',').map((p,i)=>parseFloat(s.transitionDuration.split(',')[i%s.transitionDuration.split(',').length])>0?p.trim():'').filter(Boolean)}};
    return nodes.map((n,i)=>{const host=n.closest('${HOSTS}');if(${String(assign)}){n.setAttribute('${MARK}',String(i));host?.setAttribute('${HOST_MARK}','')}const s=getComputedStyle(n);return {id:n.getAttribute('${MARK}'),tag:n.tagName.toLowerCase(),label:n.getAttribute('href')?.startsWith('mailto:')?'Contact email':(n.getAttribute('aria-label')||n.textContent||n.getAttribute('type')||n.tagName).trim().replace(/\\s+/g,' ').slice(0,90),family:s.getPropertyValue('--interaction-family').trim(),disabled:n.matches(':disabled,[aria-disabled=true]'),...styles(n),host:host===null?null:styles(host),duration:s.transitionDuration.split(',').some(v=>parseFloat(v)>0)}})
  })()`)) as RenderedControl[];
    const registered = (await evaluate(REGISTERED)) as Record<string, string>;
    const read = (part: Sampled): Sampled => ({
      animated: movingProperties(part.animated, registered),
      signature: JSON.stringify(visibleStyles(JSON.parse(part.signature) as Styles)),
    });
    return controls.map((control) => ({
      ...control,
      ...read(control),
      host: control.host === null ? null : read(control.host),
    }));
  };
  /**
   * Whether a chart answers: a pointer in the middle of its plot, or a finger where there is no hover, must bring up a
   * reading beside it, and leaving must take the reading away. A chart draws no edge, so its own style says nothing.
   */
  const readsAPoint = async (id: string, hover: boolean): Promise<boolean> => {
    const reading = `!!document.querySelector('[${MARK}="${id}"]').closest('.chart-plot,.bars,figure')?.querySelector('.chart-guide,.chart-inspection-tooltip,.date-pill')`;
    const point = (types: string[]): Promise<unknown> =>
      evaluateWith(
        (selector, events, pointerType) => {
          const chart = document.querySelector(selector);
          if (chart === null) throw new Error("The chart under inspection is gone.");
          const box = chart.getBoundingClientRect();
          for (const type of events)
            chart.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                cancelable: true,
                isPrimary: true,
                button: type === "pointermove" ? -1 : 0,
                pointerType,
                clientX: box.left + box.width / 2,
                clientY: box.top + box.height / 2,
              }),
            );
        },
        `[${MARK}="${id}"]`,
        types,
        hover ? "mouse" : "touch",
      );
    if ((await evaluate(reading)) === true) return false;
    await point(hover ? ["pointermove"] : ["pointerdown", "pointermove"]);
    const shown = await waitFor(async () => (await evaluate(reading)) === true, "chart reading").then(
      () => true,
      () => false,
    );
    await point(hover ? ["pointerleave"] : ["pointercancel"]);
    const gone = await waitFor(async () => (await evaluate(reading)) === false, "chart reading leaving").then(
      () => true,
      () => false,
    );
    return shown && gone;
  };
  /**
   * The states are forced on every control at once, also on those below the window. A long list leaves its blocks out of
   * sight undrawn (list-row.css), and nothing moves in them until they come into sight, so they are drawn while they are
   * inspected: every row is held to the same feedback as one a person has scrolled to.
   */
  const drawBlocks = (drawn: boolean): Promise<unknown> =>
    evaluate(
      `document.querySelectorAll('.drawn-in-sight').forEach(block=>{block.style.contentVisibility='${drawn ? "visible" : ""}'})`,
    );
  const survey = async (state: string): Promise<void> => {
    await drawBlocks(true);
    try {
      await inspect(state);
    } finally {
      await drawBlocks(false);
    }
  };
  const inspect = async (state: string): Promise<void> => {
    const previousProblems = problems.length;
    // Owner journeys intentionally focus the active period and Undo. CSS state sampling must
    // start unfocused; otherwise applying focus again tests an already-active state.
    await evaluate("document.activeElement?.blur();getComputedStyle(document.documentElement).opacity");
    await waitFor(async () => (await evaluate(settled)) === true, `${state}: neutral animation settlement`);
    const rest = await snapshot(true);
    await evaluate(`${ringScript};__rings.rememberEdges()`);
    const document = await call("DOM.getDocument");
    const rootId = (document["root"] as { nodeId: number }).nodeId;
    const selected = await call("DOM.querySelectorAll", { nodeId: rootId, selector: `[${MARK}]` });
    const ids = selected["nodeIds"] as number[];
    const around = await call("DOM.querySelectorAll", { nodeId: rootId, selector: `[${HOST_MARK}]` });
    const hosts = around["nodeIds"] as number[];
    const force = async (pseudoClasses: readonly string[]): Promise<void> => {
      // Focus belongs to the control alone; its box follows through :focus-within or :has().
      const shared = pseudoClasses.filter((name) => !name.startsWith("focus"));
      await Promise.all([
        ...ids.map((nodeId) => call("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: pseudoClasses })),
        ...hosts.map((nodeId) => call("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: shared })),
      ]);
      // Flush style and let the browser begin its transitions before checking their actual completion.
      await evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))");
      await waitFor(async () => (await evaluate(settled)) === true, `${state}: forced state animation settlement`);
    };
    const hover =
      !process.argv.includes("--focus-only") &&
      (await evaluate("matchMedia('(hover:hover) and (pointer:fine)').matches")) === true;
    await force(hover ? ["hover"] : ["focus", "focus-visible"]);
    const inspection = await snapshot();
    await force(["focus", "focus-visible"]);
    const focused = await snapshot();
    const { rings, without } = (await evaluate(
      `__rings.ringsAdded("${MARK}",${JSON.stringify([...new Set(recordedRings.map((entry) => entry.selector))])})`,
    )) as RingReport;
    await force(["active"]);
    const pressed = await snapshot();
    await force([]);
    await waitFor(async () => (await evaluate(settled)) === true, `${state}: release animation settlement`);
    const released = await snapshot();
    const animates = (before: RenderedControl, after: RenderedControl | undefined): boolean => {
      if (after === undefined) return false;
      const answers = (from: Sampled, to: Sampled): boolean =>
        animatedFeedback(JSON.parse(from.signature) as Styles, JSON.parse(to.signature) as Styles, from.animated);
      return (
        answers(before, after) || (before.host !== null && after.host !== null && answers(before.host, after.host))
      );
    };
    for (const control of rest) {
      if (!control.family) problems.push(`${state}: ${control.tag} ${control.label}: no interaction family`);
      if (control.disabled) continue;
      if (released.find((entry) => entry.id === control.id)?.signature !== control.signature)
        problems.push(
          `${state}: ${control.family} ${control.label}: release did not settle back to its original state`,
        );
      const seen = inspection.find((entry) => entry.id === control.id);
      if (control.family === "chart-inspection") {
        if (!(await readsAPoint(control.id, hover)))
          problems.push(`${state}: ${control.family} ${control.label}: no reading answers a pointer or a finger`);
      } else if (!animates(control, seen))
        problems.push(
          `${state}: ${control.family} ${control.label}: missing animated ${hover ? "hover" : "focus"} feedback`,
        );
      if (
        control.family !== "chart-inspection" &&
        !animates(
          control,
          focused.find((entry) => entry.id === control.id),
        )
      )
        problems.push(`${state}: ${control.family} ${control.label}: missing animated keyboard focus feedback`);
      if (
        ["action", "period-option", "choice", "chart-mark"].includes(control.family) &&
        !animates(
          control,
          pressed.find((entry) => entry.id === control.id),
        )
      )
        problems.push(`${state}: ${control.family} ${control.label}: missing press feedback`);
    }
    const named = (number: string): string => {
      const control = rest.find((entry) => entry.id === number);
      return control === undefined ? "no control" : `${control.family} ${control.label}`;
    };
    for (const { theme, control } of without)
      problems.push(`${state}: ${named(control)}: no focus ring in the ${theme} theme`);
    for (const ring of rings) {
      if (rest.find((entry) => entry.id === ring.control)?.disabled === true) continue;
      const recorded = faintRing(ring, recordedRings, MIN_RING_CONTRAST);
      if (recorded === null)
        problems.push(
          `${state}: ${named(ring.control)}: the focus ring on ${ring.element} is too faint in the ${ring.theme} theme (contrast ${ring.contrast.toFixed(2)}, ${ring.note}, ${String(MIN_RING_CONTRAST)} needed)`,
        );
      else if (recorded !== undefined) metRings.add(recorded);
    }
    // Every screen has controls, and a check that finds no ring anywhere has gone blind.
    if (rings.length === 0) problems.push(`${state}: no focus ring found to measure`);
    report.push({ state, controls: rest, rings });
    counters.ringSamples += rings.length;
    if (problems.length > previousProblems) console.log(problems.slice(previousProblems).join("\n"));
    counters.controlSamples += rest.length;
    console.log(`Inspected ${String(rest.length)} controls: ${state}.`);
  };
  return { survey };
}
