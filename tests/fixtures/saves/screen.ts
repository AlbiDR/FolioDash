// What a person can do on a screen right now, for the tests that pin how each screen treats an uncertain save.

/** Two frames: one to render, one for the effects that follow it. */
export async function settle(): Promise<void> {
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}

function reachable(element: HTMLElement): boolean {
  return element.closest("[inert], [hidden], details:not([open])") === null && element.getClientRects().length > 0;
}

/**
 * The words on every button that can be pressed, in page order. A notice on its way out is inert, so it is not counted,
 * and neither is a row that opens a card's panel (`open-row` with `aria-controls`): it reads, it does not act, as the
 * disclosures it replaced were summaries and never buttons. An answer to a question in a track chooses and does not act.
 */
export function offers(host: HTMLElement): string[] {
  return [...host.querySelectorAll("button")]
    .filter(
      (button) =>
        !button.matches(":disabled, .open-row[aria-controls], fieldset .choice-track > button") && reachable(button),
    )
    .map((button) => (button.textContent || "").trim());
}

/** Opens every task of the page, as a person would to reach what is in it. */
export function openRows(host: HTMLElement): void {
  for (const row of host.querySelectorAll<HTMLDetailsElement>("details.tool-row")) row.open = true;
}

export async function press(host: HTMLElement, label: string): Promise<void> {
  const found = [...host.querySelectorAll("button")].find(
    (button) => !button.matches(":disabled") && reachable(button) && (button.textContent || "").trim() === label,
  );
  if (found === undefined) throw new Error(`No button "${label}". Offered: ${offers(host).join(" | ")}`);
  found.click();
  await settle();
}

/** Answers a routine day with "No", which shows what the statement comes to. */
export async function sayNothingMoved(host: HTMLElement): Promise<void> {
  const question = host.querySelector<HTMLElement>(".quick-decision");
  if (question === null) throw new Error(`No routine question. Offered: ${offers(host).join(" | ")}`);
  await press(question, "No");
}

/** Goes from the questions to what they come to, and saves it. */
export async function saveNothingMoved(host: HTMLElement): Promise<void> {
  await sayNothingMoved(host);
  await press(host, "Yes, save it");
}

/** Two presses in one turn of the event loop, so no render comes between them. */
export async function pressTwice(host: HTMLElement, label: string): Promise<void> {
  const found = [...host.querySelectorAll("button")].find((button) => (button.textContent || "").trim() === label);
  if (found === undefined) throw new Error(`No button "${label}". Offered: ${offers(host).join(" | ")}`);
  found.click();
  found.click();
  await settle();
}

export function field(host: HTMLElement, selector: string): HTMLInputElement {
  const found = host.querySelector<HTMLInputElement>(selector);
  if (found === null) throw new Error(`No field ${selector}`);
  return found;
}

export async function type(host: HTMLElement, selector: string, text: string): Promise<void> {
  const input = field(host, selector);
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
}

/** Answers a question of the shared track (`YesOrNo`, `RangeSelector`): the one whose name starts with `question`. */
export async function answerTo(host: HTMLElement, question: string, words: string): Promise<void> {
  const track = [...host.querySelectorAll<HTMLElement>("[role=group][aria-label]")].find(
    (group) => reachable(group) && (group.getAttribute("aria-label") ?? "").startsWith(question),
  );
  if (track === undefined) throw new Error(`No question "${question}"`);
  await press(track, words);
}

/** Presses the checkbox whose label holds `words`. */
export async function choose(host: HTMLElement, words: string): Promise<void> {
  const label = [...host.querySelectorAll("label")].find((item) => item.textContent.includes(words));
  const input = label?.querySelector("input");
  if (input === null || input === undefined) throw new Error(`No choice "${words}"`);
  input.click();
  await settle();
}

export async function chooseFile(
  host: HTMLElement,
  selector: string,
  text: string,
  name = "synthetic.json",
): Promise<void> {
  const transfer = new DataTransfer();
  transfer.items.add(new File([text], name, name.endsWith(".json") ? { type: "application/json" } : {}));
  const input = field(host, selector);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

/**
 * How an element is announced, in ARIA's words: a part that speaks through the shared regions carries its urgency in
 * `data-spoken` (urgent is spoken as an alert, polite as a status); anything else, by its role.
 */
function announcedAs(element: HTMLElement): string | null {
  const spoken = element.dataset["spoken"];
  if (spoken === "urgent") return "alert";
  if (spoken === "polite") return "status";
  return element.getAttribute("role");
}

/** The titles with their level, the words and the buttons inside `root` that can be read now, in page order. */
export function partsOf(root: HTMLElement): string[] {
  return [...root.querySelectorAll<HTMLElement>("h3, h4, p, li, label, button")].filter(reachable).map((part) => {
    const role = announcedAs(part);
    const words = `${part.tagName.toLowerCase()}${role === null ? "" : ` (${role})`}: ${(part.textContent || "").trim()}`;
    return part.matches(":disabled") ? `${words} (disabled)` : words;
  });
}

/**
 * Every notice a person can read now: its look and how it is announced, then its parts. A notice on its way out is
 * inert, so it is left out.
 */
export function notices(host: HTMLElement): string[][] {
  return [...host.querySelectorAll<HTMLElement>(".notice, .review-problem, .review-adjustments")]
    .filter(reachable)
    .map((notice) => [`${notice.className} (${announcedAs(notice) ?? "static"})`, ...partsOf(notice)]);
}
