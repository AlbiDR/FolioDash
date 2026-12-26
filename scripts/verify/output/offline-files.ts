import { basename } from "node:path";
import { isListed } from "../../../config/pwa.ts";

export interface OfflineLists {
  readonly offline: readonly string[];
  readonly onlineOnly: readonly string[];
}

/**
 * The page without what only a link preview, a search engine or the installation reads: the social tags and the Google
 * verification tag. What is left is what a browser needs to show the app.
 */
const shownPart = (page: string): string => page.replace(/<meta\b[^>]*>/gu, "");

/**
 * What is wrong with the two lists of config/pwa.ts for this built site: a file in neither list or in both, an entry
 * that names nothing, or a file kept online only that something shown offline asks for. `readers` holds the text of
 * the page, the privacy page and every script and stylesheet, by path. The manifest is not a reader: its 512 pixel
 * icons are asked for only during installation, which needs a connection.
 */
export function offlineListProblems(
  built: readonly string[],
  lists: OfflineLists,
  readers: Readonly<Record<string, string>>,
): string[] {
  const problems: string[] = [];
  for (const file of built) {
    const saved = isListed(file, lists.offline);
    const online = isListed(file, lists.onlineOnly);
    if (saved && online) problems.push(`${file} is in both lists of config/pwa.ts`);
    if (!saved && !online)
      problems.push(
        `${file} is in neither list of config/pwa.ts: decide whether the app needs it without a connection`,
      );
    if (!online) continue;
    for (const [reader, text] of Object.entries(readers)) {
      const shown = reader.endsWith(".html") ? shownPart(text) : text;
      if (shown.includes(basename(file))) problems.push(`${reader} needs ${file}, which is not saved for offline use`);
    }
  }
  for (const entry of [...lists.offline, ...lists.onlineOnly])
    if (!built.some((file) => isListed(file, [entry])))
      problems.push(`config/pwa.ts lists ${entry}, which is not built`);
  return problems;
}
