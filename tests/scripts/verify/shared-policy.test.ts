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
    expect(check("shared/controls/check-field.tsx", 'const box = <input type="checkbox" />;')).toEqual([]);
    expect(rules(check("shared/controls/check-field.tsx", 'const box = <input type="date" />;'))).toEqual([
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
