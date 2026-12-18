import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/content-and-notices.css";
import { fileBytesLater, readTextFile } from "../file-picker";
import { IssueList } from "../issue-list";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("writes each cell the same way, named as a cell for a screen reader, and counts the cells past eight", () => {
  const many = ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10"];
  render(
    <IssueList
      items={[
        "Plain words",
        { message: "The cell holds a formula.", cells: ["B4"], title: "Formula not allowed" },
        { message: "Read as a date.", cells: many },
      ]}
    />,
    host,
  );
  const items = [...host.querySelectorAll("ul.issue-list > li")].map((item) => item.textContent);
  expect(items).toEqual([
    "Plain words",
    "Cell B4: Formula not allowed: The cell holds a formula.",
    "Cells A1, A2, A3, A4, A5, A6, A7, A8 and 2 more: Read as a date.",
  ]);
  // On screen the cell stands apart from the words, without the words that are only spoken.
  const cell = host.querySelector(".issue-cells") as HTMLElement;
  const spokenOnly = [...cell.querySelectorAll(".visually-hidden")].map((part) => part.textContent);
  expect(spokenOnly).toEqual(["Cell ", ": "]);
  expect(cell.querySelectorAll(":scope > .visually-hidden").length).toBe(2);
  expect(getComputedStyle(cell.querySelector(".visually-hidden") as HTMLElement).position).toBe("absolute");
  expect(getComputedStyle(cell).fontVariantNumeric).toBe("tabular-nums");
});

it("reads a chosen file, refuses one over its limit before reading, and leaves bytes until asked", async () => {
  const file = new File(["synthetic backup"], "backup.json", { type: "application/json" });
  expect(await readTextFile(file)).toEqual({ ok: true, content: "synthetic backup" });
  expect(await readTextFile(file, 4)).toEqual({ ok: false, problem: "too-large" });
  const broken = { size: 1, text: () => Promise.reject(new Error("gone")) } as unknown as File;
  expect(await readTextFile(broken)).toEqual({ ok: false, problem: "unreadable" });
  const later = fileBytesLater(file);
  expect([later.name, later.size]).toEqual(["backup.json", 16]);
  expect(new TextDecoder().decode(await later.read())).toBe("synthetic backup");
});
