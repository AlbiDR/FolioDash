// Evidence from the actual built Portfolio, using signed-out synthetic data and a fresh Chrome profile.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { createSteps } from "./interactions/browser-steps.ts";
import { assertPortfolioLayout } from "./portfolio-layout.ts";
import { assertFundContinuity, assertPlaceKept } from "./motion/continuity.ts";
import { assertVeil } from "./motion/veil.ts";
import { assertSidebarCollapse } from "./sidebar-collapse.ts";
import { ANIMATIONS } from "./browsers/page-overflow-probes.ts";
import { SHOW_AMOUNTS, TIME_DRIVEN_MOTION } from "../lib/demo-page.ts";

const output = resolve("dist/portfolio-polish");
mkdirSync(output, { recursive: true });
const results: { name: string; result: unknown }[] = [];

await withLocalBrowser(async (browser) => {
  const { call, evaluate, waitFor, origin } = browser;
  const { visit } = createSteps(browser);
  // Inspect real arrival keyframes, including delayed cards. Exact text must already be present.
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  // Freeze the animation clock before mounting: even a busy CI runner observes the actual first frame.
  await call("Animation.enable");
  await call("Animation.setPlaybackRate", { playbackRate: 0 });
  const shown = await call("Page.addScriptToEvaluateOnNewDocument", { source: SHOW_AMOUNTS });
  await call("Page.navigate", { url: `${origin}/?demo=many&polish=arrival#overview` });
  await call("Page.removeScriptToEvaluateOnNewDocument", { identifier: shown["identifier"] });
  await waitFor(
    async () => (await evaluate("!!document.querySelector('.portfolio-dashboard > .hero')")) === true,
    "Portfolio arrival",
  );
  const inspectArrival = async (selector: string, label: string) => {
    const arrival = (await evaluate(`(() => {
      const cards=[...document.querySelectorAll(${JSON.stringify(selector)})]
        .filter(e=>e.getAnimations().some(a=>a.animationName==='rise'));
      const animations=cards.flatMap(e=>e.getAnimations()).filter(a=>a.animationName==='rise');
      animations.forEach(a=>{a.pause();a.currentTime=0});
      const delays=animations.map(a=>a.effect.getTiming().delay);
      const samples = [0, 0.1, 0.5, 1].map(progress => {
        for (const animation of animations) {
          const {delay, duration} = animation.effect.getTiming();
          animation.currentTime = progress === 0 ? 0 : delay + progress * duration;
        }
        return cards.map(card => {
          const style = getComputedStyle(card);
          const shift = style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m42;
          return {opacity: Number(style.opacity), shift};
        });
      });
      const readable=cards.every(e=>e.textContent.trim().length>0);
      animations.forEach(a=>a.cancel());
      return {delays,samples,readable};
    })()`)) as { delays: number[]; samples: { opacity: number; shift: number }[][]; readable: boolean };
    assert.ok(arrival.delays.length >= 3, `${label}: real section arrivals exist`);
    assert.ok(
      arrival.delays[0] === 0 && (arrival.delays[1] ?? 0) > 0 && (arrival.delays[2] ?? 0) > (arrival.delays[1] ?? 0),
      `${label}: first three sections arrive in order`,
    );
    const [first, middle, landing, settled] = arrival.samples;
    assert.ok(
      first?.every(({ opacity, shift }) => opacity === 0 && shift > 0),
      `${label}: transparent start`,
    );
    assert.ok(
      middle?.every(({ opacity, shift }) => opacity > 0 && opacity < 1 && shift > 0),
      `${label}: rising fade`,
    );
    assert.ok(
      landing?.every(({ opacity, shift }) => opacity === 1 && shift > 0),
      `${label}: readable while it still comes up, and never past its place`,
    );
    assert.ok(
      settled?.every(({ opacity, shift }) => opacity === 1 && shift === 0),
      `${label}: fully settled`,
    );
    assert.ok(arrival.readable, `${label}: section text exists on the first frame`);
    results.push({ name: label, result: arrival });
  };
  await inspectArrival(".portfolio-dashboard > *", "Portfolio cold open");
  assert.match(
    String(await evaluate("document.querySelector('.hero-value')?.textContent")),
    /^[1-9][\d\u02d9]*,\d\d€$/,
    "the opening headline is exact in the first frame",
  );
  const details = (await evaluate(`(() => {
    const animationFor = (element, name) => element?.getAnimations().find(a=>a.animationName===name);
    const read = (selector, name, property = 'scale') => {
      const element = document.querySelector(selector);
      const animation = animationFor(element, name);
      if (!animation) return null;
      animation.pause();
      const { delay, duration } = animation.effect.getTiming();
      animation.currentTime = delay;
      const from = getComputedStyle(element)[property];
      animation.currentTime = delay + duration / 2;
      const middle = getComputedStyle(element)[property];
      animation.currentTime = delay + duration;
      const end = getComputedStyle(element)[property];
      animation.cancel();
      return { from, middle, end };
    };
    const hero = document.querySelector('.portfolio-dashboard > .hero');
    const strata = [...hero.querySelectorAll('.stratum')];
    const endOf = (animation) => animation === undefined ? null : animation.effect.getComputedTiming().endTime;
    // Heights before the arrival's scale: what the cut is written in.
    const head = strata[0].offsetHeight;
    const open = /100% - ([\\d.]+)px/.exec(getComputedStyle(hero).clipPath)?.[1];
    const cards = [...document.querySelectorAll('.holdings-list > li')].map(card => animationFor(card, 'rise'));
    return {
      opening: { open: open === undefined ? null : Number(open), head,
        bands: strata.slice(1).map(band => animationFor(band, 'stratum-slide')?.effect.getTiming().delay ?? null),
        cards: cards.map(card => card?.effect.getTiming().delay ?? null),
        ends: [animationFor(hero, 'strata-open'), ...strata.slice(1).map(band => animationFor(band, 'stratum-slide')), ...cards].map(endOf) },
      line: read('.portfolio-trend .plot-sweep', 'plot-sweep', 'clipPath'),
      bars: read('.bars .bar.motion-bar-rise', 'plot-rise'),
      segments: read('.holdings-share > span', 'bar-grow'),
    };
  })()`)) as {
    opening: {
      open: number | null;
      head: number;
      bands: (number | null)[];
      cards: (number | null)[];
      ends: (number | null)[];
    };
  } & Record<"line" | "bars" | "segments", { from: string; middle: string; end: string } | null>;
  const { open, head, bands, cards, ends } = details.opening;
  assert.ok(
    open !== null && Math.abs(open - head) <= 2,
    `the deep card opens from the lower edge of its head, which is whole from the first frame (${String(open)} of ${String(head)})`,
  );
  assert.ok(
    bands.length === 4 && bands.every((delay, index) => delay !== null && delay > (bands[index - 1] ?? 0)),
    "its strata follow one after another",
  );
  assert.ok(
    ends.every((end) => end !== null && end <= 1110),
    `the first open ends within 1110 ms (${ends.join(", ")})`,
  );
  assert.ok(
    cards.length > 2 && cards.every((delay, index) => delay !== null && delay >= (cards[index - 1] ?? bands[0] ?? 0)),
    "each fund card then lifts out of its sheet in order",
  );
  const sweep = details.line;
  assert.ok(sweep !== null, "line has a reveal");
  assert.ok(sweep.from.startsWith("inset(") && sweep.from.includes("100%"), "line starts fully covered");
  assert.notEqual(sweep.middle, sweep.from, "line is uncovered through an intermediate frame");
  assert.equal(sweep.end, "none", "line settles to canonical geometry");
  for (const [name, from] of [
    ["bars", "1 0"],
    ["segments", "0 1"],
  ] as const) {
    const mark = details[name];
    assert.equal(mark?.from, from, `${name} starts collapsed`);
    assert.notEqual(mark.middle, from, `${name} grows through an intermediate frame`);
    assert.equal(mark.end, "none", `${name} settles to canonical geometry`);
  }
  results.push({ name: "strata, fund cards and growing chart marks", result: details });
  for (const [route, surface] of [
    ["activity", ".activity-dashboard"],
    ["overview", ".portfolio-dashboard"],
  ] as const) {
    await evaluate(`document.querySelector('.nav-link[href="#${route}"]').click()`);
    await waitFor(
      async () =>
        (await evaluate(`!!document.querySelector('${surface}') && !document.getElementById('main-content').inert`)) ===
        true,
      route,
    );
    await inspectArrival(`${surface} > *`, `${route} after navigation`);
  }
  // Return as soon as Activity commits, before passive effects can refresh the route listener.
  await evaluate(`(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.activity-dashboard')) return;
      observer.disconnect();
      window.returnedFromActivity = true;
      history.replaceState(null, '', '#overview');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    observer.observe(document.getElementById('main-content'), { childList: true, subtree: true });
    document.querySelector('.nav-link[href="#activity"]').click();
  })()`);
  await waitFor(
    async () =>
      (await evaluate(
        "window.returnedFromActivity===true && location.hash==='#overview' && !!document.querySelector('.portfolio-dashboard') && !document.getElementById('main-content').inert",
      )) === true,
    "Portfolio after returning immediately from Activity",
  );
  results.push({ name: "immediate return from Activity", result: true });
  await call("Animation.setPlaybackRate", { playbackRate: 1 });

  // A page entered from inside the app has no long opening either, and its figures are exact in every frame.
  await visit("activity", 1440, "many");
  const entered = (await evaluate(`new Promise(resolve => {
    const deadline = performance.now() + 1500;
    let firstText, changed = false, opened = false;
    document.querySelector('.nav-link[href="#overview"]').click();
    function sample() {
      const figure = document.querySelector('.portfolio-dashboard .hero-value .amount');
      if (figure) {
        firstText ??= figure.textContent;
        changed ||= figure.textContent !== firstText;
        opened ||= document.getAnimations().some(a => a.animationName === 'strata-open');
      }
      if (performance.now() > deadline) {
        resolve({ firstText, finalText: figure?.textContent, changed, opened });
        return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  })`)) as { firstText?: string; finalText?: string; changed: boolean; opened: boolean };
  assert.ok(entered.firstText, "the headline renders on entry from Activity");
  assert.equal(entered.changed, false, "the headline shows its exact amount in every frame");
  assert.equal(entered.opened, false, "the deep card opens on a first open only");
  results.push({ name: "headline on Activity to Portfolio", result: entered });

  results.push({ name: "hiding every amount in the task of the press", result: await assertVeil(browser) });

  await visit("overview", 1440, "many");
  await waitFor(
    async () => (await evaluate(`${TIME_DRIVEN_MOTION}.every(a=>a.playState!=='running')`)) === true,
    "settled cards",
  );
  results.push({ name: "sidebar collapse and reopen", result: await assertSidebarCollapse(browser) });
  results.push({ name: "holding row opens its fund as one transition", result: await assertFundContinuity(browser) });
  await visit("overview", 1440, "many");
  results.push({ name: "going back keeps the place", result: await assertPlaceKept(browser) });
  await visit("overview", 1440, "many");
  await waitFor(
    async () => (await evaluate(`${TIME_DRIVEN_MOTION}.every(a=>a.playState!=='running')`)) === true,
    "settled cards after returning",
  );
  await evaluate(`(() => {
    const rows=[...document.querySelectorAll('.holdings-list > li')].filter(li=>!li.textContent.includes('Closed \\u00b7'));
    // Only rows in sight glide, so the list is on screen, as it is for the person who searches it.
    rows[1].scrollIntoView({block:'center',behavior:'instant'});
    window.polishRow=rows[1];window.polishText=window.polishRow.textContent;
    window.polishHeadline=document.querySelector('.hero-value').textContent;
    window.polishPaths=[...document.querySelectorAll('.portfolio-trend path.line')].map(p=>p.getAttribute('d'));
    const input=document.getElementById('holdings-search');
    input.value=window.polishRow.querySelector('.holding-name').textContent.trim();input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await waitFor(
    async () => (await evaluate("window.polishRow.getAnimations().some(a=>a.playState==='running')")) === true,
    "surviving search row glides",
  );
  assert.equal(
    await evaluate("window.polishRow.isConnected && window.polishRow.textContent===window.polishText"),
    true,
    "filter retains the keyed row and its exact figures",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.hero-value').textContent===window.polishHeadline && JSON.stringify(window.polishPaths)===JSON.stringify([...document.querySelectorAll('.portfolio-trend path.line')].map(p=>p.getAttribute('d')))",
    ),
    true,
    "filter never changes headline or canonical chart paths",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "window.polishRow.getAnimations().length===0 && getComputedStyle(window.polishRow).transform==='none'",
      )) === true,
    "filter row settles",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate("document.querySelector('.fund-search-controls button').click()");
  await waitFor(
    async () => (await evaluate("document.getElementById('holdings-search').value===''")) === true,
    "clear search",
  );
  assert.equal(
    await evaluate("[...document.querySelectorAll('.holdings-list > li')].every(r=>r.getAnimations().length===0)"),
    true,
    "reduced motion clears search immediately",
  );
  results.push({
    name: "search continuity",
    result: "Key identity, movement, settled geometry, unchanged financial content and reduced motion PASS",
  });

  const screens = [
    { name: "desktop-dark", width: 1440, scheme: "dark", variant: "many", text: 100 },
    { name: "desktop-light", width: 1440, scheme: "light", variant: "many", text: 100 },
    { name: "desktop-wide", width: 1920, scheme: "dark", variant: "many", text: 100 },
    { name: "tablet-dark", width: 768, scheme: "dark", variant: "typical", text: 100 },
    { name: "tablet-narrow", width: 600, scheme: "dark", variant: "many", text: 100 },
    { name: "tablet-wide", width: 1000, scheme: "light", variant: "many", text: 100 },
    { name: "sidebar-constrained", width: 1181, scheme: "dark", variant: "many", text: 100 },
    { name: "desktop-edge", width: 1400, scheme: "dark", variant: "many", text: 100 },
    { name: "phone-dark", width: 390, scheme: "dark", variant: "many", text: 100 },
    { name: "phone-light", width: 390, scheme: "light", variant: "typical", text: 100 },
    { name: "narrow", width: 320, scheme: "light", variant: "many", text: 100 },
    { name: "narrow-text-200", width: 320, scheme: "light", variant: "many", text: 200 },
    { name: "single", width: 390, scheme: "dark", variant: "single", text: 100 },
    { name: "empty", width: 390, scheme: "light", variant: "empty", text: 100 },
  ];
  for (const screen of screens) {
    await visit("overview", screen.width, screen.variant);
    await call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: screen.scheme },
        { name: "prefers-reduced-motion", value: "reduce" },
      ],
    });
    await evaluate(
      `document.documentElement.style.fontSize='${String(screen.text)}%'; new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))`,
    );
    const layout = (await evaluate(`(() => ({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      heading:document.querySelector('h1').textContent,mains:document.querySelectorAll('main').length,
      hero:document.querySelector('.hero-value')?.textContent ?? null,
      background:getComputedStyle(document.documentElement).getPropertyValue('--color-hero').trim(),
      running:document.getAnimations().filter(a=>a.playState==='running').length}))()`)) as {
      width: number;
      scrollWidth: number;
      mains: number;
      running: number;
    };
    assert.ok(layout.scrollWidth <= layout.width, `${screen.name}: no page overflow`);
    assert.equal(layout.mains, 1);
    const running = layout.running === 0 ? [] : ((await evaluate(ANIMATIONS)) as string[]);
    assert.equal(layout.running, 0, `${screen.name}: running under reduced motion: ${running.join(" | ")}`);
    const layoutEvidence = await assertPortfolioLayout(evaluate, screen);
    if (layoutEvidence !== undefined) results.push(layoutEvidence);
    // Right-aligned to the card margin (portfolio-mobile-redesign.md, Rules shared by every card): every label ends on the
    // drawing's own edge, the widest starts 12 to 13px after the plot, clear of the guides, and none comes closer.
    const axis = (await evaluate(`(() => {
      const svg=document.querySelector('.portfolio-trend .chart-svg');if(!svg)return null;
      // The hatch reaches 4 units past the plot (GUIDE_OVERHANG, line-chart-layout.ts).
      const hatch=svg.querySelector('.chart-backdrop .chart-hatch').getBBox();
      const plotEnd=hatch.x+hatch.width-4;
      return {edge:svg.viewBox.baseVal.width,labels:[...svg.querySelectorAll('.chart-value-axis > g > text')].map(label=>{
        // Where the letters stand, not the box around them, which Linux reports up to a pixel wider.
        const start=label.getStartPositionOfChar(0).x,end=label.getEndPositionOfChar(label.getNumberOfChars()-1).x;
        return {text:label.textContent,gap:start-plotEnd,end};
      })};
    })()`)) as { edge: number; labels: { text: string; gap: number; end: number }[] } | null;
    if (axis !== null) {
      const ends = axis.labels.map((label) => label.end);
      const outerGap = axis.edge - Math.max(...ends);
      const widest = Math.min(...axis.labels.map((label) => label.gap));
      assert.ok(
        axis.labels.length > 0 &&
          Math.abs(outerGap) <= 0.5 &&
          Math.max(...ends) - Math.min(...ends) <= 0.5 &&
          widest >= 11.5 &&
          widest <= 13.5,
        `${screen.name}: value-axis labels fit with a compact gutter and clear the plot edge, measured ${JSON.stringify(axis)}`,
      );
    }

    // Privacy must mask exact amounts immediately while keeping the existing chart shape policy.
    assert.equal(
      await evaluate(`new Promise(done => {
      document.querySelector('.privacy-toggle').click(); requestAnimationFrame(() => {
      const hidden=document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true';
      const hero=document.querySelector('.hero-value');
      const safe=!hero || !/[0-9]/.test(hero.textContent);
      document.querySelector('.privacy-toggle').click(); requestAnimationFrame(() => done(hidden&&safe));
      });
    })`),
      true,
      `${screen.name}: immediate privacy`,
    );
    const capture = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    writeFileSync(resolve(output, `${screen.name}.png`), Buffer.from(String(capture["data"]), "base64"));
    // The settled dashboard itself is available in full; screenshots never hide the sample boundary.
    if (screen.name === "desktop-dark" || screen.name === "phone-dark") {
      const metrics = await call("Page.getLayoutMetrics");
      const size = metrics["cssContentSize"] as { width: number; height: number };
      const full = await call("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: screen.width, height: size.height, scale: 1 },
      });
      writeFileSync(resolve(output, `${screen.name}-full.png`), Buffer.from(String(full["data"]), "base64"));
    }
    results.push({ name: screen.name, result: layout });
  }
});

writeFileSync(
  resolve(output, "report.json"),
  `${JSON.stringify({ results, limits: "Actual production renderer, local synthetic Chrome; no Google or physical-device proof" }, null, 2)}\n`,
);
console.log(`Portfolio polish PASS: page arrivals, search motion and layout checks. Evidence: ${output}`);
