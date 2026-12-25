import assert from "node:assert/strict";

type Evaluate = (source: string) => Promise<unknown>;
type LayoutEvidence = { readonly name: string; readonly result: unknown };

/** Checks Portfolio geometry in the production renderer at each viewport state. */
export async function assertPortfolioLayout(
  evaluate: Evaluate,
  screen: { readonly name: string; readonly variant: string; readonly text: number },
): Promise<LayoutEvidence | undefined> {
  if (screen.variant !== "many" || screen.text !== 100) return undefined;
  const gridAligned = await evaluate(`(() => {
    const dashboard = document.querySelector('.portfolio-dashboard');
    const holdings = dashboard.querySelector('.portfolio-holdings').getBoundingClientRect();
    const about = dashboard.querySelector(':scope > .about-data').getBoundingClientRect();
    const section = dashboard.querySelector('.dashboard-analysis').getBoundingClientRect();
    const analysis = dashboard.querySelector('.analysis-grid');
    const analysisCards = [...analysis.children].map(e => e.getBoundingClientRect());
    const gap = parseFloat(getComputedStyle(dashboard).gap);
    const near = (a, b) => Math.abs(a - b) < 1;
    // Holdings and About this data each span the dashboard's width, About this data last, as reference material beneath the
    // trends; there is no rail beside Holdings.
    // Trends: the two charts share a row, and the monthly returns grid, shown from two calendar years of history, spans
    // exactly their width beneath them.
    const [bars, funds, returns] = analysisCards;
    if (analysisCards.length !== 2 && analysisCards.length !== 3) return "wrong-analysis-count";
    const trends = near(bars.top, funds.top) && (returns === undefined || (near(returns.left, bars.left)
      && near(returns.right, funds.right) && near(returns.top - Math.max(bars.bottom, funds.bottom), gap)));
    const full = (box) => near(box.left, section.left) && near(box.right, section.right);
    // The two trend charts share a row only while the dashboard is wide (70rem, its container rule); narrower, they stack.
    const wide = dashboard.clientWidth >= 70 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    return full(holdings) && full(about) && about.top >= section.bottom && (!wide || trends) ? "ok" : "geometry";
  })()`);
  assert.equal(
    gridAligned,
    "ok",
    `${screen.name}: Holdings and About this data span the dashboard grid, About this data last`,
  );
  // The Portfolio value card never leaves a void: its figures end on the card's inner right edge whether it sits beside the
  // Performance card, spans a row in two columns, or is one column, and its value is never broken across two lines.
  const hero = await evaluate(`(() => {
    const card = document.querySelector('.portfolio-dashboard > .value-card');
    // The bands keep the distance from the edge, as padding or as margin, not the card, so the last figure of a row is what has to reach the inner edge.
    const figure = card.querySelector('.value-ledger-month .value-ledger-percent');
    const band = getComputedStyle(figure.closest('.stratum'));
    const inner = card.getBoundingClientRect().right - parseFloat(band.paddingRight) - parseFloat(band.marginRight);
    const figures = figure.getBoundingClientRect();
    const value = card.querySelector('.hero-value');
    const lines = Math.round(value.getBoundingClientRect().height / parseFloat(getComputedStyle(value).lineHeight));
    if (lines !== 1) return "the value wraps onto " + lines + " lines";
    if (Math.abs(figures.right - inner) > 1) return "the ledger leaves " + Math.round(inner - figures.right) + "px empty on the right";
    if (value.scrollWidth > value.clientWidth + 1) return "the value overflows its column";
    return "ok";
  })()`);
  assert.equal(hero, "ok", `${screen.name}: the Portfolio value card fills its width without wrapping the value`);
  if (screen.name !== "sidebar-constrained") return undefined;
  const hierarchy = (await evaluate(`(() => {
    // The section bar pins under the header once the page scrolls, so its place in the flow is read at the top.
    const scrolled = window.scrollY;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const dashboard = document.querySelector('.portfolio-dashboard');
    const hero = dashboard.querySelector('.hero').getBoundingClientRect();
    const chart = dashboard.querySelector('.portfolio-trend').getBoundingClientRect();
    // The section bar sits between the summary and the chart (portfolio-mobile-redesign.md, Section bar).
    const bar = dashboard.querySelector(':scope > .page-nav').getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(dashboard).gap);
    const near = (a, b) => Math.abs(a - b) < 1;
    window.scrollTo({ top: scrolled, behavior: 'instant' });
    return {
      dashboardWidth: dashboard.getBoundingClientRect().width,
      heroWidth: hero.width,
      stacked: near(hero.left, chart.left) && near(hero.right, chart.right)
        && near(bar.top - hero.bottom, gap) && near(chart.top - bar.bottom, gap),
    };
  })()`)) as { dashboardWidth: number; heroWidth: number; stacked: boolean };
  assert.ok(hierarchy.dashboardWidth < 70 * 16, "sidebar-constrained: dashboard is below its wide-layout threshold");
  assert.equal(
    hierarchy.stacked,
    true,
    `sidebar-constrained: summary, section bar and chart retain full-width hierarchy (${JSON.stringify(hierarchy)})`,
  );
  assert.ok(hierarchy.heroWidth >= 40 * 16, "sidebar-constrained: summary has a readable minimum inline size");
  return { name: "sidebar-constrained hierarchy", result: hierarchy };
}
