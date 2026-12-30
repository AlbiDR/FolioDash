import type {
  FundCoverage,
  PricePlace,
  PriceProblem,
  PriceRefusal,
} from "../../../../../applications/prices/price-model";
import type { AddKeyOutcome } from "../../../../../applications/session/session-model";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { type Message, notSignedIn } from "../connect-text";

/** Where a person gets their own free key. */
export const KEY_SERVICE = { name: "EODHD", href: "https://eodhd.com/register" } as const;
/** What a person may want to know before turning market prices on. */
export const PRICE_FACTS = [
  {
    about: "What you get",
    answer:
      "Your portfolio at the newest prices, and every trading day on your charts. Days without a published price stay estimated.",
  },
  { about: "What it costs", answer: `Nothing. A free ${KEY_SERVICE.name} key is enough.` },
  { about: `What ${KEY_SERVICE.name} sees`, answer: "Your key and which funds you hold, never how much." },
  { about: "Where your key is kept", answer: "In your own Google Drive. Turning prices off removes it." },
] as const;
export const FILE_NAME = "FolioDash market prices";

type On = Extract<PricePlace, { status: "on" }>;

const dayText = (date: IsoDate, month: "long" | "short", year: boolean): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month,
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
export const longDay = (date: IsoDate): string => dayText(date, "long", true);

/** The newest day any fund has a price for. */
export function latestPrice(funds: readonly FundCoverage[]): IsoDate | null {
  return funds.reduce<IsoDate | null>(
    (latest, { last }) => (last !== null && last > (latest ?? "") ? last : latest),
    null,
  );
}

/** What waits on the person: a key that brings nothing, or a file FolioDash does not recognize. */
export function needsPerson(place: PricePlace | undefined): boolean {
  if (place?.status !== "on") return false;
  return place.problem === "changed" || (place.problem === "silent" && latestPrice(place.funds) === null);
}

/** The quiet words of the row while it is closed. */
export function describeRow(place: PricePlace | undefined): string {
  if (place?.status !== "on") return "Fill the days between your statements";
  if (place.filling !== undefined) return "Collecting prices";
  const latest = latestPrice(place.funds);
  return latest === null ? "On, no prices yet" : `On · prices up to ${dayText(latest, "short", false)}`;
}

/** The one large line of the row while prices are on, and the quiet one above it. */
export function describeReach(place: On): { readonly small: string; readonly large: string } | null {
  if (place.filling !== undefined)
    return {
      small: "Collecting the last year",
      large: `${String(place.filling.done)} of ${countOf(place.filling.total, "fund")}`,
    };
  const latest = latestPrice(place.funds);
  return latest === null ? null : { small: "Prices up to", large: longDay(latest) };
}

/** How many of the funds held now have prices that agree with their statements. */
export function describeUsed(funds: readonly FundCoverage[]): string {
  return `${String(funds.filter(({ state }) => state === "used").length)} of ${countOf(funds.length, "fund")}`;
}

const REFUSED: Readonly<Record<PriceRefusal, string>> = {
  differs: "Its published prices are not the ones on your statements",
  missing: "No published prices were found for it",
  currency: "Its price is in a currency FolioDash cannot turn into euros",
};

export interface LeftOut {
  readonly title: string;
  /** One sentence for one fund, or one line for each of several. */
  readonly lines: readonly string[];
  readonly ending: string;
}

/** The funds whose published prices are not used, each with its own reason. The others go on without them. */
export function describeLeftOut(funds: readonly FundCoverage[]): LeftOut | null {
  const out = funds.flatMap(({ name, state }) =>
    state === "used" || state === "waiting" ? [] : [{ name, reason: REFUSED[state] }],
  );
  const [only] = out;
  if (only === undefined) return null;
  if (out.length === 1)
    return { title: `${only.name} is left out`, lines: [`${only.reason}.`], ending: "Its days stay estimated." };
  return {
    title: `${countOf(out.length, "fund")} are left out`,
    lines: out.map(({ name, reason }) => `${name}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.`),
    ending: "Their days stay estimated.",
  };
}

/** Funds with prices that no statement can confirm yet. */
export function describeWaiting(funds: readonly FundCoverage[]): string | null {
  const waiting = funds.filter(({ state, last }) => state === "waiting" && last !== null);
  const [only] = waiting;
  if (only === undefined) return null;
  return waiting.length === 1
    ? `${only.name} joins once one of its statements confirms its prices.`
    : `${countOf(waiting.length, "fund")} join once one of their statements confirms their prices.`;
}

/** The small line at the foot. A full day is no problem: it only says when the rest comes. */
export function describeNext(place: On): string {
  if (place.filling !== undefined)
    return "You can keep using FolioDash. If you close it, the rest arrives the next time you open it.";
  return place.problem === "limit"
    ? "Today's free requests are used up. The rest arrives tomorrow, or the next day you open FolioDash."
    : "FolioDash looks for new prices each day you open it, and again later while one is missing.";
}

export interface PriceTrouble {
  readonly title: string;
  readonly body: string;
  /** Another key can help. */
  readonly key: boolean;
}

/** Why prices stopped. Google does not say whether the key or the service is at fault, so neither does this. */
export function describeTrouble(problem: PriceProblem | undefined, some: boolean): PriceTrouble | null {
  const kept = some ? " The prices you have are kept." : "";
  switch (problem) {
    case undefined:
    case "limit":
      return null;
    case "silent":
      return {
        title: "No prices came back",
        body: `The key may be wrong, or ${KEY_SERVICE.name} may not be answering right now.${kept}`,
        key: true,
      };
    case "unreachable":
      return { title: "Google could not be reached", body: `The prices could not be updated.${kept}`, key: false };
    case "changed":
      return {
        title: "The prices file was changed",
        body: `FolioDash does not recognize something in "${FILE_NAME}" in your Google Drive, so it left the file as it is. Undo that change, or delete the file and add your key again.`,
        key: false,
      };
  }
}

export const NOT_A_KEY = `That does not look like a key. Copy it again from your ${KEY_SERVICE.name} account.`;

/** What came of adding a key, where the row itself does not already show it. */
export function describeAddKey(outcome: AddKeyOutcome): Message | null {
  switch (outcome.status) {
    case "on":
    case "superseded":
    case "not-a-key":
      return null;
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "failed": {
      // No price came: the row says so beside the ways on.
      if (outcome.problem === "silent") return null;
      const trouble = describeTrouble(outcome.problem, false);
      return trouble === null ? null : { good: false, title: trouble.title, body: trouble.body };
    }
  }
}

export const KEY_NOT_REMOVED: Message = {
  good: false,
  title: "Market prices are still on",
  body: "Google did not confirm that your key was removed. Try again shortly.",
};
