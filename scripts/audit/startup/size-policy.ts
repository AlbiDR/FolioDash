// What the startup size report says, as pure functions. It informs and never blocks: growth that buys something is welcome,
// growth nobody noticed is not.

/** The size a person last accepted, in gzip kilobytes, with when and why. */
export interface AcceptedSize {
  readonly kilobytes: number;
  readonly since: string;
  readonly reason: string;
}

/** Growth worth a word: about 50 ms more on a slow phone line. */
export const NOTICEABLE_KILOBYTES = 10;

/** The scripts a page downloads before it can start: its own, and those it asks to preload. */
export function startupScripts(page: string): string[] {
  const tags = page.match(/<(?:script|link)\b[^>]*>/giu) ?? [];
  const files = tags.flatMap((tag) => {
    const script = /^<script\b/iu.test(tag) ? /\bsrc="([^"]+)"/iu.exec(tag)?.[1] : undefined;
    const preload = /\brel="modulepreload"/iu.test(tag) ? /\bhref="([^"]+)"/iu.exec(tag)?.[1] : undefined;
    return [script ?? preload ?? []].flat();
  });
  return [...new Set(files)];
}

export function sizeReport(
  kilobytes: number,
  accepted: AcceptedSize,
): { readonly text: string; readonly grown: boolean } {
  const difference = kilobytes - accepted.kilobytes;
  const now = `Startup scripts: ${kilobytes.toFixed(1)} KB compressed`;
  if (Math.abs(difference) < NOTICEABLE_KILOBYTES)
    return { text: `${now}, about the ${accepted.kilobytes.toFixed(1)} KB of ${accepted.since}.`, grown: false };
  const change = `${Math.abs(difference).toFixed(1)} KB ${difference > 0 ? "more" : "less"} than on ${accepted.since}`;
  return {
    text: `${now}, ${change}. Nothing is blocked. ${difference > 0 ? "If it is worth it" : "To measure from here"}, record it with its reason in config/startup-size.json.`,
    grown: difference > 0,
  };
}
