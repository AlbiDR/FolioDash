import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { openRows, press } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { ExpenseDataTools } from "../expense-data-tools";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  document.documentElement.style.removeProperty("--time-notice");
  render(null, host);
  host.replaceChildren();
});

it("opens a room for the words that say what is being checked, from nothing", async () => {
  // Long enough that no machine is slow enough to miss the start.
  document.documentElement.style.setProperty("--time-notice", "60000ms");
  render(
    <ExpenseDataTools
      days={0}
      commands={0}
      conflicts={0}
      initialized={false}
      ready={false}
      connected
      pending={false}
      onExport={() => ""}
      onPreview={() => null}
      onRestore={() => Promise.reject(new Error("The test did not expect this action."))}
      onCheck={() => Promise.reject(new Error("The test did not expect this action."))}
      onSync={() => new Promise(() => undefined)}
      onLock={() => undefined}
    />,
    host,
  );
  openRows(host);
  const card = host.querySelector(".tool-item") as HTMLElement;
  const rest = card.getBoundingClientRect().height;
  await press(host, "Check expense records");
  const words = [...host.querySelectorAll("p")].find((each) => each.textContent.startsWith("Connecting to Google"));
  const room = words?.closest(".presence");
  for (const animation of room?.getAnimations() ?? []) {
    animation.pause();
    animation.currentTime = 0;
  }
  expect(card.getBoundingClientRect().height).toBeCloseTo(rest, 0);
});
