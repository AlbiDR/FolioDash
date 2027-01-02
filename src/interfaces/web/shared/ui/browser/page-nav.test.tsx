import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../../../app/styles/content-and-notices.css";
import { userEvent } from "vitest/browser";
import { PageNav } from "../page-nav";
import { useFocusVisibility } from "../use-focus-visibility";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  document.documentElement.style.removeProperty("--header-clearance");
  window.scrollTo(0, 0);
});

/** A page with `above` pixels over the bar and enough under it to pin the bar. */
function show(above: number): HTMLElement {
  render(
    <main style={{ height: `${String(above + 4000)}px` }}>
      <div style={{ height: `${String(above)}px` }} />
      <PageNav items={[{ id: "one", label: "One" }]} />
    </main>,
    host,
  );
  const nav = host.querySelector<HTMLElement>(".page-nav");
  if (nav === null) throw new Error("no section bar");
  return nav;
}
const pinned = (nav: HTMLElement): string | undefined => nav.dataset["pinned"];

it("knows it is pinned when the page jumps from a bar cut by the bottom of the window", async () => {
  const nav = show(window.innerHeight - 10);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("false");
  });
  // Long enough for the observer's first answer: the jump must be news of its own.
  await new Promise((resolve) => setTimeout(resolve, 100));
  window.scrollTo(0, 2000);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
  window.scrollTo(0, 0);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("false");
  });
});

it("follows its line when the header's clearance is written after it", async () => {
  const nav = show(300);
  await new Promise((resolve) => setTimeout(resolve, 100));
  document.documentElement.style.setProperty("--header-clearance", "80px");
  await new Promise((resolve) => setTimeout(resolve, 100));
  window.scrollTo(0, 1000);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
});

it("notices when what stands above it moves it, with no scroll, no resize and the page as high as before", async () => {
  document.documentElement.style.setProperty("overflow-anchor", "none");
  const nav = show(300);
  window.scrollTo(0, 500);
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const above = nav.previousElementSibling;
  if (!(above instanceof HTMLElement)) throw new Error("nothing above the bar");
  above.style.height = "700px";
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("false");
  });
  above.style.height = "300px";
  await vi.waitFor(() => {
    expect(pinned(nav)).toBe("true");
  });
  document.documentElement.style.removeProperty("overflow-anchor");
});

it("glides to a section chosen with the keyboard, and lands at its start", async () => {
  const none = { current: null };
  function Page() {
    useFocusVisibility(none, none);
    return (
      <main style={{ height: "6000px" }}>
        <PageNav items={[{ id: "far", label: "Far" }]} />
        <h2 id="far" style={{ marginTop: "2400px" }}>
          Far
        </h2>
      </main>
    );
  }
  render(<Page />, host);
  const heading = document.querySelector("#far");
  host.querySelector("button")?.focus();
  const places = new Set<number>([Math.round(window.scrollY)]);
  // Every place the page is drawn at: a read on a timer misses the way on a busy machine.
  const passed = (): void => void places.add(Math.round(window.scrollY));
  window.addEventListener("scroll", passed);
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(
    () => {
      expect(heading?.getBoundingClientRect().top).toBeLessThan(200);
    },
    { interval: 16, timeout: 4000 },
  );
  window.removeEventListener("scroll", passed);
  expect(document.activeElement).toBe(heading);
  // More than its two ends: a busy runner draws few frames of the way.
  expect(places.size).toBeGreaterThan(2);
  const { top } = heading?.getBoundingClientRect() ?? { top: Number.NaN };
  expect(top).toBeLessThan(window.innerHeight / 3);
});

it("goes back to every section on the way up, sections side by side included, and keeps a pressed one", async () => {
  const items = ["verify", "organize", "storage"].map((id) => ({ id, label: id }));
  render(
    <section>
      <PageNav items={items} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: "1200px", marginTop: "600px" }}>
        <div class="card">
          <h2 id="verify">Verify</h2>
        </div>
        <div class="card">
          <h2 id="organize">Organize</h2>
        </div>
      </div>
      <div class="card" style={{ height: "3000px" }}>
        <h2 id="storage">Storage</h2>
      </div>
    </section>,
    host,
  );
  const current = (): string | null | undefined => host.querySelector("[aria-current]")?.textContent;
  const row = 600 - window.innerHeight / 2;
  for (const [place, name] of [
    [0, "verify"],
    [row + 400, "verify"],
    [row + 900, "organize"],
    [row + 1500, "storage"],
    [row + 900, "organize"],
    [row + 400, "verify"],
    [0, "verify"],
  ] as const) {
    window.scrollTo(0, Math.max(0, place));
    await expect.poll(current).toBe(name);
  }
  // Pressed, it stays while the page rests in the other's half of the row, until the page leaves that.
  host.querySelectorAll<HTMLButtonElement>(".page-nav-item")[1]?.click();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(current()).toBe("organize");
  window.scrollTo(0, row + 1500);
  await expect.poll(current).toBe("storage");
  window.scrollTo(0, row + 400);
  await expect.poll(current).toBe("verify");
});

it("keeps its section while the page trembles by a pixel on any place, and changes it once on the way through", async () => {
  render(
    <main>
      <PageNav
        items={[
          { id: "first", label: "First" },
          { id: "second", label: "Second" },
        ]}
      />
      <section id="first" style={{ height: "1500px" }} />
      <section id="second" style={{ height: "2500px" }} />
    </main>,
    host,
  );
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  const at = async (top: number): Promise<string | undefined> => {
    window.scrollTo(0, top);
    await frame();
    await frame();
    return host.querySelector(".page-nav-item[aria-current]")?.textContent;
  };
  await vi.waitFor(async () => {
    expect(await at(0)).toBe("First");
  });
  // The border is where the middle of the window meets the second section.
  const top = document.getElementById("second")?.getBoundingClientRect().top ?? 0;
  const border = Math.round(top + window.scrollY - window.innerHeight / 2);
  const seen: (string | undefined)[] = [];
  for (let step = -60; step <= 60; step += 6) {
    for (const tremble of [0, 1, 0, 1]) seen.push(await at(border + step + tremble));
  }
  expect(seen.filter((name, index) => index > 0 && name !== seen[index - 1])).toEqual(["Second"]);
});

it("keeps the mark on the section in sight while one far below waits for a window resize to end", async () => {
  render(
    <main>
      <PageNav
        items={[
          { id: "near", label: "Near" },
          { id: "far", label: "Far" },
        ]}
      />
      {/* The first section begins below the middle of the window, as on the Portfolio. */}
      <div style={{ height: "80vh" }} />
      <section style={{ height: "3000px" }}>
        <h2 id="near">Near</h2>
      </section>
      <div class="far-part" style={{ height: "3000px" }}>
        <section style={{ height: "3000px" }}>
          <h2 id="far">Far</h2>
        </section>
      </div>
    </main>,
    host,
  );
  const marked = (): string | null | undefined => host.querySelector(".page-nav [aria-current]")?.textContent;
  await vi.waitFor(() => {
    expect(marked()).toContain("Near");
  });
  const far = host.querySelector<HTMLElement>(".far-part");
  const inside = far?.querySelector("section");
  if (far === null || !inside) throw new Error("no part far below");
  far.setAttribute("data-waiting", "");
  inside.style.display = "none";
  window.dispatchEvent(new Event("resize"));
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(marked()).toContain("Near");
});
