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
  if (screen.name === "changes-expanded") {
    const trends = (await evaluate(`(() => {
      const card = document.querySelector('.period-results');
      // A change without a figure, such as year on year before a year of history, has no trail to measure.
      const stats = [...card.querySelectorAll('.stat')].filter(stat => stat.querySelector('.change-trail') !== null);
      const missing = [...card.querySelectorAll('.stat')].filter(stat => stat.querySelector('.change-trail') === null && !stat.classList.contains('same') && !stat.querySelector('.stat-value .empty'));
      const width = card.getBoundingClientRect().width;
      return {
        width,
        missing: missing.length,
        trends: stats.map(stat => {
          const chart = stat.querySelector('.change-trail').getBoundingClientRect();
          const pill = stat.querySelector('.pill');
          // The figure's own glyphs, not its box: the box keeps a fixed width, so only the text shows where it starts.
          const glyphs = document.createRange();
          glyphs.selectNodeContents(stat.querySelector('.stat-value'));
          const value = glyphs.getBoundingClientRect();
          const label = stat.querySelector('.card-label')?.getBoundingClientRect();
          const pillBox = pill?.getBoundingClientRect();
          return {
            chartWidth: chart.width,
            chartLeft: chart.left,
            chartRight: chart.right,
            rowLeft: stat.getBoundingClientRect().left,
            rowRight: stat.getBoundingClientRect().right,
            pillPresent: pill !== null,
            valueLeft: value.left,
            valueRight: value.right,
            valueWidth: value.width,
            labelLeft: label?.left ?? null,
            pillLeft: pillBox?.left ?? null,
            pillBeforeChart: pillBox === undefined || pillBox.right < chart.left,
          };
        }),
      };
    })()`)) as {
      width: number;
      missing: number;
      trends: {
        chartWidth: number;
        chartLeft: number;
        chartRight: number;
        rowLeft: number;
        rowRight: number;
        pillPresent: boolean;
        valueLeft: number;
        valueRight: number;
        valueWidth: number;
        labelLeft: number | null;
        pillLeft: number | null;
        pillBeforeChart: boolean;
      }[];
    };
    assert.ok(
      trends.width >= 28 * 16 && trends.width < 38 * 16,
      "changes-expanded: card is in the expanded-trend range",
    );
    assert.ok(
      trends.missing === 0 &&
        trends.trends.length >= 2 &&
        trends.trends.every((trend) => trend.chartWidth >= 10 * 16 && trend.pillBeforeChart),
      `changes-expanded: trend panels expand without displacing their percentages (${JSON.stringify(trends)})`,
    );
    const aligned = trends.trends.filter((trend) => trend.pillPresent);
    assert.ok(
      trends.trends.every(
        (trend) =>
          Math.abs(trend.chartLeft - (trends.trends[0]?.chartLeft ?? 0)) < 1 &&
          Math.abs(trend.chartRight - (trends.trends[0]?.chartRight ?? 0)) < 1 &&
          Math.abs(trend.rowLeft - (trends.trends[0]?.rowLeft ?? 0)) < 1 &&
          Math.abs(trend.rowRight - (trends.trends[0]?.rowRight ?? 0)) < 1,
      ),
      "changes-expanded: chart edges and row separator edges align",
    );
    assert.ok(
      // Each amount's text starts on its own label's left edge and on one edge shared by every row (the owner's
      // 2026-12-06 decision, docs/design/ui-system.md), ends before its percentage, and the percentages start on one grid
      // line whatever the amounts' digits. This screen shows the amounts of the many-funds sample, whose figures differ
      // in width; with equal widths any alignment would pass, so the screen must keep at least two widths.
      new Set(aligned.map((trend) => Math.round(trend.valueWidth))).size >= 2 &&
        aligned.every(
          (trend) =>
            trend.labelLeft !== null &&
            trend.pillLeft !== null &&
            Math.abs(trend.valueLeft - trend.labelLeft) < 1 &&
            Math.abs(trend.valueLeft - (aligned[0]?.valueLeft ?? trend.valueLeft)) < 1 &&
            trend.valueRight <= trend.pillLeft,
        ) &&
        aligned.every((trend) => Math.abs((trend.pillLeft ?? 0) - (aligned[0]?.pillLeft ?? trend.pillLeft ?? 0)) < 1),
      `changes-expanded: numeric columns stay aligned when figures have different widths (${JSON.stringify(trends)})`,
    );
    return { name: "changes-expanded trends", result: trends };
  }
  if (screen.name !== "sidebar-constrained") return undefined;
  const hierarchy = (await evaluate(`(() => {
    // The section bar pins under the header once the page scrolls, so its place in the flow is read at the top.
    const scrolled = window.scrollY;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const dashboard = document.querySelector('.portfolio-dashboard');
    const hero = dashboard.querySelector('.hero').getBoundingClientRect();
    const chart = dashboard.querySelector('.portfolio-trend').getBoundingClientRect();
    const changes = dashboard.querySelector('.period-results').getBoundingClientRect();
    // The section bar sits between the summary and the chart (portfolio-mobile-redesign.md, Section bar).
    const bar = dashboard.querySelector(':scope > .page-nav').getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(dashboard).gap);
    const near = (a, b) => Math.abs(a - b) < 1;
    window.scrollTo({ top: scrolled, behavior: 'instant' });
    return {
      dashboardWidth: dashboard.getBoundingClientRect().width,
      heroWidth: hero.width,
      stacked: near(hero.left, chart.left) && near(hero.right, chart.right)
        && near(bar.top - hero.bottom, gap) && near(chart.top - bar.bottom, gap) && near(changes.top - chart.bottom, gap),
    };
  })()`)) as { dashboardWidth: number; heroWidth: number; stacked: boolean };
  assert.ok(hierarchy.dashboardWidth < 70 * 16, "sidebar-constrained: dashboard is below its wide-layout threshold");
  assert.equal(
    hierarchy.stacked,
    true,
    `sidebar-constrained: summary, section bar, chart and changes retain full-width hierarchy (${JSON.stringify(hierarchy)})`,
  );
  assert.ok(hierarchy.heroWidth >= 40 * 16, "sidebar-constrained: summary has a readable minimum inline size");
  return { name: "sidebar-constrained hierarchy", result: hierarchy };
}
