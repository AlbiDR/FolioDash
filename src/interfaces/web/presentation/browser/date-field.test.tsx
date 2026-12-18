import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../tests/fixtures/saves/screen";
import { date } from "../../../../../tests/fixtures/ledger-builders";
import "../../shared/tokens.css";
import "../../app/styles/forms-and-buttons.css";
import { DateField, isLateDate, todayOnDevice } from "../date-field";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function show(value: string, onDate = vi.fn<(value: string) => void>()): HTMLInputElement {
  render(
    <DateField
      id="synthetic-date"
      label="Statement date"
      value={value}
      onDate={onDate}
      notAfter={date("2026-06-01")}
    />,
    host,
  );
  return host.querySelector("input") as HTMLInputElement;
}
const error = (): string | undefined => host.querySelector(".field-error")?.textContent ?? undefined;

it("stops the picker on the last day allowed, and accepts that day", async () => {
  const input = show("2026-06-01");
  await settle();
  expect(input.max).toBe("2026-06-01");
  expect(input.getAttribute("aria-invalid")).toBe("false");
  expect(error()).toBeUndefined();
});

it("says at once that a later date is wrong, naming the last day allowed", async () => {
  const input = show("2026-06-02");
  await settle();
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(error()).toBe("Choose 1 June 2026 or earlier.");
});

it("hands over what is typed, and an unfinished date is not called late", async () => {
  const onDate = vi.fn<(value: string) => void>();
  const input = show("", onDate);
  await settle();
  await userEvent.fill(input, "2026-05-31");
  expect(onDate).toHaveBeenLastCalledWith("2026-05-31");
  expect(isLateDate("2026-1", date("2026-06-01"))).toBe(false);
  expect(isLateDate("2026-06-02", undefined)).toBe(false);
});

it("knows today on this device", () => {
  const now = new Date();
  const two = (value: number): string => String(value).padStart(2, "0");
  expect(todayOnDevice()).toBe(`${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`);
});

it("in its compact form hides the label but keeps the name", async () => {
  const onDate = vi.fn<(value: string) => void>();
  render(<DateField id="synthetic-jump" label="Jump to date" labelHidden value="2026-03-02" onDate={onDate} />, host);
  const input = host.querySelector("input") as HTMLInputElement;
  const label = host.querySelector("label") as HTMLLabelElement;
  expect(label.classList.contains("visually-hidden")).toBe(true);
  expect(input.labels?.[0]?.textContent).toBe("Jump to date");
  input.value = "2026-03-09";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  expect(onDate).toHaveBeenCalledWith("2026-03-09");
});
