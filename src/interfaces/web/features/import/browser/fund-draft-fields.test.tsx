import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../../../shared/tokens.css";
import { FundDraftFields } from "../../../presentation/fund-fields/fund-draft-fields";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function Draft(): preact.JSX.Element {
  const [row, setRow] = useState({ name: "", isin: "" });
  return (
    <FundDraftFields
      ids={{ name: "draft-name", isin: "draft-isin" }}
      name={row.name}
      isin={row.isin}
      marks={{ name: {}, isin: { invalid: true, describedBy: "draft-why" } }}
      leaving={false}
      onChange={(part, value) => {
        setRow((current) => ({ ...current, [part]: value }));
      }}
    />
  );
}

it("keeps the ISIN a code: capitals, never corrected, and marked where the screen says so", async () => {
  render(<Draft />, host);
  const isin = host.querySelector("#draft-isin") as HTMLInputElement;
  expect(isin.getAttribute("autocapitalize")).toBe("characters");
  // Where the browser knows the switch, it is off; a browser without one never corrects a field.
  expect(isin.getAttribute("autocorrect")).not.toBe("on");
  if ("autocorrect" in isin) expect(isin.autocorrect).toBe(false);
  expect(isin.getAttribute("autocomplete")).toBe("off");
  expect(isin.spellcheck).toBe(false);
  expect(isin.getAttribute("aria-invalid")).toBe("true");
  expect(isin.getAttribute("aria-describedby")).toContain("draft-why");
  await userEvent.type(isin, "it0000000001");
  expect(isin.value).toBe("IT0000000001");
  const name = host.querySelector("#draft-name") as HTMLInputElement;
  expect(name.labels?.[0]?.textContent).toContain("Fund name");
  expect(name.getAttribute("aria-invalid")).toBe("false");
});
