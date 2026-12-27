import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../tokens.css";
import "../../ui/motion/layers.css";
import { ToolColumns, ToolLink, ToolRow } from "../rows/tool-row";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

it("names a task, says it waits while still closed, and holds its content once opened", async () => {
  render(
    <ToolColumns
      first={
        <ToolRow name="Synthetic task" description="In a few words" status={<em>To do</em>}>
          <button type="button">Do it</button>
        </ToolRow>
      }
    >
      <ToolLink name="Synthetic screen" description="Leads elsewhere" href="#synthetic" />
    </ToolColumns>,
    host,
  );
  const row = host.querySelector("details") as HTMLDetailsElement;
  const summary = row.querySelector("summary") as HTMLElement;
  expect(row.open).toBe(false);
  expect(summary.textContent).toContain("Synthetic task");
  expect(summary.textContent).toContain("To do");
  await userEvent.click(summary);
  await settle();
  expect(row.open).toBe(true);
  expect(row.querySelector(".tool-body button")?.textContent).toBe("Do it");
  // A row that leads to another screen is a link, never a disclosure.
  expect(host.querySelector('a[href="#synthetic"]')?.textContent).toContain("Synthetic screen");
});
