import assert from "node:assert/strict";
import type { LocalBrowser } from "../lib/local-browser.ts";

/**
 * The sidebar collapse is one layout morph (src/interfaces/web/shared/motion/layout-morph.ts), both ways: the toggle
 * starts a view transition in which the sidebar, the toolbar and the cards on screen are each captured on their own,
 * and each shows one picture, from the first frame and again later on, except that a part which changes size dissolves
 * from its old picture into its new one while its clip grows or shrinks, so its content never jumps to its new layout
 * in one frame. No other part is drawn twice, as an old and a new copy over each other. Each part's box travels by transform alone, on the page time and the morph curve, and its
 * clip grows or shrinks by clip-path: no box is resized with width or height keyframes, and no picture is moved, scaled
 * or stretched. It settles with no part left named, the collapsed sidebar releases its track and reopening restores the
 * exact one. A later stylesheet once replaced the sidebar's motion with colour-only transitions, so the collapse snapped
 * (docs/design/polished-by-default.md, phase 0): every box is required to move. Needs Chromium, a wide viewport and
 * motion allowed.
 */
export async function assertSidebarCollapse(
  browser: Pick<LocalBrowser, "evaluate" | "waitFor">,
): Promise<{ readonly openTrack: number; readonly groups: number }> {
  const { evaluate, waitFor } = browser;
  // Reads the morph on the first frame its animations exist and again about 200ms later, then toggles.
  const toggle = `(() => {
    const root = document.documentElement;
    const seen = (window.sidebarMorph = { first: null, later: null });
    const read = () => {
      const all = document.getAnimations().filter((a) => (a.effect?.pseudoElement ?? '').startsWith('::view-transition'));
      const names = [...document.querySelectorAll("[style*='view-transition-name']")].map((e) => e.style.viewTransitionName);
      return {
        glide: root.hasAttribute('data-layout-glide'),
        sidebar: document.querySelector('.main-nav')?.style.viewTransitionName ?? '',
        toolbar: document.querySelector('.topbar')?.style.viewTransitionName ?? '',
        names,
        // The pictures of each named part that can be seen now.
        shown: names.map((n) => ['old', 'new'].filter((k) => parseFloat(getComputedStyle(root, '::view-transition-' + k + '(' + n + ')').opacity) > 0).length),
        animations: all.map((a) => {
          const frames = a.effect.getKeyframes();
          const props = [...new Set(frames.flatMap((k) => Object.keys(k)))].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p));
          return { pseudo: a.effect.pseudoElement, props, duration: a.effect.getTiming().duration, easing: frames[0]?.easing ?? '' };
        }),
      };
    };
    const start = performance.now();
    const look = () => {
      if (seen.first === null) {
        const now = read();
        if (now.animations.length > 0) seen.first = now;
      } else if (performance.now() - start > 200) {
        seen.later = read();
        return;
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    document.querySelector('.sidebar-toggle').click();
  })()`;
  const morph = `(() => {
    const seen = window.sidebarMorph;
    if (!seen || seen.first === null || seen.later === null) return 'waiting';
    const root = getComputedStyle(document.documentElement);
    const time = parseFloat(root.getPropertyValue('--time-page')) * (root.getPropertyValue('--time-page').trim().endsWith('ms') ? 1 : 1000);
    const ease = root.getPropertyValue('--ease-morph').trim();
    // A curve is compared by its numbers: a minified stylesheet writes .37 where the browser writes 0.37.
    const curve = (value) => (value.match(/-?[\\d.]+/g) ?? []).map(Number).join();
    const { first, later } = seen;
    const of = (kind) => first.animations.filter((a) => a.pseudo.startsWith('::view-transition-' + kind + '('));
    const groups = of('group');
    const moves = (name) => groups.some((g) => g.pseudo === '::view-transition-group(' + name + ')' && g.props.includes('transform'));
    const problems = [];
    if (!first.glide) problems.push('not drawn as a layout morph');
    if (first.sidebar === '' || !moves(first.sidebar)) problems.push('the sidebar box does not move');
    if (first.toolbar === '' || !moves(first.toolbar)) problems.push('the toolbar box does not move');
    if (first.names.length < 5) problems.push('only ' + first.names.length + ' parts are captured');
    for (const g of groups) {
      if (g.props.some((p) => p === 'width' || p === 'height')) problems.push(g.pseudo + ' is resized by width or height keyframes');
      if (g.props.includes('transform') && Math.abs(g.duration - time) > 1) problems.push(g.pseudo + ' lasts ' + g.duration + 'ms');
      if (g.props.includes('transform') && curve(g.easing) !== curve(ease)) problems.push(g.pseudo + ' eases on ' + g.easing + ', not ' + ease);
    }
    if (!of('image-pair').some((p) => p.props.includes('clipPath'))) problems.push('no box clips its picture to its changing size');
    for (const p of [...of('old'), ...of('new')])
      if (p.props.some((q) => ['transform', 'translate', 'scale', 'width', 'height'].includes(q))) problems.push(p.pseudo + ' is moved, scaled or stretched');
    for (const [moment, state] of [['at once', first], ['after 200ms', later]])
      // A part that changes size dissolves from its old picture into its new one, so it may show both, but only while
      // the old one fades out; any other part shows one picture only.
      state.names.forEach((n, i) => {
        const fades = state.animations.some((a) => a.pseudo === '::view-transition-old(' + n + ')' && a.props.includes('opacity'));
        if (state.shown[i] > 1 && !fades) problems.push(n + ' shows two pictures ' + moment);
      });
    return problems.length === 0 ? 'ok:' + first.names.length : problems.join('; ');
  })()`;
  const track = "parseFloat(getComputedStyle(document.querySelector('.shell')).gridTemplateColumns)";
  const settled = `document.getAnimations().every((a) => !(a.effect?.pseudoElement ?? '').startsWith('::view-transition'))
    && !document.documentElement.hasAttribute('data-layout-glide')
    && document.querySelectorAll("[style*='view-transition-name'], [data-glide-surface]").length === 0`;

  const openTrack = (await evaluate(track)) as number;
  assert.ok(openTrack > 0, "the sidebar starts open on a wide viewport");
  let groups = 0;
  for (const direction of ["collapse", "reopening"] as const) {
    await evaluate(toggle);
    await waitFor(async () => (await evaluate(morph)) !== "waiting", `sidebar ${direction} starts its layout morph`);
    const verdict = (await evaluate(morph)) as string;
    assert.ok(
      verdict.startsWith("ok:"),
      `sidebar ${direction} moves every box by transform and clip-path and shows one picture of each part: ${verdict}`,
    );
    groups = Math.max(groups, Number(verdict.slice(3)));
    await waitFor(async () => (await evaluate(settled)) === true, `sidebar ${direction} settles with no part named`);
    if (direction === "collapse")
      assert.equal(
        await evaluate(`document.querySelector('.shell').dataset.nav==='collapsed' && ${track}===0`),
        true,
        "collapsed sidebar releases its track",
      );
  }
  assert.equal(await evaluate(track), openTrack, "reopened sidebar restores its exact track");
  return { openTrack, groups };
}
