// The app loads preact/compat, which changes how some field events are named, so the field is tested with it.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { server, userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../ui/motion/state-fields.css";
import "../../ui/control-feedback.css";
import { SelectField } from "../select-field";

const LONG = "A synthetic statement whose name is far too long to fit in the box it is shown in";
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
beforeEach(() => {
  host.style.width = "12rem";
});
afterEach(() => {
  render(null, host);
  host.removeAttribute("dir");
});

function Choice(props: { readonly onChoose?: (value: string) => void; readonly disabled?: boolean }) {
  const [value, setValue] = useState("long");
  return (
    <SelectField
      label="Synthetic"
      hint="A hint."
      disabled={props.disabled}
      value={value}
      onChange={(next) => {
        setValue(next);
        props.onChoose?.(next);
      }}
    >
      <option value="long">{LONG}</option>
      <option value="short">Short</option>
    </SelectField>
  );
}

function parts(): { select: HTMLSelectElement; chevron: SVGSVGElement } {
  return {
    select: host.querySelector("select") as HTMLSelectElement,
    chevron: host.querySelector(".select-box > svg") as SVGSVGElement,
  };
}

it("belongs to its label and its hint", () => {
  render(<Choice />, host);
  const { select } = parts();
  expect(host.querySelector("label")?.control).toBe(select);
  expect(select.labels[0]?.textContent).toBe("Synthetic");
  expect(document.getElementById(select.getAttribute("aria-describedby") ?? "")?.textContent).toBe("A hint.");
});

// Safari draws its own 24px box, whatever the stylesheet says, for a select that keeps its native appearance.
it("draws our own box in every browser, as tall and as round as a text field", () => {
  render(
    <>
      <Choice />
      <div class="field">
        <input />
      </div>
    </>,
    host,
  );
  const { select } = parts();
  const input = host.querySelector("input") as HTMLInputElement;
  const style = getComputedStyle(select);
  expect(style.appearance).toBe("none");
  expect(select.offsetHeight).toBe(48);
  expect(select.offsetHeight).toBe(input.offsetHeight);
  expect(style.borderTopLeftRadius).toBe("12px");
  expect(style.paddingInlineStart).toBe("16px");
  expect(parseFloat(style.fontSize)).toBeGreaterThanOrEqual(16);
});

it.each(["ltr", "rtl"])("keeps a long value clear of the chevron, which never catches a press (%s)", (direction) => {
  host.dir = direction;
  render(<Choice />, host);
  const { select, chevron } = parts();
  const box = select.getBoundingClientRect();
  const mark = chevron.getBoundingClientRect();
  const style = getComputedStyle(select);
  expect(box.width).toBeLessThanOrEqual(host.getBoundingClientRect().width);
  expect(style.textOverflow).toBe("ellipsis");
  if (direction === "ltr") {
    expect(mark.right).toBeLessThan(box.right);
    expect(box.right - parseFloat(style.paddingRight)).toBeLessThanOrEqual(mark.left);
  } else {
    expect(mark.left).toBeGreaterThan(box.left);
    expect(box.left + parseFloat(style.paddingLeft)).toBeGreaterThanOrEqual(mark.right);
  }
  expect((mark.top + mark.bottom) / 2).toBeCloseTo((box.top + box.bottom) / 2, 0);
  expect(document.elementFromPoint((mark.left + mark.right) / 2, (mark.top + mark.bottom) / 2)).toBe(select);
});

it("reports a choice once, with its value", async () => {
  const choose = vi.fn();
  render(<Choice onChoose={choose} />, host);
  const { select } = parts();
  await userEvent.selectOptions(select, "short");
  expect(choose.mock.calls).toEqual([["short"]]);
  expect(select.value).toBe("short");
});

/** Every style rule the page's stylesheets hold, inside @media, @supports and @layer blocks too. */
function styleRules(): CSSStyleRule[] {
  const rules: CSSStyleRule[] = [];
  const walk = (list: CSSRuleList): void => {
    for (const rule of Array.from(list)) {
      if (rule instanceof CSSStyleRule) rules.push(rule);
      if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) walk(rule.cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) walk(sheet.cssRules);
  return rules;
}

it("holds a rule this engine accepts that turns the chevron while the list is open", () => {
  // An engine drops a rule whose selector it cannot read, so finding it proves this engine turns the chevron whenever
  // it reports its list open, whether or not a driven click can open the system's list here.
  const turning = styleRules().filter(
    (rule) => rule.selectorText.includes("select:open ~ svg") && rule.style.getPropertyValue("rotate") !== "",
  );
  expect(turning.map((rule) => rule.style.getPropertyValue("rotate"))).toEqual(["270deg"]);
});

it("keeps the chevron still for focus alone", async () => {
  render(<Choice />, host);
  const { select, chevron } = parts();
  const turned = vi.fn();
  chevron.addEventListener("transitionrun", (event) => {
    if (event.propertyName === "rotate") turned();
  });
  select.focus();
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(turned).not.toHaveBeenCalled();
  expect(getComputedStyle(chevron).rotate).toBe("90deg");
});

it("turns the chevron when the system's list opens", async ({ skip }) => {
  render(<Choice />, host);
  const { select, chevron } = parts();
  // Judged on every frame while the list is open, because a driven click can open the list and close it again before it
  // returns: the chevron is turning when it has a rotate transition under way or has left its resting angle.
  const list = { opened: false, turned: false };
  const watch = (): void => {
    if (select.matches(":open")) {
      list.opened = true;
      list.turned ||=
        getComputedStyle(chevron).rotate !== "90deg" ||
        chevron
          .getAnimations()
          .some((motion) => motion instanceof CSSTransition && motion.transitionProperty === "rotate");
    }
    if (!list.turned && select.isConnected) requestAnimationFrame(watch);
  };
  watch();
  // A driven click can leave the system's list closed on a busy machine, so it is pressed again, as a person would.
  for (let press = 0; press < 5 && !list.turned; press += 1) {
    if (press > 0) {
      await userEvent.keyboard("{Escape}");
      select.blur();
    }
    await userEvent.click(select);
    await vi.waitUntil(() => list.turned, { timeout: 800 }).catch(() => undefined);
  }
  // The list is the system's own, outside the page. Chromium opens it for a driven click every time, so there it must
  // open. Firefox on a busy CI machine (beta runs 49685095425, 50264597540 and 50265825280) and WebKit without a screen on Linux can
  // leave it closed through every press; there the turn cannot be judged, and the rule above still proves it.
  if (!list.opened) skip(server.browser !== "chromium", `${server.browser} opened no list for a driven click`);
  expect(list.opened).toBe(true);
  expect(list.turned).toBe(true);
  select.blur();
  await vi.waitFor(() => {
    expect(getComputedStyle(chevron).rotate).toBe("90deg");
  });
});

it("dims the chevron with a select that cannot be used", () => {
  render(<Choice disabled />, host);
  const { select, chevron } = parts();
  expect(select.disabled).toBe(true);
  expect(getComputedStyle(chevron).opacity).toBe(getComputedStyle(select).opacity);
  expect(getComputedStyle(chevron).opacity).toBe("0.5");
});

it("shakes the box and its chevron together when the choice is refused", async () => {
  const show = (error: string | undefined): void => {
    render(
      <SelectField label="Synthetic" value="a" onChange={vi.fn()} error={error}>
        <option value="a">A</option>
      </SelectField>,
      host,
    );
  };
  show(undefined);
  show("Choose another.");
  const { select } = parts();
  await vi.waitFor(() => {
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(host.querySelector(".select-box")?.getAnimations()).toHaveLength(1);
  });
  expect(document.getElementById(select.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Choose another.");
});

it("moves nothing under reduced motion", () => {
  // The three engines share no switch for the preference, so the stylesheets' own conditions are set as if it were on.
  const changed: { readonly rule: CSSMediaRule; readonly was: string }[] = [];
  for (const sheet of document.styleSheets)
    for (const rule of sheet.cssRules)
      if (rule instanceof CSSMediaRule && rule.media.mediaText.includes("prefers-reduced-motion")) {
        changed.push({ rule, was: rule.media.mediaText });
        rule.media.mediaText = rule.media.mediaText.includes("no-preference") ? "not all" : "all";
      }
  try {
    render(<Choice />, host);
    const { select, chevron } = parts();
    select.focus();
    expect(changed.length).toBeGreaterThan(1);
    for (const part of [select, chevron]) {
      expect(getComputedStyle(part).transitionProperty).toBe("none");
      expect(getComputedStyle(part).translate).toBe("none");
    }
  } finally {
    for (const { rule, was } of changed) rule.media.mediaText = was;
  }
});
