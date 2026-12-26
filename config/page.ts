import type { Plugin } from "vite";

/** The page without its comments and indentation, which only a reader of the source needs. */
export const tidyPage = (html: string): string => html.replace(/<!--[\s\S]*?-->/gu, "").replace(/^\s+/gmu, "");

/** Built pages only. It goes before the Content Security Policy, which carries the fingerprint of the page's script as it ships. */
export function tidyPagePlugin(): Plugin {
  return {
    name: "foliodash-tidy-page",
    apply: "build",
    transformIndexHtml: { order: "post", handler: tidyPage },
  };
}

/**
 * Writes which build this is into the page, where app/platform/build-label.ts reads it. In a script it would rename that
 * script and every script that loads it, so a release that changes no code would still be downloaded again.
 */
export function buildLabelPlugin(label: string): Plugin {
  return {
    name: "foliodash-build-label",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { name: "foliodash-build", content: label }, injectTo: "head" as const },
    ],
  };
}
