import { describe, expect, it } from "vitest";
import {
  roomWidthProblems,
  sizeContainerProblems,
  SIZE_CONTAINERS,
} from "../../../scripts/verify/code/widths/room-policy";

const css = (text: string): { readonly path: string; readonly text: string } => ({ path: "a.css", text });
const all = css(SIZE_CONTAINERS.map((name) => `.${name} { container: ${name} / inline-size; }`).join("\n"));

describe("size containers", () => {
  it("accepts the parts of the list, and a part that is no container of a size", () => {
    expect(sizeContainerProblems([all, css(".a { container: none; } .b { container-type: normal; }")])).toEqual([]);
    expect(
      sizeContainerProblems([all, css("/* container: page / inline-size */ .a { contain: inline-size; }")]),
    ).toEqual([]);
  });

  it.each([
    [".page { container: page / inline-size; }", "page"],
    [".page { container: page / size }", "page"],
    [".page { container-type: inline-size; }", "(no name)"],
  ])("refuses %s", (text, name) => {
    expect(sizeContainerProblems([all, css(text)])).toEqual([`size-container a.css ${name}`]);
  });

  it("refuses a name of the list that no stylesheet has any more", () => {
    expect(sizeContainerProblems([])).toHaveLength(SIZE_CONTAINERS.length);
  });
});

describe("the widths a part says", () => {
  const part = { path: "a.tsx", text: 'const WIDTHS = [320, 760] as const;\nuseRoom(list, "my-list", WIDTHS);' };
  const asks =
    "@container style(--my-list-from-320: yes) and (not style(--my-list-from-760: yes)) { a { color: red; } }";

  it("accepts widths that are both said and asked for", () => {
    expect(roomWidthProblems([css(asks)], [part])).toEqual([]);
  });

  it("refuses a width only one of them knows", () => {
    expect(roomWidthProblems([css(asks.replace("760", "800"))], [part])).toEqual([
      "room-width my-list 760 is said and never asked for",
      "room-width my-list 800 is asked for and never said",
    ]);
  });
});
