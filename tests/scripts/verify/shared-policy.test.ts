import { describe, expect, it } from "vitest";
import { isChecked, sharedProblems } from "../../../scripts/verify/code/shared-policy";

const WEB = "src/interfaces/web/";
const check = (path: string, text: string): string[] => sharedProblems([{ path: `${WEB}${path}`, text }]);
const rules = (problems: readonly string[]): string[] => problems.map((problem) => problem.split(" ")[0] ?? "");

describe("shared component contract", () => {
  it("refuses each form control written by hand, naming the component to use", () => {
    const problems = check(
      "features/x/view.tsx",
      [
        'const a = <input type="date" />;',
        'const b = <input type="checkbox" />;',
        'const c = <input type="radio" />;',
        'const d = <input type="file" />;',
        "const e = <select />;",
        "const f = <textarea></textarea>;",
      ].join("\n"),
    );
    expect(rules(problems)).toEqual([
      "date-input",
      "field-control",
      "checkbox-input",
      "field-control",
      "radio-input",
      "field-control",
      "file-input",
      "field-control",
      "field-control",
      "field-control",
    ]);
    expect(problems[0]).toBe(`date-input ${WEB}features/x/view.tsx:1: Use DateField (presentation/date-field.tsx).`);
  });

  it("accepts a control drawn through Field, and a type written as an expression", () => {
    expect(
      check(
        "features/x/view.tsx",
        '<Field>{(control) => <input {...control} type={"text"} />}</Field>;\n<Field>{(control) => <textarea {...control} />}</Field>;',
      ),
    ).toEqual([]);
  });

  it("lets each component write what it owns, and nothing else", () => {
    expect(check("shared/controls/choices/check-field.tsx", 'const box = <input type="checkbox" />;')).toEqual([]);
    expect(rules(check("shared/controls/choices/check-field.tsx", 'const box = <input type="date" />;'))).toEqual([
      "date-input",
    ]);
  });

  it("refuses the browser's confirm, but not a function of the file's own named confirm", () => {
    expect(rules(check("features/x/a.ts", "if (window.confirm('Sure?')) go();\nif (confirm('Sure?')) go();"))).toEqual([
      "browser-confirm",
      "browser-confirm",
    ]);
    expect(check("features/x/b.ts", "function confirm(): void {}\nconfirm();")).toEqual([]);
  });

  it("refuses a hand-written leave warning and today's date by hand, but not a date that is given", () => {
    expect(
      rules(check("features/x/a.ts", 'addEventListener("beforeunload", stop);\nconst today = new Date();')),
    ).toEqual(["before-unload", "today-by-hand"]);
    expect(check("features/x/b.ts", "const moment = new Date(Date.now());\nconst stamp = Date.now();")).toEqual([]);
  });

  it("refuses a count written with its own plural, but not words that only agree with a number", () => {
    expect(
      rules(
        check(
          "features/x/a.ts",
          'const a = n === 1 ? "1 minute ago" : `${String(n)} minutes ago`;\nconst b = count !== 1 ? `${count} funds` : "1 fund";',
        ),
      ),
    ).toEqual(["plural-by-hand", "plural-by-hand"]);
    expect(
      check(
        "features/x/b.ts",
        'const a = n === 1 ? "That month cannot" : "Those months cannot";\nconst b = d === 1 ? x > y : x < y;',
      ),
    ).toEqual([]);
  });

  it("refuses gain or loss chosen by comparing with zero, but not a colour chosen by position", () => {
    expect(
      rules(
        check(
          "features/x/a.ts",
          'const t = p === null || p === 0 ? "none" : p > 0 ? "gain" : "loss";\nconst u = v < 0 ? "loss" : "gain";',
        ),
      ),
    ).toEqual(["tone-by-hand", "tone-by-hand"]);
    expect(check("features/x/b.ts", 'const t = index < 4 ? "loss" : "gain";')).toEqual([]);
  });

  it("refuses focus moved after a frame or a timer, but not focus moved at once", () => {
    expect(
      rules(
        check(
          "features/x/a.ts",
          "requestAnimationFrame(() => el.focus());\nwindow.setTimeout(function () { ref.current?.focus(); }, 0);",
        ),
      ),
    ).toEqual(["focus-after-frame", "focus-after-frame"]);
    expect(check("features/x/b.ts", "el.focus();\nrequestAnimationFrame(() => draw());")).toEqual([]);
  });

  it("refuses the reduced-motion query written outside its one reader", () => {
    expect(rules(check("features/x/a.ts", 'const q = window.matchMedia("(prefers-reduced-motion: reduce)");'))).toEqual(
      ["reduced-motion-by-hand"],
    );
    expect(check("shared/motion/reduced-motion.ts", 'const q = "(prefers-reduced-motion: reduce)";')).toEqual([]);
  });

  it("refuses a live region written on an element, but not a component's own role prop", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          '<p role="status">a</p>;\n<div aria-live="polite">b</div>;\n<p role={"alert"}>c</p>;\n<span role="img" aria-label="x" />;',
        ),
      ),
    ).toEqual(["live-region-by-hand", "live-region-by-hand", "live-region-by-hand"]);
    expect(check("features/x/b.tsx", '<Notice tone="error" role="alert">a</Notice>;')).toEqual([]);
  });

  it("refuses a button row that ends on its own chevron, but not a step button", () => {
    expect(
      rules(
        check(
          "features/x/rows.tsx",
          '<Button><span>Add earlier history</span>\n<Icon name="chevron" size={18} />\n</Button>;',
        ),
      ),
    ).toEqual(["open-row-by-hand"]);
    expect(check("features/x/step.tsx", '<Button>Next<Icon name="chevron" size={16} /></Button>;')).toEqual([]);
  });

  it("refuses a button written by hand outside the shared button, and accepts the shared ones", () => {
    const [problem] = check("features/x/view.tsx", '<button type="button">Go</button>;');
    expect(problem).toMatch(/^button-by-hand .*Use Button/u);
    expect(rules(check("shared/controls/open-row.tsx", "<button>Go</button>;"))).toEqual(["button-by-hand"]);
    expect(check("features/x/view.tsx", '<Button level="primary">Go</Button>;\n<IconButton label="Close" />;')).toEqual(
      [],
    );
    expect(check("shared/controls/actions/button.tsx", "<button {...attributes} />;")).toEqual([]);
  });

  it("refuses a shared button whose level is written as a class, or that holds only an icon", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          '<Button class="primary">Save</Button>;\n<PendingButton class="quiet-action wide" />;\n<Button aria-label="Close">\n<Icon name="close" />\n</Button>;',
        ),
      ),
    ).toEqual(["button-by-hand", "button-by-hand", "button-by-hand"]);
    expect(
      check(
        "features/x/view.tsx",
        '<Button class="primary-day"><Icon name="back" />Previous</Button>;\n<IconButton label="Close"><Icon name="close" /></IconButton>;\n<Button />;',
      ),
    ).toEqual([]);
  });

  it("holds the shared button to the rules of the element it draws", () => {
    expect(
      rules(check("features/x/list.tsx", '<Button><span>January</span><Icon name="chevron" size={16} /></Button>;')),
    ).toEqual(["open-row-by-hand"]);
    expect(rules(check("features/x/view.tsx", "<Button disabled={hidden || busy}>Use</Button>;"))).toEqual([
      "reveal-gate-by-hand",
    ]);
    expect(rules(check("features/x/view.tsx", '<Button aria-live="polite">Saved</Button>;'))).toEqual([
      "live-region-by-hand",
    ]);
  });

  it("refuses a disclosure written by hand outside the disclosure files", () => {
    expect(rules(check("features/x/list.tsx", "<details><summary>More</summary>x</details>;"))).toEqual([
      "details-by-hand",
    ]);
    expect(check("shared/controls/disclosure.tsx", "<details><summary>More</summary>x</details>;")).toEqual([]);
  });

  it("refuses a chosen file read by hand, but not a response read as text", () => {
    expect(
      rules(
        check(
          "features/x/a.ts",
          "const a = await file.text();\nconst b = await backupFile.arrayBuffer();\nconst c = new FileReader();",
        ),
      ),
    ).toEqual(["file-read-by-hand", "file-read-by-hand", "file-read-by-hand"]);
    expect(check("features/x/b.ts", "const a = await page.text();\nconst b = await response.arrayBuffer();")).toEqual(
      [],
    );
    expect(check("shared/controls/file-picker.tsx", "const a = await file.text();")).toEqual([]);
  });

  it("refuses a list written inside a Notice, but not one elsewhere", () => {
    expect(
      rules(check("features/x/view.tsx", '<Notice tone="error"><p>Why</p><ul><li>One</li></ul></Notice>;')),
    ).toEqual(["issue-list-by-hand"]);
    expect(check("features/x/view.tsx", "<section><ul><li>One</li></ul></section>;")).toEqual([]);
  });

  it("refuses an ISIN box and a value card written outside their components", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          '<Field label="ISIN">{(control) => <input {...control} />}</Field>;\n<div class="card hero value-card cell-4" />;',
        ),
      ),
    ).toEqual(["isin-field-by-hand", "card-by-hand", "value-card-by-hand"]);
    expect(
      check(
        "features/x/view.tsx",
        '<h2 class="value-card-title" />;\n<Field label="Fund name">{(control) => <input {...control} />}</Field>;',
      ),
    ).toEqual([]);
  });

  it("refuses a card or a part of its header written by hand, however its class is written", () => {
    const refused = [
      '<div class="card cell-12" />;',
      '<section class={"wide card"} />;',
      "<div class={`card hero ${kind}`} />;",
      '<div class={open ? "card" : "panel"} />;',
      '<div class={`panel ${open ? "card" : ""}`} />;',
      '<div class={open && "card-plain"} />;',
      '<div className="card cell-12" />;',
      '<div class={"card " + size} />;',
      '<div class={size + " card-title"} />;',
      '<div class={"ca" + (open ? "rd" : "ndle")} />;',
      '<div class={`card${open ? " open" : ""}`} />;',
      '<div class={["card", size].join(" ")} />;',
      '<div className={["wide", open && "card-plain"].filter(Boolean).join(" ")} />;',
      '<h2 class="card-title" />;',
      '<LiveStatus as="h2" class="card-title wide" />;',
      '<p class="card-subtitle" />;',
      '<div class="card-head" />;',
      '<Card class="card" />;',
    ];
    const problems = check("features/x/view.tsx", refused.join("\n"));
    expect(rules(problems)).toEqual(refused.map(() => "card-by-hand"));
    expect(problems[0]).toContain("Use Card (shared/controls/cards/card.tsx)");
  });

  it("accepts a class that only holds the word card, a comment about one, and the card's own files", () => {
    expect(
      check(
        "features/x/view.tsx",
        [
          '<div class="card-dialog card-disclosure card-label" />;',
          '<div class="fund-card-top value-card-title" />;',
          "<div class={`card-${kind} fund-${kind}card ${name}`} />;",
          '<div class={"card" + size} />;',
          '<div class={"fund-" + "card"} />;',
          '<div class={["card", size].join("-")} />;',
          '<div class={["card", size].join(separator)} />;',
          '<div class={sizes.join(" ")} />;',
          "<div class={sizes.map((size) => `card-${size}`).join()} />;",
          "<div class />;",
          "<div class={/* card */} />;",
          '<Card class="cell-12" title="Funds" subtitle="card" />;',
          '// A comment on <div class="card">.',
        ].join("\n"),
      ),
    ).toEqual([]);
    for (const name of ["card", "card-header"])
      expect(check(`shared/controls/cards/${name}.tsx`, '<div class="card"><h2 class="card-title" /></div>;')).toEqual(
        [],
      );
    expect(rules(check("shared/controls/row-link.tsx", '<div class="card" />;'))).toEqual(["card-by-hand"]);
  });

  it("holds the shared card to the rules of the element it draws, a value card's class in a template among them", () => {
    expect(rules(check("features/x/view.tsx", '<Card class="hero value-card" />;'))).toEqual(["value-card-by-hand"]);
    expect(rules(check("features/x/view.tsx", "<Card class={`hero value-card ${kind}`} />;"))).toEqual([
      "value-card-by-hand",
    ]);
    expect(rules(check("features/x/view.tsx", '<Card {...{ role: "status" }} aria-live="polite" />;'))).toEqual([
      "live-region-by-hand",
    ]);
    expect(check("features/overview/cards/value-card.tsx", "<Card class={`hero value-card ${kind}`} />;")).toEqual([]);
  });

  it("accepts a card's class with a reason, until the code it excuses is gone", () => {
    const reason = "{/* shared-allow card-by-hand: a synthetic reason */}";
    expect(check("features/x/view.tsx", `<div>\n${reason}\n<p class="card-subtitle" />\n</div>;`)).toEqual([]);
    expect(rules(check("features/x/view.tsx", `<div>\n${reason}\n<p />\n</div>;`))).toEqual(["unused-waiver"]);
  });

  it("refuses a dash written in markup, but not one handed to a chart as data", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          '<td>{after === undefined ? "-" : <Amount cents={after} />}</td>;\n<span aria-hidden="true">-</span>;',
        ),
      ),
    ).toEqual(["missing-value-by-hand", "missing-value-by-hand"]);
    expect(
      check("features/x/view.tsx", 'const item = { text: point === undefined ? "-" : show(point) };\n<p>a - b</p>;'),
    ).toEqual([]);
  });

  it("refuses a button turned off while amounts are hidden, unless a RevealGate stands in for it", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          "<Button disabled={busy || hidden}>Use</Button>;\n<PendingButton disabled={hidden} />;",
        ),
      ),
    ).toEqual(["reveal-gate-by-hand", "reveal-gate-by-hand"]);
    expect(
      check(
        "features/x/view.tsx",
        "<RevealGate>{(gated) => <Button {...gated} disabled={hidden || busy}>Use</Button>}</RevealGate>;\n<Button disabled={!hidden}>Show</Button>;",
      ),
    ).toEqual([]);
  });

  it("refuses words in two lengths swapped by a stylesheet or by a flag for the window's width", () => {
    expect(
      rules(
        check(
          "features/x/view.tsx",
          [
            '<b><span class="source-full">{a.label}</span><span class="source-short" aria-hidden="true">{a.short}</span></b>;',
            '<b><i class="long">Saturday</i><i class="short">Sat</i></b>;',
            'const a = narrow ? "Tap to sync" : "Saved on this device · tap to sync";',
            "const b = !isPhone ? `${n} of 8 funds` : `${n}/8`;",
          ].join("\n"),
        ),
      ),
    ).toEqual(["length-stages-by-hand", "length-stages-by-hand", "length-stages-by-hand", "length-stages-by-hand"]);
  });

  it("accepts LengthStages, one length alone, the lengths of two different things, and a flag that chooses no words", () => {
    expect(
      check(
        "features/x/view.tsx",
        [
          "<LengthStages words={[source.label, source.short]} />;",
          '<b><span class="chart-swatch-short" /><span class="chart-swatch" /></b>;',
          '<b><span class="month-short">Dec</span><span class="title-long">Portfolio</span></b>;',
          "<b>{wide && <SidebarToggle />}</b>;",
          "const size = wide ? 20 : 16;",
          'const word = open ? "Close" : "Open the list";',
        ].join("\n"),
      ),
    ).toEqual([]);
    expect(
      check("shared/ui/words/length-stages.tsx", '<b><i class="words-full">a b</i><i class="words-short">a</i></b>;'),
    ).toEqual([]);
  });

  it("refuses a short form stored beside the whole words, and accepts them as one list", () => {
    expect(
      rules(
        check(
          "features/x/a.ts",
          [
            'const range = { id: "1W", label: "1 week", short: "1W" };',
            "interface Status {\n  readonly label: string;\n  readonly short: string;\n}",
            "const step = { label: option.label, short: option.label.slice(0, 1) };",
          ].join("\n"),
        ),
      ),
    ).toEqual(["length-stages-by-hand", "length-stages-by-hand", "length-stages-by-hand"]);
    expect(
      check(
        "features/x/a.ts",
        [
          'const range = { id: "1W", label: ["1 week", "1W"] };',
          "interface Swatch {\n  readonly label: string;\n  readonly short?: boolean;\n}",
          'const swatch = { label: "Invested", short: true };',
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("refuses an amount or a percentage in a stage, wherever the file makes the stage", () => {
    const refused = [
      "<LengthStages words={[`${formatEuro(cents)} left`, formatEuro(cents)]} />;",
      'const words: StagedWords = ["Rate 12%", "Rate"];',
      "const words = [`Gain ${share}%`, `Gain`] as const satisfies StagedWords;",
      "function costStages(day: Day) {\n  return [`${formatSignedEuro(day.total)} spent`];\n}",
      'const total = formatEuro(cents);\n<LengthStages words={[total, "Total"]} />;',
      "const [long, brief] = [formatPercent(ratio), rest];\n<LengthStages words={[long, brief]} />;",
      '<Card title={["Total €", "Total"]} />;',
      "const row = { label: [formatEuro(cents), name] };",
      '<LengthStages words="Day" beside={rows.map(formatEuro)} />;',
    ];
    for (const code of refused)
      expect([...new Set(rules(check("features/x/view.tsx", code)))]).toEqual(["money-in-stages"]);
  });

  it("accepts dates and counts in a stage, and money outside of one", () => {
    expect(
      check(
        "features/x/view.tsx",
        [
          "<LengthStages words={[`${String(count)} daily costs missing`, `${String(count)} missing`]} />;",
          "const amount = formatEuro(cents);\n<LengthStages words={[row.amount, name]} />;",
          '<p title={amount}>{amount} <LengthStages words={["18 December 2026", "18 Dec 2026"]} /></p>;',
          "const figures = [formatEuro(cents), formatPercent(ratio)];",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("ignores comments and strings that only mention a pattern", () => {
    expect(
      check("features/x/a.ts", '// <input type="date"> and new Date() are mentioned here\nconst s = "<select>";'),
    ).toEqual([]);
  });

  it("accepts a reasoned exception just above the code, and refuses one that is unknown, bare or unused", () => {
    expect(
      check(
        "features/x/view.tsx",
        '{/* shared-allow date-input: a compact picker */}\n// shared-allow field-control: the same picker\n<input type="date" />;',
      ),
    ).toEqual([]);
    expect(
      rules(
        check(
          "features/x/view.tsx",
          "// shared-allow made-up: reason\n// shared-allow field-control:\n<select />;\n// shared-allow date-input: nothing below\nconst a = 1;",
        ),
      ),
    ).toEqual(["field-control", "unknown-waiver", "waiver-without-reason", "unused-waiver"]);
  });

  it("checks production source of the web interface only", () => {
    expect(isChecked(`${WEB}features/x/view.tsx`)).toBe(true);
    expect(isChecked(`${WEB}features/x/view.test.tsx`)).toBe(false);
    expect(isChecked(`${WEB}features/x/browser/view.test.tsx`)).toBe(false);
    expect(isChecked("src/core/values/money.ts")).toBe(false);
    expect(isChecked(`${WEB}app/styles/base.css`)).toBe(false);
  });
});
