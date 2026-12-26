// The weekly dependency update as pure functions: which newer version a package may move to on its own, which moves
// are held for a person (a new major), and the record of those held moves. The entry (outdated.ts) gathers the
// versions and edits the files; this judges them. A major is never applied: it is listed, dated and kept visible
// (config/pending-majors.json) until someone moves to it.

export type Version = readonly [number, number, number];

/** `1.2.3` with an optional prefix; prereleases (`1.2.3-beta.1`) and anything else are null. */
export function parseStable(text: string): Version | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
  return match === null ? null : [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compare(left: Version, right: Version): number {
  for (let index = 0; index < 3; index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * What counts as a breaking step. From 1.0 on it is a new major; below 1.0 the minor is the breaking part (0.163 to
 * 0.164 may break), so that is what must stay equal for a move to be safe to apply on its own.
 */
const lineOf = (version: Version): string => (version[0] > 0 ? String(version[0]) : `0.${String(version[1])}`);

export interface Choice {
  /** The newest stable version on the same line as the current one, when it is newer. */
  readonly apply: string | null;
  /** The newest stable version overall, when it starts a new line. */
  readonly major: string | null;
}

/** Of every published version, the one to apply now and the new line (if any) held for a person. */
export function choose(current: string, published: readonly string[]): Choice {
  const have = parseStable(current);
  if (have === null) return { apply: null, major: null };
  let apply: Version | null = null;
  let newest: Version | null = null;
  for (const text of published) {
    const version = parseStable(text);
    if (version === null || compare(version, have) <= 0) continue;
    if (newest === null || compare(version, newest) > 0) newest = version;
    if (lineOf(version) === lineOf(have) && (apply === null || compare(version, apply) > 0)) apply = version;
  }
  const show = (version: Version): string => version.join(".");
  return {
    apply: apply === null ? null : show(apply),
    major: newest !== null && lineOf(newest) !== lineOf(have) ? show(newest) : null,
  };
}

/** A declared version as `^1.2.3`, `~1.2.3` or `1.2.3`: its prefix and number. Aliases, ranges and tags are null. */
export function splitSpec(spec: string): { readonly prefix: string; readonly version: string } | null {
  const match = /^([\^~]?)(\d+\.\d+\.\d+)$/.exec(spec.trim());
  return match === null ? null : { prefix: match[1] ?? "", version: match[2] ?? "" };
}

export interface PinnedAction {
  readonly repo: string;
  readonly sha: string;
  readonly version: string;
}

const USES = /uses:\s*([\w.-]+\/[\w.-]+)(?:\/[^@\s]+)?@([0-9a-f]{40})\s*#\s*(v?\d+\.\d+\.\d+)/g;

/** Every action pinned by commit with its release in the comment, as `uses: owner/repo@sha # v1.2.3`. */
export function pinnedActions(text: string): PinnedAction[] {
  return [...text.matchAll(USES)].map((match) => ({
    repo: match[1] ?? "",
    sha: match[2] ?? "",
    version: match[3] ?? "",
  }));
}

/** The text with one pinned action moved to a new commit and release. Other actions are left as they are. */
export function repinAction(text: string, from: PinnedAction, sha: string, version: string): string {
  return text.replace(USES, (whole, repo: string, current: string) =>
    repo === from.repo && current === from.sha ? whole.replace(current, sha).replace(from.version, version) : whole,
  );
}

export interface Pending {
  readonly name: string;
  readonly kind: "npm" | "action" | "node";
  readonly current: string;
  readonly latest: string;
  /** The first day this line was seen. It stays while the same line is still waiting. */
  readonly since: string;
}

export interface Seen {
  readonly name: string;
  readonly kind: Pending["kind"];
  readonly current: string;
  readonly latest: string;
}

/** The held majors after a run: new ones are dated today, a still-waiting one keeps its date, a resolved one is dropped. */
export function updatePending(previous: readonly Pending[], seen: readonly Seen[], today: string): Pending[] {
  return seen
    .map((entry) => {
      const known = previous.find((item) => item.name === entry.name && item.kind === entry.kind);
      const sameLine = known !== undefined && lineOfText(known.latest) === lineOfText(entry.latest);
      return { ...entry, since: sameLine ? known.since : today };
    })
    .sort((left, right) => left.kind.localeCompare(right.kind) || left.name.localeCompare(right.name));
}

function lineOfText(text: string): string {
  const version = parseStable(text);
  return version === null ? text : lineOf(version);
}

export function parsePending(text: string): Pending[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error("config/pending-majors.json must hold a list.");
  return (data as unknown[]).map((item) => {
    const entry = item as Partial<Pending>;
    const kinds = ["npm", "action", "node"];
    if (
      typeof entry.name !== "string" ||
      typeof entry.current !== "string" ||
      typeof entry.latest !== "string" ||
      typeof entry.since !== "string" ||
      !kinds.includes(entry.kind ?? "")
    )
      throw new Error("config/pending-majors.json has an entry that is not {name, kind, current, latest, since}.");
    return {
      name: entry.name,
      kind: entry.kind as Pending["kind"],
      current: entry.current,
      latest: entry.latest,
      since: entry.since,
    };
  });
}

export const renderPending = (pending: readonly Pending[]): string => `${JSON.stringify(pending, null, 2)}\n`;

/** Whole days from one ISO date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
}

export interface Applied {
  readonly name: string;
  readonly from: string;
  readonly to: string;
}

/** The run's report: what moved, what waits for a person and for how long, and what could not be checked. */
export function renderReport(
  applied: readonly Applied[],
  pending: readonly Pending[],
  notes: readonly string[],
  today: string,
  held: readonly string[] = [],
): string {
  const lines = ["## Dependency update", ""];
  lines.push(
    applied.length === 0 ? "Nothing to update within the current versions." : `Updated ${String(applied.length)}:`,
    ...applied.map((item) => `- ${item.name} ${item.from} to ${item.to}`),
    "",
  );
  if (pending.length > 0) {
    lines.push("Waiting for a person (a new major version, never applied automatically):", "");
    lines.push(
      ...pending.map(
        (item) =>
          `- ${item.name} (${item.kind}) ${item.current} to ${item.latest}, waiting ${String(daysBetween(item.since, today))} days since ${item.since}`,
      ),
      "",
    );
  }
  if (held.length > 0)
    lines.push(
      "Left for a person, because the weekly job may not change a workflow file:",
      ...held.map((item) => `- ${item}`),
      "",
    );
  if (notes.length > 0) lines.push("Could not be checked:", ...notes.map((note) => `- ${note}`), "");
  return lines.join("\n");
}

/** What the doctor shows an agent at the start of a session: the held majors, oldest first, or that none wait. */
export function pendingSummary(pending: readonly Pending[], today: string): string | null {
  if (pending.length === 0) return null;
  const oldest = [...pending].sort((left, right) => left.since.localeCompare(right.since));
  return `${String(pending.length)} major update(s) held for a person: ${oldest
    .map((item) => `${item.name} ${item.current} to ${item.latest} (${String(daysBetween(item.since, today))} days)`)
    .join("; ")}`;
}
