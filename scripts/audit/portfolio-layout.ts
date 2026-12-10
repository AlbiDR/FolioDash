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
    const rail = dashboard.querySelector('.portfolio-rail').getBoundingClientRect();
    const cards = [...dashboard.querySelector('.portfolio-rail').children].map(e => e.getBoundingClientRect());
    const analysis = dashboard.querySelector('.analysis-grid');
    const analysisCards = [...analysis.children].map(e => e.getBoundingClientRect());
    const gap = parseFloat(getComputedStyle(dashboard).gap);
    const near = (a, b) => Math.abs(a - b) < 1;
    // The rail holds Allocation, What moved and About this data. Wide, it is a column beside Holdings; on intermediate
    // widths Allocation takes the left half and the two shorter cards stack on the right; on a phone all three stack.
    if (cards.length !== 3) return "wrong-card-count";
    const [allocation, movers, about] = cards;
    const consecutive = near(movers.top - allocation.bottom, gap) && near(about.top - movers.bottom, gap);
    const sameColumn = (a, b) => near(a.left, b.left) && near(a.right, b.right);
    // Trends: the two charts share a row, and the monthly returns grid, shown from two calendar years of history, spans
    // exactly their width beneath them.
    const [bars, funds, returns] = analysisCards;
    if (analysisCards.length !== 2 && analysisCards.length !== 3) return "wrong-analysis-count";
    const trends = near(bars.top, funds.top) && (returns === undefined || (near(returns.left, bars.left)
      && near(returns.right, funds.right) && near(returns.top - Math.max(bars.bottom, funds.bottom), gap)));
    const horizontalRail = near(allocation.top, movers.top);
    const besideHoldings = near(rail.left - holdings.right, gap);
    if (horizontalRail) return near(holdings.left, rail.left) && near(holdings.right, rail.right)
      && near(allocation.left, rail.left) && near(movers.right, rail.right) && sameColumn(movers, about)
      && near(movers.left - allocation.right, gap) && near(about.top - movers.bottom, gap)
      && trends ? "ok" : "horizontal-geometry";
    if (!besideHoldings) return near(holdings.left, rail.left) && near(holdings.right, rail.right)
      && sameColumn(allocation, movers) && sameColumn(movers, about) && consecutive ? "ok" : "stacked-geometry";
    return near(holdings.top, rail.top) && near(rail.bottom, about.bottom)
      && sameColumn(allocation, movers) && sameColumn(movers, about) && consecutive
      && trends ? "ok" : "wide-geometry";
  })()`);
  assert.equal(gridAligned, "ok", `${screen.name}: holdings and supporting cards align to the dashboard grid`);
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
