// The app loads preact/compat, so the buttons are tested with it.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Button } from "../actions/button";
import { ButtonLink } from "../actions/button-link";
import { IconButton } from "../actions/icon-button";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const button = (): HTMLButtonElement => host.querySelector("button") as HTMLButtonElement;

it("submits a form only when it is told to", async () => {
  const submitted = vi.fn((event: Event) => {
    event.preventDefault();
  });
  render(
    <form onSubmit={submitted}>
      <Button>Add a fund</Button>
      <Button type="submit">Save</Button>
    </form>,
    host,
  );
  await userEvent.click(page.getByRole("button", { name: "Add a fund" }));
  expect(submitted).not.toHaveBeenCalled();
  await userEvent.click(page.getByRole("button", { name: "Save" }));
  expect(submitted).toHaveBeenCalledOnce();
});

it("takes its look from its level, and keeps the class of the part it stands in", () => {
  render(<Button>Review</Button>, host);
  expect(button().className).toBe("secondary");
  render(<Button level="primary">Save</Button>, host);
  expect(button().className).toBe("primary");
  render(
    <Button level="quiet" class="method-switch">
      Type the values instead
    </Button>,
    host,
  );
  expect(button().className).toBe("quiet-action method-switch");
  render(
    <Button level="bare" class="open-row">
      Details
    </Button>,
    host,
  );
  expect(button().className).toBe("open-row");
  render(<Button level="bare">Details</Button>, host);
  expect(button().hasAttribute("class")).toBe(false);
});

it("hands its ref, its states and its press to the button on the page", async () => {
  const element = createRef<HTMLButtonElement>();
  const pressed = vi.fn();
  const show = (disabled: boolean): void => {
    render(
      <Button ref={element} id="open-list" aria-expanded={false} disabled={disabled} onClick={pressed}>
        Show all
      </Button>,
      host,
    );
  };
  show(false);
  expect(element.current).toBe(button());
  expect(button().id).toBe("open-list");
  expect(button().getAttribute("aria-expanded")).toBe("false");
  await userEvent.click(button());
  expect(pressed).toHaveBeenCalledOnce();
  show(true);
  expect(button().disabled).toBe(true);
  button().click();
  expect(pressed).toHaveBeenCalledOnce();
});

it("speaks an icon button's label, and keeps the raised square whatever part it stands in", async () => {
  render(
    <IconButton label="Previous week">
      <svg aria-hidden="true" />
    </IconButton>,
    host,
  );
  await expect.element(page.getByRole("button", { name: "Previous week", exact: true })).toBeInTheDocument();
  expect(button().className).toBe("icon-button");
  render(
    <IconButton label="Previous week" class="week-step">
      <svg aria-hidden="true" />
    </IconButton>,
    host,
  );
  expect(button().className).toBe("icon-button week-step");
});

it("draws a link as either button and leaves it a link", async () => {
  render(<ButtonLink href="#overview">Back to Portfolio</ButtonLink>, host);
  const link = page.getByRole("link", { name: "Back to Portfolio" });
  await expect.element(link).toHaveAttribute("href", "#overview");
  expect(host.querySelector("a")?.className).toBe("secondary");
  render(
    <ButtonLink level="primary" class="value-card-action" href="#import">
      Add statement
    </ButtonLink>,
    host,
  );
  expect(host.querySelector("a")?.className).toBe("primary value-card-action");
});
