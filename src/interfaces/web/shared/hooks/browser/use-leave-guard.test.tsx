import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { settle } from "../../../../../../tests/fixtures/saves/screen";
import { holdsUnsavedWork, useLeaveGuard } from "../use-leave-guard";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function Screen(props: { readonly unsaved: boolean; readonly report?: (unsaved: boolean) => void }) {
  useLeaveGuard(props.unsaved, props.report);
  return <p>Screen</p>;
}
/** Whether the browser would ask before leaving now. */
function asks(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

it("asks before a reload only while something is unsaved", async () => {
  render(<Screen unsaved={false} />, host);
  await settle();
  expect(asks()).toBe(false);
  render(<Screen unsaved />, host);
  await settle();
  expect(asks()).toBe(true);
  expect(holdsUnsavedWork()).toBe(true);
  render(<Screen unsaved={false} />, host);
  await settle();
  expect(asks()).toBe(false);
});

it("tells the app, and says nothing is unsaved once the screen is gone", async () => {
  const report = vi.fn<(unsaved: boolean) => void>();
  render(<Screen unsaved report={report} />, host);
  await settle();
  expect(report).toHaveBeenLastCalledWith(true);
  render(null, host);
  await settle();
  expect(report).toHaveBeenLastCalledWith(false);
  expect(asks()).toBe(false);
});

it("keeps a newer version from taking the page's place until every screen has let go", async () => {
  const show = (one: boolean, two: boolean): void => {
    render(
      <>
        <Screen unsaved={one} />
        <Screen unsaved={two} />
      </>,
      host,
    );
  };
  show(true, true);
  await settle();
  show(true, false);
  await settle();
  expect(holdsUnsavedWork()).toBe(true);
  show(false, false);
  await settle();
  expect(holdsUnsavedWork()).toBe(false);
  show(true, false);
  await settle();
  render(null, host);
  await settle();
  expect(holdsUnsavedWork()).toBe(false);
});
