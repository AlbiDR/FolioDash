// Synthetic production renderer, capture visual layout shifts and sampled flow geometry from the first frame.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type LocalBrowser, withLocalBrowser } from "../lib/local-browser.ts";
import { DEMO_REPORT, SHOW_AMOUNTS, frozenClock } from "../lib/demo-page.ts";

const CASES = [
  {
    route: "overview",
    selector: ".hero, .portfolio-trend, .chart-svg, .portfolio-dashboard > .page-nav",
  },
  { route: "activity", selector: ".activity-list, .activity-totals" },
  {
    route: "expenses",
    selector: ".expense-entry, .expense-week, .expense-record",
  },
  {
    route: "reports",
    selector: ".reports-top, .report-year, .report-row",
  },
  {
    route: DEMO_REPORT,
    selector: ".report > .page-nav, .month-summary, .report-change, .month-funds-card",
  },
] as const;
const WIDTHS = [390, 1024, 1440] as const;
const results: unknown[] = [];

// Keep classic scrollbars visible here so a deferred route cannot shift the shell unnoticed.
await withLocalBrowser(checkReloads, undefined, false);

async function checkReloads({ call, evaluate, origin, waitFor }: LocalBrowser): Promise<void> {
  await call("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  for (const { route, selector } of CASES) {
    const setup = await call("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => {
        // A Saturday makes the initial weekend notice part of the Expenses regression.
        ${SHOW_AMOUNTS}
        ${frozenClock("2026-11-21T12:00:00Z")}

        const shifts = [];
        const changes = [];
        const addShifts = entries => shifts.push(...entries.map(entry => ({
          time: entry.startTime, value: entry.value, sources: entry.sources.map(source => source.node?.classList.value),
        })));
        const observer = new PerformanceObserver(list => addShifts(list.getEntries()));
        observer.observe({type:'layout-shift', buffered:true});
        const started = performance.now();
        let firstFrame;
        let shellFrame;
        let initial;
        const headlines = new Set();
        const reveal = {first: undefined, intermediate: false, final: undefined, settledAfter: undefined};
        let paintedFallback = false;
        let windowClosed = false;
        function layoutBox(element) {
          const box = element.getBoundingClientRect();
          let top = box.top;
          // Take off the compositor's entrance, its movement and its scale, without rounding each offset parent.
          for (let node = element; node; node = node.parentElement) {
            const { transform, transformOrigin } = getComputedStyle(node);
            if (transform === 'none') continue;
            const { m22: scale, m42: shift } = new DOMMatrixReadOnly(transform);
            const painted = node.getBoundingClientRect().top;
            const laidOut = painted - shift - parseFloat(transformOrigin.split(' ')[1]) * (1 - scale);
            top = laidOut + (top - painted) / scale;
          }
          return [top + window.scrollY, element.clientWidth, element.clientHeight];
        }
        // The hero's own finite entrance, pending or running. A busy runner can start it late, so its end state is read
        // once it has finished rather than at a fixed time.
        function heroEntering(hero) {
          return hero.getAnimations().some(animation =>
            (animation.pending || animation.playState === 'running') &&
            animation.effect?.getComputedTiming().endTime !== Infinity);
        }
        function sample(time) {
          const hero = document.querySelector('.portfolio-dashboard > .hero');
          if (hero) {
            const opacity = Number(getComputedStyle(hero).opacity);
            reveal.first ??= opacity;
            reveal.intermediate ||= opacity > 0.1 && opacity < 0.9;
            reveal.final = opacity;
          }
          // Layout evidence keeps its fixed window; only the hero's entrance is followed until it ends, up to ten seconds.
          if (windowClosed) {
            if (hero && heroEntering(hero) && time - started < 10000) {
              requestAnimationFrame(sample);
              return;
            }
            reveal.settledAfter = firstFrame === undefined ? undefined : Math.round(time - firstFrame);
            window.reloadEvidence = {
              firstFrame, shellFrame, shifts, changes, headlines: [...headlines], reveal, paintedFallback,
              type: performance.getEntriesByType('navigation')[0]?.type,
              plot: document.querySelector('.chart-svg')?.getAttribute('viewBox'),
            };
            return;
          }
          paintedFallback ||= [...document.querySelectorAll('#main-content [data-busy]')]
            .some(node => node.textContent.includes('Loading view'));
          if (document.querySelector('.topbar')) shellFrame ??= time;
          const panels = [...document.querySelectorAll(${JSON.stringify(selector)})];
          if (panels.length && shellFrame !== undefined) {
            firstFrame ??= time;
            const headline = document.querySelector('.hero-value')?.textContent;
            if (headline) headlines.add(headline);
            const geometry = panels.map(layoutBox);
            initial ??= geometry;
            // The renderer rounds fractional compositor translations. Compare the unanimated slots within half a CSS pixel.
            const moved = geometry.length !== initial.length || geometry.some(([top, width, height], index) => {
              const [firstTop, firstWidth, firstHeight] = initial[index];
              return Math.abs(top - firstTop) > 0.5 || width !== firstWidth || height !== firstHeight;
            });
            if (moved) changes.push({time, before: initial, after: geometry});
          }
          if ((firstFrame !== undefined && time - firstFrame >= 1000) || time - started >= 4500) {
            addShifts(observer.takeRecords());
            observer.disconnect();
            windowClosed = true;
          }
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      })()`,
    });
    for (const width of WIDTHS) {
      await call("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
      for (const type of ["navigate", "reload"] as const) {
        if (type === "navigate") {
          await call("Page.navigate", {
            url: `${origin}/?reload-audit=${String(width)}#${route}`,
          });
        } else {
          await call("Page.reload", { ignoreCache: true });
        }
        await waitFor(
          async () => (await evaluate(`window.reloadEvidence?.type === ${JSON.stringify(type)}`)) === true,
          `${route} ${type} at ${String(width)}px`,
        );
        const evidence = (await evaluate("window.reloadEvidence")) as {
          firstFrame?: number;
          shellFrame?: number;
          shifts: unknown[];
          changes: unknown[];
          headlines: readonly string[];
          reveal: {
            first?: number;
            intermediate: boolean;
            final?: number;
            settledAfter?: number;
          };
          paintedFallback: boolean;
          plot?: string;
        };
        const label = `${route} ${type} at ${String(width)}px`;
        assert.ok(evidence.firstFrame !== undefined, `${label}: route content rendered`);
        assert.ok(evidence.shellFrame !== undefined, `${label}: shell rendered`);
        if (evidence.firstFrame - evidence.shellFrame < 250) {
          assert.equal(evidence.paintedFallback, false, `${label}: quick route load never flashes a loading card`);
        }
        assert.deepEqual(evidence.shifts, [], `${label}: zero layout shifts`);
        assert.deepEqual(evidence.changes, [], `${label}: stable flow geometry from the first frame`);
        if (route === "overview") {
          assert.equal(evidence.headlines.length, 1, `${label}: the headline is exact in every frame`);
          assert.ok((evidence.reveal.first ?? 1) <= 0.1, `${label}: no opaque first-frame flash`);
          assert.ok(evidence.reveal.intermediate, `${label}: entrance samples include a mid-fade frame`);
          assert.equal(evidence.reveal.final, 1, `${label}: entrance finishes fully visible`);
        }
        if (route === "overview" && width === 390) {
          assert.ok(evidence.plot?.endsWith(" 200"), `${label}: compact plot at first render`);
        }
        results.push({ route, type, width, ...evidence });
      }
    }
    await call("Page.removeScriptToEvaluateOnNewDocument", {
      identifier: setup["identifier"],
    });
  }
}

// The mocked Google rows and device backup carry checksums over sorted JSON keys.
const expense = {
  amounts: [150, 500, 150, null, null],
  date: "2026-11-04",
  expectedRevision: null,
  id: "synthetic-reload-expense",
};
const checksum = (text: string): string => createHash("sha256").update(text).digest("hex");
const expenseCopy = {
  version: 1,
  workbookId: "synthetic-reload",
  backup: {
    format: "foliodash-work-expenses",
    version: 1,
    commands: [expense],
    checksum: checksum(JSON.stringify([expense])),
  },
  initialized: true,
};
const payload = JSON.stringify(expense);
const expenseRows = [
  ["schema", "payload", "checksum"],
  ["1", payload, checksum(payload)],
];
const expenseTab = "_FolioDash expenses";
const workbookTabs = ["_FolioDash ledger", expenseTab].map((title, sheetId) => ({
  properties: { sheetId, title },
  developerMetadata: [
    {
      metadataKey: "foliodash.expenses",
      metadataValue: sheetId === 0 ? "enabled-v1" : "records-v1",
      location: { sheetId },
    },
  ],
}));

// Remembered sessions use the production app with synthetic responses held long enough to paint.
await withLocalBrowser(async ({ call, evaluate, origin, waitFor }) => {
  await call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      const clientId = ${JSON.stringify(process.env["VITE_GOOGLE_CLIENT_ID"]?.trim() || "123456-syntheticaudit.apps.googleusercontent.com")};
      const workbook = {id:'synthetic-reload',url:'https://example.invalid/synthetic-reload'};
      localStorage.setItem('foliodash.client.v1',clientId);
      localStorage.setItem('foliodash.expenses.v1', JSON.stringify(${JSON.stringify(expenseCopy)}));
      localStorage.setItem('foliodash.ledger.v1',JSON.stringify({
        version:1,workbook,ledger:{revision:'',funds:[],snapshots:[]},syncedAt:Date.now()
      }));
      localStorage.setItem('foliodash.google-session.v1',JSON.stringify({
        accessToken:'synthetic-reload-token',clientId,workbookId:workbook.id,
        validUntil:Date.now()+600000,scope:'https://www.googleapis.com/auth/drive.file'
      }));
      window.google = {accounts:{oauth2:{initTokenClient:()=>({requestAccessToken:()=>{
        window.signInAttempted = true;
      }})}}};
      const fetchLocal = window.fetch;
      window.fetch = async (url, options) => {
        if (!String(url).startsWith('https://sheets.googleapis.com/')) return fetchLocal(url,options);
        if (String(url).includes('/values/_FolioDash%20ledger')) {
          window.ledgerReads = (window.ledgerReads ?? 0) + 1;
          await new Promise(resolve => setTimeout(resolve, 800));
          window.ledgerAnswered = true;
          if (location.search.includes('offline')) throw new TypeError('Synthetic network failure');
          return Response.json({values:[['revision','type','payload','checksum']]});
        }
        if (String(url).includes('/values/' + encodeURIComponent("'${expenseTab}'!A:C"))) {
          await new Promise(resolve => setTimeout(resolve, 300));
          window.expenseAnswered = true;
          return Response.json({values:${JSON.stringify(expenseRows)}});
        }
        return Response.json({sheets:${JSON.stringify(workbookTabs)}});
      };
      window.syncNotices = [];
      new MutationObserver(() => {
        for (const node of document.querySelectorAll('.notice, .status-chip')) {
          if (/Checking Google|Checking your work-expense|Showing your saved device copy|Showing this device.s saved expense copy|Your saved copy is available/.test(node.textContent)) {
            window.syncNotices.push(node.textContent);
          }
        }
      }).observe(document,{subtree:true,childList:true,characterData:true});
    })()`,
  });
  for (const route of ["expenses", "import", "history"]) {
    await call("Page.navigate", {
      url: `${origin}/?signed-in=${route}#${route}`,
    });
    for (const type of ["navigate", "reload"]) {
      if (type === "reload") await call("Page.reload", { ignoreCache: true });
      await waitFor(
        async () =>
          (await evaluate(
            `performance.getEntriesByType('navigation')[0]?.type === '${type}' &&
              window.ledgerAnswered === true && window.expenseAnswered === true && document.querySelector('.topbar')?.dataset.source === 'connected'`,
          )) === true,
        `${route} ${type} with a remembered Google connection`,
      );
      assert.deepEqual(await evaluate("window.syncNotices"), [], `${route} ${type} stayed quiet before the check`);
      // Healthy syncing asks nothing of the person, so no status chip is drawn.
      assert.equal(await evaluate("document.querySelector('.topbar').dataset.source"), "connected");
      assert.equal(
        await evaluate("document.querySelector('.status-chip') === null"),
        true,
        `${route} ${type} shows no status`,
      );
      assert.equal(await evaluate("window.ledgerReads"), 1, `${route} ${type} checked the ledger once`);
      assert.equal(await evaluate("window.signInAttempted === true"), false, `${route} ${type} never opened sign-in`);
    }
  }
  await call("Page.navigate", { url: `${origin}/?offline#expenses` });
  await waitFor(
    async () =>
      (await evaluate(
        "document.querySelector('.status-chip')?.getAttribute('aria-label') === 'Google unavailable · device copy'",
      )) === true,
    "a failed check reports the device copy",
  );
  assert.deepEqual(await evaluate("window.syncNotices"), []);
  assert.equal(await evaluate("window.signInAttempted === true"), false);
});

// The report and the verdict wait for both sessions, so a later failure can never follow a printed pass.
const output = resolve("dist/reload-stability");
mkdirSync(output, { recursive: true });
writeFileSync(resolve(output, "report.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(`Reload stability passed: ${String(results.length)} cold opens and reloads with zero layout shifts.`);
console.log("Remembered Google reloads passed on mobile with synthetic delayed and unavailable responses.");
