import { pageScript } from "../../lib/page-script.ts";

/** The converter as a script that leaves `__pageToSvg` on the page's window. */
export const converterScript = (): Promise<string> =>
  pageScript(new URL("./export-page.ts", import.meta.url), "__pageToSvg");
