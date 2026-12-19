import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { toEuroCents } from "../../../../core/values/money";
import "../../shared/tokens.css";
import { spokenText } from "../../shared/hooks/announce";
import { MissingValue } from "../missing-value";
import { Amount, PrivacyProvider } from "../privacy/privacy";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("shows a dash but names it, for an amount and any other missing value", () => {
  render(
    <PrivacyProvider hidden={false}>
      <p id="amount">
        <Amount cents={null} signed />
      </p>
      <p id="blank">
        <Amount cents={null} empty="Blank" />
      </p>
      <p id="other">
        <MissingValue spoken="Not yet" />
      </p>
    </PrivacyProvider>,
    host,
  );
  const figure = (id: string) => host.querySelector(`#${id} [role="img"]`);
  expect(host.querySelector("#amount")?.textContent).toBe("-");
  expect(figure("amount")?.getAttribute("aria-label")).toBe("No amount");
  expect(figure("other")?.getAttribute("aria-label")).toBe("Not yet");
  // A word given in place of the dash is read as it is.
  expect(host.querySelector("#blank")?.textContent).toBe("Blank");
  expect(figure("blank")).toBeNull();
  // A spoken message says the words, never "minus".
  expect(spokenText(host.querySelector("#amount") as HTMLElement)).toBe("No amount");
});

it("names a present amount by nothing but itself, and a hidden one as hidden", () => {
  const cents = toEuroCents(1250);
  if (cents === null) throw new Error("bad fixture");
  render(
    <PrivacyProvider hidden>
      <p id="hidden">
        <Amount cents={cents} />
      </p>
      <p id="missing">
        <Amount cents={null} />
      </p>
    </PrivacyProvider>,
    host,
  );
  expect(host.querySelector('#hidden [role="img"]')?.getAttribute("aria-label")).toBe("Amount hidden");
  expect(host.querySelector('#missing [role="img"]')?.getAttribute("aria-label")).toBe("No amount");
  render(
    <PrivacyProvider hidden={false}>
      <p id="shown">
        <Amount cents={cents} />
      </p>
    </PrivacyProvider>,
    host,
  );
  expect(host.querySelector('#shown [role="img"]')).toBeNull();
});
