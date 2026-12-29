import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { MASK } from "../../../../presentation/privacy/privacy-choice";
import { ShareCount } from "../share-count";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function Screen() {
  const [hidden, setHidden] = useState(true);
  const [shares, setShares] = useState("125,5");
  return (
    <PrivacyProvider
      hidden={hidden}
      onReveal={() => {
        setHidden(false);
      }}
    >
      <ShareCount
        id="synthetic"
        label="Shares you have now"
        had="120"
        shares={shares}
        cost=""
        average={null}
        withAverage={false}
        doubt={null}
        errors={{ shares: undefined, cost: undefined }}
        onChange={(patch) => {
          if (patch.shares !== undefined) setShares(patch.shares);
        }}
      />
    </PrivacyProvider>
  );
}

const box = (): HTMLInputElement => {
  const input = host.querySelector("input");
  if (input === null) throw new Error("no box rendered");
  return input;
};

it("hides the count with the amounts, and shows it again from the keyboard without changing it", async () => {
  render(<Screen />, host);
  expect(box().value).toBe(MASK);
  expect(box().readOnly).toBe(true);
  expect(host.textContent).not.toContain("120");
  box().focus();
  box().blur();
  expect(box().value).toBe(MASK);
  box().focus();
  await userEvent.keyboard("{Enter}");
  await expect.poll(() => box().value).toBe("125,5");
  expect(box().readOnly).toBe(false);
});

it("shows the count as it was read once the person leaves the box, and leaves what cannot be read", async () => {
  render(<Screen />, host);
  await userEvent.click(box());
  await expect.poll(() => box().readOnly).toBe(false);
  await userEvent.fill(box(), "1500");
  box().blur();
  await expect.poll(() => box().value).toBe("1˙500");
  await userEvent.fill(box(), "0.500");
  box().blur();
  await expect.poll(() => box().value).toBe("0,5");
  await userEvent.fill(box(), "1.234.567");
  box().blur();
  await expect.poll(() => box().value).toBe("1.234.567");
});
