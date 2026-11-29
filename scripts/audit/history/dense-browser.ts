import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { withLocalBrowser } from "../../lib/local-browser.ts";

const fixture = "tests/fixtures/history/dense-browser.ts";
const count = 1096;
const directory = mkdtempSync(join(tmpdir(), "foliodash-dense-browser-"));
try {
  execFileSync(
    "node_modules/.bin/esbuild",
    [
      fixture,
      "--bundle",
      "--platform=browser",
      "--format=esm",
      "--jsx=automatic",
      "--jsx-import-source=preact",
      `--outfile=${join(directory, "audit.js")}`,
    ],
    { stdio: "pipe" },
  );
  const path = readFileSync("dist/web/index.html", "utf8").match(/href="(\.\/assets\/[^"/]+\.css)"/u)?.[1];
  if (path === undefined) throw new Error("Build the app before running the browser journey.");
  copyFileSync(resolve("dist/web", path), join(directory, "app.css"));
  writeFileSync(
    join(directory, "index.html"),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="./app.css"><title>Synthetic dense history</title></head><body><div class="shell"><main class="content-inner" id="root"></main></div><script type="module" src="./audit.js"></script></body></html>',
  );

  await withLocalBrowser(
    async ({ call, evaluate, evaluateWith, origin, waitFor }) => {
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
      await call("Page.navigate", { url: origin });
      await waitFor(
        async () =>
          (await evaluate(
            "!!document.querySelector('#statement-file') || document.body.innerText.includes('Synthetic setup error:')",
          )) === true,
        "interactive import",
      );
      assert.equal(
        await visible("Synthetic setup error:"),
        false,
        (await evaluate("document.body.innerText")) as string,
      );

      await evaluate("window.denseAudit.select(0, 1)");
      await waitText("Review ready.");
      assert.equal(await evaluate("window.denseAudit.writes()"), 0, "file selection does not write");
      assert.equal(await evaluate("document.querySelector('#statement-date').value"), "2024-01-01");
      await evaluateWith(() => {
        const inputs = [...document.querySelectorAll<HTMLInputElement>('.questions input[id*="-opening-"]')];
        if (inputs.length !== 2) throw new Error("Expected both opening balances.");
        inputs.forEach((input, index) => {
          input.value = index === 0 ? "1250" : "1600";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      });
      await click("Confirm and record this statement");
      await waitText("saved to your spreadsheet and checked");

      console.log("Confirmed the first statement through the single-file import.");
      for (let offset = 1; offset < count; offset += 180) {
        const size = Math.min(180, count - offset);
        await evaluate(`window.denseAudit.select(${String(offset)}, ${String(size)})`);
        await waitText("Review selected statements in date order");
        await click("Review selected statements in date order");
        for (let index = 0; index < size; index += 30) {
          await evaluateWith(
            async (from, to, number, first) => {
              for (let step = from; step < to; step++) {
                const expected = `Review statement ${String(step + 1)} of ${String(number)}`;
                const heading = document.getElementById("excel-history-heading");
                const choice = document.querySelectorAll<HTMLInputElement>(".questions .choice input")[1];
                if (heading?.textContent.trim() !== expected || choice === undefined)
                  throw new Error(`Expected ${expected}, found ${heading?.textContent ?? "no heading"}.`);
                const index = first + step;
                const cash = index === 59 || index === 60;
                if (cash) {
                  document.querySelectorAll<HTMLInputElement>(".questions .choice input")[0]?.click();
                  await Promise.resolve();
                  const amounts = [
                    ...document.querySelectorAll<HTMLInputElement>(".questions .cash-movement-fields input"),
                  ];
                  if (amounts.length !== 4) throw new Error("Expected both sets of cash fields.");
                  amounts.forEach((input, slot) => {
                    input.value = index === 59 && slot === 0 ? "120" : index === 60 && slot === 1 ? "30" : "0";
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                  });
                } else choice.click();
                await Promise.resolve();
                const review = [...document.querySelectorAll("button")].find(
                  (item) => item.textContent.trim() === "Keep these answers and continue",
                );
                if (review === undefined || review.disabled) throw new Error("Cash review control is unavailable.");
                review.click();
                await Promise.resolve();
              }
            },
            index,
            Math.min(index + 30, size),
            size,
            offset,
          );
        }
        assert.equal(await evaluate("window.denseAudit.writes()"), offset, "completed review does not write");
        if (offset === 1) await evaluate("window.denseAudit.fault(true)");
        console.log(`Reviewed statements ${String(offset + 1)} through ${String(offset + size)}.`);
        await click(`Confirm and save ${String(size)} statements`);
        const deadline = Date.now() + 8 * 60_000;
        while (!(await visible("All selected statements are saved"))) {
          if (await visible("Import paused after"))
            throw new Error(
              (await evaluate("document.querySelector('.review-problem[role=alert]')?.innerText")) as string,
            );
          if (Date.now() >= deadline) throw new Error(`Timed out waiting for statements after ${String(offset)}.`);
          await delay(500);
        }
        console.log(`Confirmed ${String(offset + size)} of ${String(count)} through the import screen.`);
      }

      const metrics = await evaluate("window.denseAudit.metrics()");
      assert.deepEqual(metrics, {
        observations: count,
        allDates: true,
        sources: count,
        monthly: 36,
        leapMonth: "2024-01-31",
        exactDeviceCopy: true,
      });
      await evaluate('window.denseAudit.show("account")');
      await click("Check my history");
      await waitText("Replayed 1096 of 1096 statements exactly");

      await evaluate('window.denseAudit.show("months")');
      await waitText("Statement 36 of 36");
      assert.equal(await evaluate('document.querySelector(".matrix.totals thead tr").cells.length'), 38);
      assert.equal(await evaluate('document.querySelector(".mobile-months select").options.length'), 36);
      await evaluateWith(() => {
        const picker = document.querySelector<HTMLSelectElement>(".mobile-months select");
        if (picker === null) throw new Error("No statement picker");
        picker.value = "2024-02-29";
        picker.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await waitText("Statement 2 of 36");
      assert.equal(await evaluate('document.querySelector(".month-summary time").dateTime'), "2024-02-29");

      await evaluate("window.denseAudit.missing()");
      await waitText("Restore your Google Sheet");
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("button")).find(button => button.textContent.trim() === "Restore from this device").disabled',
        ),
        true,
      );
      const consent = () =>
        evaluateWith(() => {
          const label = [...document.querySelectorAll("label")].find((item) =>
            item.textContent.includes("Yes, restore my Google Sheet"),
          );
          const checkbox = label?.querySelector<HTMLInputElement>("input");
          if (checkbox === undefined || checkbox === null) throw new Error("No restore consent control");
          if (!checkbox.checked) checkbox.click();
        });
      await consent();
      await evaluate("window.denseAudit.fault(false)");
      await click("Restore from this device");
      await waitText("Restore not confirmed");
      assert.equal(await evaluate("window.denseAudit.writes()"), count, "failed restore publishes no rows");
      assert.equal(await evaluate("window.denseAudit.destinations()"), 1, "recovery commissions one destination");

      await consent();
      await evaluate("window.denseAudit.fault(true)");
      await click("Restore from this device");
      await waitText("Your Google Sheet was restored");
      assert.equal(await evaluate("window.denseAudit.writes()"), count + 1, "recovery publishes exactly one revision");
      assert.equal(await evaluate("window.denseAudit.destinations()"), 1, "recovery reuses the checked destination");
      assert.equal(await evaluate("window.denseAudit.recoveredExactly()"), true);
      assert.deepEqual(await evaluate("window.denseAudit.metrics()"), { ...(metrics as object), sources: 0 });
      await click("Check my history");
      await waitText("1096 statements have no attached bank statement");
      assert.equal(await evaluate("window.denseAudit.confirmGate()"), true);
      console.log(
        JSON.stringify({
          imported: count,
          verifiedSources: count,
          monthlyColumns: 36,
          restoredFigures: count,
          recoveredSources: 0,
          gatedReader: true,
        }),
      );
    },
    Number(process.env["FOLIODASH_DENSE_BROWSER_PORT"] ?? 4228),
    directory,
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
