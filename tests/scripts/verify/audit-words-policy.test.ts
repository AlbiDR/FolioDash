import { describe, expect, it } from "vitest";
import { namedButtons, shownWords, unknownNames } from "../../../scripts/verify/output/audit-words-policy.ts";

const names = (text: string): string[] => namedButtons({ path: "audit.ts", text }).map(({ name }) => name);
const unknown = (audit: string, app: string): string[] =>
  unknownNames(names(audit), shownWords([{ path: "page.tsx", text: app }]));

describe("the button names the audits use", () => {
  it("are found however the audit presses them", () => {
    expect(names('await click("Continue");\nawait press("Go on");')).toEqual(["Continue", "Go on"]);
    expect(names('page.getByRole("button", { name: "Enter values" }).click();')).toEqual(["Enter values"]);
    expect(names(`check("[...all('button')].find(b=>b.textContent.trim()==='Remove').click()");`)).toEqual(["Remove"]);
  });

  it("do not include what is no button's name", () => {
    expect(names('page.click("#statement-file");\npage.getByRole("heading", { name: "Portfolio" });')).toEqual([]);
  });

  it("pass while the app shows them, whole or with a number filled in", () => {
    expect(unknown('click("Continue");', "const a = <Button>Continue</Button>;")).toEqual([]);
    expect(unknown('click("Yes, save 1 statement");', "const a = `Yes, save ${count} statement${s}`;")).toEqual([]);
    expect(unknown("click(`Yes, save ${n} statements`);", "const a = <b>Yes, save {count} statements</b>;")).toEqual(
      [],
    );
  });

  it("fail once the app's words have changed", () => {
    const app = "const a = <Button>No, go back</Button>; const b = <i>{amount} {unit}</i>;";
    expect(unknown('click("Back to the money");', app)).toEqual(["Back to the money"]);
    expect(unknown("click(`Save ${n} files`);", app)).toHaveLength(1);
  });
});
