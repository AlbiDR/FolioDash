import "preact/compat";
import { render, type ComponentProps } from "preact";
import { useState } from "preact/hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../ui/motion/layers.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/content-and-notices.css";
import { ConfirmAction } from "../confirm-action";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  vi.restoreAllMocks();
});

type Props = ComponentProps<typeof ConfirmAction>;
const onConfirm = vi.fn<() => unknown>();
beforeEach(() => {
  onConfirm.mockReset();
});

function Example(props: Partial<Props>) {
  const [asking, setAsking] = useState(props.asking ?? false);
  return (
    <>
      <ConfirmAction
        look="panel"
        label="Remove it"
        question="Remove it now?"
        confirmLabel="Yes, remove"
        keepLabel="Keep it"
        disabled={false}
        onConfirm={onConfirm}
        {...props}
        asking={asking}
        onAsk={setAsking}
      >
        It stays in the log.
      </ConfirmAction>
      <button type="button">Elsewhere</button>
    </>
  );
}
const show = (props: Partial<Props> = {}): void => {
  render(<Example {...props} />, host);
};
const button = (words: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((each) => each.textContent.startsWith(words));
  if (found === undefined) throw new Error(`No button "${words}".`);
  return found;
};
const question = (): HTMLElement | null => host.querySelector(".presence:not([inert]) .confirm-question");
/** Past the time in which a second press counts as stray. */
const later = (): Promise<void> => new Promise((done) => setTimeout(done, 550));
async function ask(): Promise<void> {
  button("Remove it").click();
  await vi.waitFor(() => {
    expect(question()).not.toBeNull();
  });
}

describe("asking", () => {
  it("does nothing yet, and puts the focus on the safe answer", async () => {
    show();
    await ask();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button("Keep it"));
    expect(button("Remove it").closest("[inert]")).not.toBeNull();
  });

  it("names the question and says what will happen, without an alarm", async () => {
    show();
    await ask();
    const group = question();
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.getAttribute("aria-label")).toBe("Remove it now?");
    const described = (group?.getAttribute("aria-describedby") ?? "").split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual(["It stays in the log."]);
    expect(host.querySelector('[role="alert"], .review-problem')).toBeNull();
    expect(host.querySelector(".notice-warning")).not.toBeNull();
  });

  it("says which one, where several carry the same words", async () => {
    show({ look: "plain", name: "Remove the first" });
    expect(button("Remove it").getAttribute("aria-label")).toBe("Remove the first");
    await ask();
    expect(question()?.getAttribute("aria-label")).toBe("Remove the first");
    const described = (question()?.getAttribute("aria-describedby") ?? "").split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      "Remove it now?",
      "It stays in the log.",
    ]);
    expect(host.querySelector(".notice")).toBeNull();
  });

  it("does not take the focus for a question that was already open when the screen came", () => {
    show({ asking: true });
    expect(question()).not.toBeNull();
    expect(host.contains(document.activeElement)).toBe(false);
  });

  it("makes way with what stands beside it", async () => {
    show({ beside: <button type="button">Check</button> });
    expect(button("Check").closest("[inert]")).toBeNull();
    await ask();
    expect(button("Check").closest("[inert]")).not.toBeNull();
  });

  it("never gives back the room of the button before the question has taken it", async () => {
    show();
    const root = host.querySelector(".confirm-action") as HTMLElement;
    const rest = root.getBoundingClientRect().height;
    const heights: number[] = [];
    button("Remove it").click();
    for (let frame = 0; frame < 30; frame += 1) {
      await new Promise(requestAnimationFrame);
      heights.push(root.getBoundingClientRect().height);
    }
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(rest - 0.5);
    for (const [index, height] of heights.entries())
      expect(height).toBeGreaterThanOrEqual((heights[index - 1] ?? 0) - 0.5);
  });

  it("stands where the button stood once its room is open, with no gap above it", async () => {
    show();
    await ask();
    const action = host.querySelector<HTMLElement>(".confirm-action");
    const asked = host.querySelector<HTMLElement>(".confirm-question");
    const gap = (): number =>
      (action?.getBoundingClientRect().height ?? Number.NaN) - (asked?.getBoundingClientRect().height ?? Number.NaN);
    await expect.poll(() => action?.getAnimations({ subtree: true }).length, { timeout: 5000 }).toBe(0);
    expect(gap()).toBeCloseTo(0, 0);
  });
});

describe("keeping", () => {
  it.each([
    ["the safe answer", () => userEvent.click(button("Keep it"))],
    ["Escape", () => userEvent.keyboard("{Escape}")],
  ])("%s changes nothing and gives the focus back to the button", async (_name, keep) => {
    show();
    await ask();
    await keep();
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button("Remove it"));
    expect(button("Remove it").closest("[inert]")).toBeNull();
  });

  it("stays possible when confirming is not", async () => {
    show({ asking: true, disabled: true });
    expect(button("Yes, remove").disabled).toBe(true);
    await userEvent.click(button("Keep it"));
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
  });

  it("the answers of a question that is leaving can no longer be used", async () => {
    show();
    await ask();
    // Kept at once, it would turn round after a frame or two and be gone; here it has arrived.
    await later();
    button("Keep it").click();
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
    const leaving = host.querySelector<HTMLElement>(".presence");
    expect(leaving?.inert).toBe(true);
    await vi.waitFor(() => {
      expect(host.querySelector(".confirm-question")).toBeNull();
    });
  });
});

describe("confirming", () => {
  const press = (detail: number): void => {
    button("Yes, remove").dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
  };

  it("acts once, then closes and gives the focus back", async () => {
    show();
    await ask();
    await later();
    await userEvent.click(button("Yes, remove"));
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(button("Remove it"));
  });

  it("ignores the second press of a double click on the button that asked", async () => {
    show();
    await ask();
    press(2);
    press(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(question()).not.toBeNull();
    await later();
    press(1);
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("obeys the keyboard at once", async () => {
    show();
    await ask();
    button("Yes, remove").focus();
    await userEvent.keyboard("{Enter}");
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("runs once for two presses, says it is busy, and cannot be kept or escaped meanwhile", async () => {
    const end: { now: () => void } = { now: () => undefined };
    onConfirm.mockReturnValue(
      new Promise<void>((resolve) => {
        end.now = resolve;
      }),
    );
    show({ busyLabel: "Removing…" });
    await ask();
    button("Yes, remove").click();
    button("Yes, remove").click();
    await vi.waitFor(() => {
      expect(button("Removing…").disabled).toBe(true);
    });
    expect(button("Removing…").getAttribute("aria-busy")).toBe("true");
    expect(button("Keep it").disabled).toBe(true);
    question()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await later();
    expect(question()).not.toBeNull();
    end.now();
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("closes when the action throws, does not repeat it, and lets the error be reported", async () => {
    const lost = new Error("The answer was lost.");
    const reported: unknown[] = [];
    const record = (event: PromiseRejectionEvent): void => {
      event.preventDefault();
      reported.push(event.reason);
    };
    window.addEventListener("unhandledrejection", record);
    onConfirm.mockRejectedValue(lost);
    show();
    await ask();
    button("Yes, remove").click();
    await vi.waitFor(() => {
      expect(reported).toEqual([lost]);
    });
    window.removeEventListener("unhandledrejection", record);
    expect(question()).toBeNull();
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("leaves the focus where the screen put it", async () => {
    onConfirm.mockImplementation(() => {
      button("Elsewhere").focus();
    });
    show();
    await ask();
    button("Yes, remove").click();
    await vi.waitFor(() => {
      expect(question()).toBeNull();
    });
    expect(document.activeElement).toBe(button("Elsewhere"));
  });
});
