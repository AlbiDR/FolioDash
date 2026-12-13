import { describe, expect, it } from "vitest";
import {
  parseStructureOptions,
  structureViolations,
  type StructureOptions,
} from "../../scripts/verify/code/structure-policy";

const options: StructureOptions = {
  codeExtensions: [".ts", ".tsx", ".css"],
  namedAreas: ["src"],
  maxLinesPerFile: 500,
  maxCodeFilesPerDirectory: 3,
};
const file = (path: string, lines = 10): { path: string; lines: number } => ({ path, lines });

describe("file names", () => {
  it.each([
    "src/core/money.ts",
    "src/core/money-format.ts",
    "src/core/sha256.ts",
    "src/core/money.test.ts",
    "src/web/app/index.tsx",
    "config/vite.acceptance.config.ts",
    "src/core/types.d.ts",
  ])("accepts %s", (path) => {
    expect(structureViolations([file(path)], options)).toEqual([]);
  });
  it.each([
    "src/core/Money.ts",
    "src/core/moneyFormat.ts",
    "src/core/money_format.ts",
    "src/core/money-.ts",
    "src/core/2money.ts",
    "src/core/Money.test.ts",
  ])("rejects %s", (path) => {
    expect(structureViolations([file(path)], options)).toEqual([`file-name ${path}`]);
  });
});

describe("directory names", () => {
  it("rejects a directory that is not kebab-case once, however many files it holds", () => {
    const violations = structureViolations(
      [file("src/web/serviceWorker/a.ts"), file("src/web/serviceWorker/b.ts")],
      options,
    );
    expect(violations).toEqual(["directory-name src/web/serviceWorker"]);
  });
  it("accepts nested kebab-case directories", () => {
    expect(structureViolations([file("src/web/service-worker/a.ts")], options)).toEqual([]);
  });
});

describe("size limits", () => {
  it("rejects a file over the line limit but not one at the limit", () => {
    expect(structureViolations([file("src/a.ts", 500), file("src/b.ts", 501)], options)).toEqual([
      "max-lines src/b.ts",
    ]);
  });
  it("rejects a directory with more code files than the limit, counting only direct children", () => {
    const direct = ["a", "b", "c", "d"].map((name) => file(`src/core/${name}.ts`));
    expect(structureViolations([...direct, file("src/core/deep/e.ts")], options)).toEqual(["max-files src/core"]);
  });
});

describe("the limits file", () => {
  const valid = {
    codeExtensions: [".ts"],
    namedAreas: ["src"],
    maxLinesPerFile: 500,
    maxCodeFilesPerDirectory: 20,
  };

  it("is read into the options the policy uses", () => {
    expect(parseStructureOptions(JSON.stringify(valid))).toEqual(valid);
  });

  it("names the file and the key when a limit is not a positive integer", () => {
    const broken = JSON.stringify({ ...valid, maxLinesPerFile: 0 });
    expect(() => parseStructureOptions(broken, "limits.json")).toThrow(
      "limits.json: maxLinesPerFile must be a positive integer.",
    );
    expect(() => parseStructureOptions(JSON.stringify({ ...valid, namedAreas: "src" }))).toThrow(
      "config/structure.json: namedAreas must be an array of strings.",
    );
    expect(() => parseStructureOptions("null")).toThrow("config/structure.json must be an object.");
  });
});
