import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { RadioChoices } from "../../controls/choices/radio-choices";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const CHOICES = [
  ["yes", "Yes, fully sold"],
  ["no", "No, I did not sell it"],
] as const;

it("puts each button inside one label with its words after it, as the rendered audits read them", () => {
  render(<RadioChoices name="sold" value="" choices={CHOICES} onChoose={vi.fn()} />, host);
  const labels = [...host.querySelectorAll("label")];
  expect(labels.map((label) => label.textContent)).toEqual([" Yes, fully sold", " No, I did not sell it"]);
  for (const label of labels) {
    const input = label.firstElementChild as HTMLInputElement;
    expect(input.type).toBe("radio");
    expect(input.name).toBe("sold");
    expect(input.checked).toBe(false);
  }
});

it("checks the answer given and reports the one chosen, also when its words are pressed", () => {
  const choose = vi.fn();
  render(<RadioChoices name="sold" value="no" choices={CHOICES} onChoose={choose} />, host);
  const [yes, no] = [...host.querySelectorAll<HTMLInputElement>("input")];
  expect(no?.checked).toBe(true);
  expect(yes?.checked).toBe(false);
  const label = yes?.parentElement;
  expect(label).toBeInstanceOf(HTMLLabelElement);
  (label as HTMLLabelElement).click();
  expect(choose).toHaveBeenCalledTimes(1);
  expect(choose).toHaveBeenCalledWith("yes");
});
