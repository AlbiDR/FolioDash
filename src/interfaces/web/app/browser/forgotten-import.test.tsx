// First, as in the app: it changes how fields report what is typed.
import { Suspense } from "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { answerTo, press, settle, type } from "../../../../../tests/fixtures/saves/screen";
import { january, saved, world } from "../../../../../tests/fixtures/session/session-test-support";
import { createImportDraftStore, createTypedDraftStore } from "../../../../adapters/browser/storage/import-draft-store";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import "../../shared/tokens.css";
import { ImportRoutes } from "../app-import-routes";
import { HistoryView, ImportView } from "../app-views";
import type { Session } from "../session/session";

const KEY = "synthetic-forgotten-draft";
const host = document.createElement("div");
document.body.append(host);
// The pages load on demand. How long that takes on a busy machine is not what these tests are about.
beforeAll(() => Promise.all([ImportView.load(), HistoryView.load()]));
afterEach(() => {
  render(null, host);
  localStorage.removeItem(KEY);
});

/** The title bar's arrow, which the import lends its way back to. */
let goBack = (): void => {
  throw new Error("No way back");
};
async function show(session: Session, name: "import" | "history"): Promise<void> {
  render(
    <PrivacyProvider hidden={false}>
      <Suspense fallback={null}>
        <ImportRoutes
          route={{ name }}
          data={session.state}
          jsonImportLocked={false}
          statementLocked={false}
          setStatementLocked={() => undefined}
          setJsonImportLocked={() => undefined}
          setImportUnsaved={() => undefined}
          session={session}
          onBack={(back) => {
            if (back !== null) goBack = back;
          }}
        />
      </Suspense>
    </PrivacyProvider>,
    host,
  );
  await settle();
}

/** The app's own two ways to the import, each open in one window while another one forgets the device. */
it.each(["import", "history"] as const)("writes nothing back once the device is forgotten, on #%s", async (name) => {
  const session = world().make({ importDrafts: createImportDraftStore(() => localStorage, KEY) });
  await session.connect();
  await saved(session, january);
  await session.idle();
  await show(session, "import");
  await expect.poll(() => host.textContent).toContain("Add several or older statements");
  await press(host, "Add several or older statements");
  await press(host, "Type a month");
  await type(host, ".type-month input[type=date]", "2026-02-28");
  await type(host, ".type-month input[type=text]", "950,00");
  await press(host, "Add to your history");
  await expect.poll(() => localStorage.getItem(KEY)).not.toBeNull();
  await show(session, name);
  if (name === "history") await press(host, "Go on");
  await expect.poll(() => host.textContent).toContain("28 February 2026");

  session.forgetFromElsewhere();
  expect(localStorage.getItem(KEY)).toBeNull();
  await show(session, name);
  await new Promise((done) => setTimeout(done, 600));
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(host.textContent).not.toContain("28 February 2026");
});

it("writes a statement that was being typed back neither, once the device is forgotten", async () => {
  const session = world().make({ typedDrafts: createTypedDraftStore(() => localStorage, KEY) });
  await session.connect();
  await saved(session, january);
  await session.idle();
  await show(session, "import");
  await expect.poll(() => host.textContent).toContain("Enter values");
  await press(host, "Enter values");
  await answerTo(host, "Did you buy or sell any funds", "No");
  await expect.poll(() => localStorage.getItem(KEY)).not.toBeNull();
  goBack();
  await settle();
  await expect.poll(() => host.textContent).toContain("Go on typing");

  session.forgetFromElsewhere();
  expect(localStorage.getItem(KEY)).toBeNull();
  await show(session, "import");
  await new Promise((done) => setTimeout(done, 600));
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(host.textContent).not.toContain("Go on typing");
});
