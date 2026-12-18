import { describe, expect, it } from "vitest";
import {
  collectCatalogue,
  firstSentence,
  isRequired,
  renderCatalogue,
  withCatalogue,
} from "../../../scripts/docs/component-catalogue";

const WEB = "src/interfaces/web/";

const field = `
/**
 * One labelled control: its label and what is wrong. More detail follows here.
 *
 * @catalogue Fields and choices
 * @instead a label written by hand
 */
export function Field(): null {
  return null;
}
`;

const dateField = `
import { Field } from "../shared/controls/field";
import { other } from "./other";

function draw(): unknown {
  return Field;
}

/**
 * The one date field.
 *
 * @catalogue Fields and choices
 * @instead a bare \`<input type="date">\`
 */
export function DateField(): unknown {
  return draw();
}

/**
 * Today on this device.
 *
 * @catalogue Behaviour
 * @instead \`new Date()\`
 */
export function today(): unknown {
  return [other, DateField];
}
`;

const files = [
  { path: `${WEB}shared/controls/field.tsx`, text: field },
  { path: `${WEB}presentation/date-field.tsx`, text: dateField },
  { path: `${WEB}presentation/other.ts`, text: "/** Other. */\nexport const other = 1;\n" },
];

describe("component catalogue", () => {
  it("takes each entry from its own doc comment, with what it is built from", () => {
    const { entries } = collectCatalogue(files);
    expect(entries.map((entry) => [entry.name, entry.group, entry.summary, entry.instead, entry.builtFrom])).toEqual([
      [
        "Field",
        "Fields and choices",
        "One labelled control: its label and what is wrong.",
        "a label written by hand",
        [],
      ],
      ["DateField", "Fields and choices", "The one date field.", 'a bare `<input type="date">`', ["Field"]],
      ["today", "Behaviour", "Today on this device.", "`new Date()`", ["DateField"]],
    ]);
  });

  it("follows an entry's own helpers, but not the file's other imports or its own name", () => {
    const { entries } = collectCatalogue(files);
    expect(entries.find((entry) => entry.name === "DateField")?.builtFrom).toEqual(["Field"]);
    expect(entries.find((entry) => entry.name === "today")?.builtFrom).toEqual(["DateField"]);
  });

  it("refuses a shared file with no entry, an unknown group and a missing @instead", () => {
    const { problems } = collectCatalogue([
      ...files,
      {
        path: `${WEB}shared/hooks/use-thing.ts`,
        text: "/** A thing. @catalogue Gadgets */\nexport const useThing = 1;\n",
      },
    ]);
    expect(problems).toEqual([
      `${WEB}presentation/other.ts: no export is in the component catalogue; mark its main export with @catalogue and @instead`,
      expect.stringContaining('"Gadgets" is not a catalogue group'),
      `${WEB}shared/hooks/use-thing.ts: useThing: say what it replaces with @instead`,
    ]);
  });

  it("requires entries only directly in the shared folders, and never from tests", () => {
    expect(isRequired(`${WEB}shared/controls/notice.tsx`)).toBe(true);
    expect(isRequired(`${WEB}presentation/charts/line-chart.tsx`)).toBe(false);
    expect(isRequired(`${WEB}features/expenses/view.tsx`)).toBe(false);
    expect(collectCatalogue([{ path: `${WEB}shared/controls/x.test.tsx`, text: "" }]).problems).toEqual([]);
  });

  it("cuts a description to its first sentence, keeping a colon and a quoted sentence whole", () => {
    expect(firstSentence('The bar under "Saving…": how many are saved. More here.')).toBe(
      'The bar under "Saving…": how many are saved.',
    );
    expect(firstSentence("No full stop")).toBe("No full stop");
  });

  it("renders one section per group in the catalogue's order, escaping pipes and linking each file", () => {
    const markdown = renderCatalogue([
      {
        name: "B",
        group: "Behaviour",
        summary: "x | y.",
        instead: "z",
        path: `${WEB}shared/hooks/b.ts`,
        builtFrom: [],
      },
      { name: "A", group: "Fields and choices", summary: "a.", instead: "b", path: `${WEB}x/a.tsx`, builtFrom: ["B"] },
    ]);
    expect(markdown.indexOf("### Fields and choices")).toBeLessThan(markdown.indexOf("### Behaviour"));
    expect(markdown).not.toContain("### Actions");
    expect(markdown).toContain("x \\| y.");
    expect(markdown).toContain(`[a.tsx](../../${WEB}x/a.tsx)`);
  });

  it("replaces only the part between its markers, and reports missing markers", () => {
    const document = "# Title\n\n<!-- component-catalogue:start -->\nold\n<!-- component-catalogue:end -->\n";
    expect(withCatalogue(document, [])).toBe(
      "# Title\n\n<!-- component-catalogue:start -->\n\n\n\n<!-- component-catalogue:end -->\n",
    );
    expect(withCatalogue("# Title\n", [])).toBeNull();
  });
});
