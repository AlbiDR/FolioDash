// Which checks a change needs while it is being made. The full set runs once, alongside the push (AGENTS.md).

/** An npm script and the arguments passed to it after `--`. */
export type Check = readonly [script: string, ...args: string[]];

export interface Plan {
  readonly checks: readonly Check[];
  /** The checks open the built app, so it is built first. */
  readonly build: boolean;
  /** What this quick run leaves to the full set. */
  readonly notes: readonly string[];
}

/** The rendered journeys of each part of the app. A journey that crosses parts is listed under each. */
const JOURNEYS: readonly (readonly [part: RegExp, checks: readonly Check[]])[] = [
  [
    /^src\/(?:interfaces\/web\/features|applications)\/import\//,
    [
      ["audit:unfinished-import"],
      ["audit:sale-closure"],
      ["audit:quick-import"],
      ["audit:interactions", "records"],
      ["audit:interactions", "phone"],
    ],
  ],
  [
    /^src\/interfaces\/web\/features\/expenses\//,
    [["audit:expense-recovery"], ["audit:expense-restore"], ["audit:interactions", "records"]],
  ],
  [/^src\/interfaces\/web\/features\/account\//, [["audit:account-outcomes"]]],
  [/^src\/interfaces\/web\/features\/checkpoints\//, [["audit:checkpoints"]]],
  [/^src\/interfaces\/web\/features\/(?:history|activity)\//, [["audit:interactions", "records"]]],
  [
    /^src\/interfaces\/web\/features\/overview\//,
    [["audit:overview-signals"], ["audit:portfolio-polish"], ["audit:interactions", "portfolio"]],
  ],
];

const TEST = /\.test\.tsx?$/;
/** Parts of the app that every screen uses. */
const EVERYWHERE = /^src\/(?:core|adapters|applications\/(?!import\/)|interfaces\/web\/(?!features\/))/;

/**
 * @param changed the files that differ from the last commit
 * @param scripts package.json's scripts, to run an audit whose own file changed
 */
export function checksFor(changed: readonly string[], scripts: Readonly<Record<string, string>>): Plan {
  const code = changed.filter((file) => !TEST.test(file));
  const rendered: Check[] = [];
  for (const [part, checks] of JOURNEYS) if (code.some((file) => part.test(file))) rendered.push(...checks);
  for (const [name, command] of Object.entries(scripts))
    // The lane runner is the full set itself.
    if (
      name.startsWith("audit:") &&
      name !== "audit:rendered" &&
      code.some((file) => command.split(/\s+/).includes(file))
    )
      rendered.push([name]);
  const whole = new Set(rendered.filter((check) => check.length === 1).map(([script]) => script));
  const unique = new Map(
    rendered
      .filter((check) => check.length === 1 || !whole.has(check[0]))
      .map((check) => [check.join(" "), check] as const),
  );
  const notes: string[] = [];
  if (code.some((file) => EVERYWHERE.test(file)))
    notes.push("Code every screen uses has changed: the rendered audits of the other screens wait for the full set.");
  if (code.some((file) => file.startsWith("scripts/lib/")))
    notes.push("A helper of the audits has changed: the audits that use it wait for the full set.");
  if (changed.some((file) => file.startsWith("design/")))
    notes.push("design/ has changed: once it is finished, run npm run build:design and npm run audit:design.");
  return { checks: [...unique.values()], build: unique.size > 0, notes };
}
