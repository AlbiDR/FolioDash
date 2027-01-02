import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runSyntheticJourney } from "../../lib/synthetic-harness.ts";
import { WAIT } from "../../lib/audit-timing.ts";

const fixture = "tests/fixtures/history/dense-browser.ts";
const count = 1096;
// A temporary folder keeps the 1,096-statement journey's bundle out of dist/.
const directory = mkdtempSync(join(tmpdir(), "foliodash-dense-browser-"));
try {
  await runSyntheticJourney({
    name: "Dense history",
    entry: fixture,
    directory,
    readySelector: "#statement-file",
    run: async ({ evaluate, evaluateWith, waitFor }) => {
      const visible = async (label: string): Promise<boolean> =>
        (await evaluateWith((text) => document.body.innerText.includes(text), label)) === true;
      const waitText = (label: string): Promise<void> => waitFor(() => visible(label), label);
      const click = async (label: string): Promise<void> => {
        await evaluateWith((text) => {
          const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === text);
          if (button === undefined || button.disabled) throw new Error(`Unavailable button: ${text}`);
          button.click();
        }, label);
      };

      await evaluate("window.denseAudit.select(0, 1)");
      await waitText("Read from your file");
      assert.equal(await evaluate("window.denseAudit.writes()"), 0, "file selection does not write");
      assert.equal(await evaluate("document.querySelector('#statement-date').value"), "2023-01-01");
      await evaluateWith(() => {
        const inputs = [...document.querySelectorAll<HTMLInputElement>('.questions input[id*="-opening-"]')];
        if (inputs.length !== 2) throw new Error("Expected both opening balances.");
        inputs.forEach((input, index) => {
          input.value = index === 0 ? "1250" : "1600";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      });
      await click("Continue");
      await waitText("Is this right?");
      await click("Yes, save it");
      await waitText("saved to your sheet and checked");

      console.log("Confirmed the first statement through the single-file import.");
      for (let offset = 1; offset < count; offset += 180) {
        const size = Math.min(180, count - offset);
        await evaluate(`window.denseAudit.select(${String(offset)}, ${String(size)})`);
        await waitText("Continue");
        await click("Continue");
        // The share counts never change, so one answer covers the group. The two payouts they cannot show are added (FD-040).
        await waitText("The share counts are the same in every statement.");
        await evaluateWith(
          async (first, last) => {
            const settle = (): Promise<void> =>
              new Promise((done) => {
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    done();
                  });
                });
              });
            const page = (): Element => {
              const found = [...document.querySelectorAll(".money-page")].find(
                (item) => item.closest(".step-copy") === null,
              );
              if (found === undefined) throw new Error("The money page is missing.");
              return found;
            };
            const pick = async (at: number, option: number): Promise<void> => {
              const select = page().querySelectorAll<HTMLSelectElement>(".money-where select")[at];
              if (select === undefined) throw new Error("The list of statements is missing.");
              select.selectedIndex = option;
              select.dispatchEvent(new Event("change", { bubbles: true }));
              await settle();
            };
            const moreMoney = async (answer: "Yes" | "No"): Promise<void> => {
              const track = page().querySelector(
                '[aria-label$="sell any funds?"], [aria-label$="sell anything else?"]',
              );
              [...(track?.querySelectorAll("button") ?? [])]
                .find((item) => item.textContent.trim() === answer)
                ?.click();
              await settle();
            };
            for (const [day, slot, amount] of [
              [59, 0, "120"],
              [60, 1, "30"],
            ] as const) {
              if (day < first || day >= last) continue;
              await moreMoney("Yes");
              await pick(0, day - first + 1);
              await pick(1, 1);
              [...page().querySelectorAll("button")].find((item) => item.textContent === "Add the amounts")?.click();
              await settle();
              const input = [...page().querySelectorAll(".money-card")]
                .at(-1)
                ?.querySelectorAll<HTMLInputElement>(".cash-movement-fields input")[slot];
              if (input === undefined) throw new Error("Expected both cash fields.");
              input.value = amount;
              input.dispatchEvent(new Event("input", { bubbles: true }));
              await settle();
            }
            await moreMoney("No");
          },
          offset,
          offset + size,
        );
        await waitText("Everything is answered.");
        await click("Continue");
        assert.equal(await evaluate("window.denseAudit.writes()"), offset, "completed review does not write");
        if (offset === 1) await evaluate("window.denseAudit.fault(true)");
        console.log(`Reviewed statements ${String(offset + 1)} through ${String(offset + size)}.`);
        await click(`Yes, save ${String(size)} statements`);
        const deadline = Date.now() + 8 * 60_000;
        while (!(await visible(`All ${String(size)} statements are saved`))) {
          if (await visible("Paused a"))
            throw new Error(
              (await evaluate(
                "document.querySelector(':is(.review-problem, .notice-unknown)[data-spoken=urgent]')?.innerText",
              )) as string,
            );
          if (Date.now() >= deadline) throw new Error(`Timed out waiting for statements after ${String(offset)}.`);
          await delay(WAIT.importPoll);
        }
        console.log(`Confirmed ${String(offset + size)} of ${String(count)} through the import screen.`);
        if (offset + size < count) {
          await click("Add more statements");
          await waitFor(
            async () => (await evaluate("!!document.querySelector('#history-more')")) === true,
            "the list again",
          );
        }
      }

      // 36 calendar months plus December 2022: the first statement, on 1 January 2023, closes the month before it.
      const months = 37;
      const metrics = await evaluate("window.denseAudit.metrics()");
      assert.deepEqual(metrics, {
        observations: count,
        allDates: true,
        sources: count,
        monthly: months,
        leapMonth: "2024-01-31",
        exactDeviceCopy: true,
      });
      await evaluate('window.denseAudit.show("account")');
      await evaluate('for (const row of document.querySelectorAll("details.tool-row")) row.open = true');
      await click("Check my history");
      await waitText("1096 of 1096 statements match the bank's file exactly");

      await evaluate('window.denseAudit.show("reports")');
      await waitFor(
        async () => (await evaluate("document.querySelectorAll('.report-row').length")) === months,
        `a row for each of ${String(months)} months`,
      );
      assert.equal(
        await evaluate(
          "new Set([...document.querySelectorAll('.report-row a')].map((row) => row.getAttribute('href'))).size",
        ),
        months,
        "every month leads to a report of its own",
      );
      assert.equal(
        await evaluate("document.querySelector('.report-row[data-month=\"2024-02\"] a').getAttribute('href')"),
        "#reports/2024-02",
      );
      await evaluate('window.denseAudit.show("report", "2024-02")');
      await waitFor(
        async () => (await evaluate("!!document.querySelector('.month-summary time')")) === true,
        "the report of February 2024",
      );
      assert.equal(await evaluate('document.querySelector(".month-summary time").dateTime'), "2024-02-29");
      assert.match(
        String(await evaluate("document.querySelector('.month-steps [aria-current=date]').textContent")),
        /February 2024/u,
      );
      assert.equal(await evaluate("document.querySelectorAll('.month-step:disabled').length"), 0);

      await evaluate("window.denseAudit.missing()");
      await waitText("Your sheet needs restoring");
      await click("See how to restore it");
      await waitText("Restore your Google Sheet");
      await evaluate("window.denseAudit.fault(false)");
      await click("Restore from this device");
      await waitText("Restore your Google Sheet from this device?");
      await click("Yes, restore it");
      await waitText("The result is not known yet");
      assert.equal(await evaluate("window.denseAudit.writes()"), count, "failed restore publishes no rows");
      assert.equal(await evaluate("window.denseAudit.destinations()"), 1, "recovery commissions one destination");

      await evaluate("window.denseAudit.fault(true)");
      await click("Restore from this device");
      await waitText("Restore your Google Sheet from this device?");
      await click("Yes, restore it");
      await waitText("Your sheet was restored");
      assert.equal(await evaluate("window.denseAudit.writes()"), count + 1, "recovery publishes exactly one revision");
      assert.equal(await evaluate("window.denseAudit.destinations()"), 1, "recovery reuses the checked destination");
      assert.equal(await evaluate("window.denseAudit.recoveredExactly()"), true);
      assert.deepEqual(await evaluate("window.denseAudit.metrics()"), { ...(metrics as object), sources: 0 });
      await evaluate('for (const row of document.querySelectorAll("details.tool-row")) row.open = true');
      await click("Check my history");
      await waitText("1096 statements have no bank file to compare with");
      assert.equal(await evaluate("window.denseAudit.confirmGate()"), true);
      console.log(
        JSON.stringify({
          imported: count,
          verifiedSources: count,
          monthlyReports: months,
          restoredFigures: count,
          recoveredSources: 0,
          gatedReader: true,
        }),
      );
    },
  });
} finally {
  rmSync(directory, { recursive: true, force: true });
}
