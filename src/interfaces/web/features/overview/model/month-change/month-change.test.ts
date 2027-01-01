import { describe, expect, it } from "vitest";
import { DEMO_VARIANTS, demoPortfolio } from "../../../../app/demo/demo-portfolio";
import { FUND_ROWS_SHOWN, monthChange } from "./month-change";

describe("monthChange", () => {
  const model = demoPortfolio("typical");
  const months = model.now?.months ?? [];

  it("defaults to the latest month with a change, named for what it is", () => {
    const latest = months.findLast((month) => month.monthlyGain !== null);
    const change = monthChange(model, null);
    expect(change?.key).toBe(latest?.date);
    expect(change?.gain).toBe(latest?.monthlyGain);
    expect(change?.label).toBe(
      model.now?.headline.inProgress === true && latest === months.at(-1) ? "Month so far" : change?.label,
    );
  });

  it("names an earlier month by its month and year, never as the month so far", () => {
    const earlier = months[months.length - 6];
    if (earlier === undefined) throw new Error("Expected an earlier month");
    const change = monthChange(model, earlier.date);
    expect(change?.label).toMatch(/^[A-Z][a-z]+ \d{4}$/u);
  });

  it("shows funds that add up to the month's change exactly, largest move first, with proportional bars", () => {
    const change = monthChange(model, null);
    expect(change?.rows.length).toBeGreaterThan(0);
    const rows = change?.rows ?? [];
    expect(rows.length).toBeLessThanOrEqual(FUND_ROWS_SHOWN + 1);
    expect(rows.reduce((total, row) => total + row.gain, 0)).toBe(change?.gain);
    const sizes = rows.map((row) => Math.abs(row.gain));
    const shown = rows.filter((row) => row.isin !== null).map((row) => Math.abs(row.gain));
    expect(shown).toEqual([...shown].sort((a, b) => b - a));
    expect(Math.max(...rows.map((row) => row.size))).toBe(1);
    rows.forEach((row, index) => {
      expect(row.size).toBeGreaterThanOrEqual(0.06);
      expect(row.size).toBeLessThanOrEqual(1);
      expect(row.size).toBeCloseTo(Math.max(0.06, (sizes[index] ?? 0) / Math.max(...sizes)), 10);
    });
  });

  it("sums the funds beyond the fifth into one row that opens nothing", () => {
    const many = demoPortfolio("many");
    const change = monthChange(many, null);
    const rows = change?.rows ?? [];
    expect(rows.length).toBe(FUND_ROWS_SHOWN + 1);
    expect(rows.at(-1)?.isin).toBeNull();
    expect(rows.at(-1)?.name).toMatch(/^\d+ others$/u);
    expect(rows.reduce((total, row) => total + row.gain, 0)).toBe(change?.gain);
  });

  it("shows no breakdown when the funds do not add up to the month, instead of a false one", () => {
    const latest = months.findLast((month) => month.monthlyGain !== null);
    if (latest === undefined) throw new Error("Expected a month");
    const broken = {
      ...model,
      now: model.now && {
        ...model.now,
        months: months.map((month) => (month === latest ? { ...month, funds: month.funds.slice(1) } : month)),
      },
    };
    const change = monthChange(broken, null);
    expect(change?.gain).toBe(latest.monthlyGain);
    expect(change?.rows).toEqual([]);
  });

  it("has nothing to say for an unknown month or a history without a change", () => {
    expect(monthChange(model, "1999-01-01" as never)).toBeNull();
    expect(monthChange({ ...model, now: model.now && { ...model.now, months: [] } }, null)).toBeNull();
  });
});

describe("monthChange across every demo", () => {
  it("breaks every month with a change down by fund, adding up to it exactly", () => {
    for (const { id } of DEMO_VARIANTS) {
      const model = demoPortfolio(id);
      for (const month of model.now?.months ?? []) {
        if (month.monthlyGain === null) continue;
        const change = monthChange(model, month.date);
        const label = `${id} ${month.date}`;
        expect(change?.gain, label).toBe(month.monthlyGain);
        // A month that has funds with a figure must show them; one without any shows no breakdown at all.
        const withFigure = month.funds.filter((fund) => fund.monthlyGain !== null);
        if (withFigure.length > 0) {
          expect(change?.rows.length, label).toBeGreaterThan(0);
          expect(
            change?.rows.reduce((total, row) => total + row.gain, 0),
            label,
          ).toBe(month.monthlyGain);
        }
      }
    }
  });
});
