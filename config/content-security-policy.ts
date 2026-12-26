import { createHash } from "node:crypto";
import type { Plugin } from "vite";

/**
 * Where the app may load code from and send requests to, by directive. The browser refuses anything not named here.
 * Why each entry is here, and what a policy cannot stop: docs/operations/content-security-policy.md.
 */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  "default-src": ["'none'"],
  "script-src": ["'self'", "https://accounts.google.com/gsi/client"],
  "style-src": ["'self'"],
  "img-src": ["'self'", "data:"],
  "font-src": ["'self'"],
  "manifest-src": ["'self'"],
  "worker-src": ["'self'"],
  "connect-src": [
    "'self'",
    "https://sheets.googleapis.com/v4/",
    "https://www.googleapis.com/drive/v3/",
    "https://accounts.google.com/gsi/",
    "https://oauth2.googleapis.com/revoke",
  ],
  "frame-src": ["https://accounts.google.com/gsi/"],
  "base-uri": ["'none'"],
  "form-action": ["'none'"],
};

const CHARSET = /<meta charset="utf-8"\s*\/?>/u;

/** The text of every script written into the page itself, exactly as the browser will hash it. */
export function inlineScripts(html: string): string[] {
  return [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gu)].map((match) => match[1] ?? "");
}

/** The policy for a page: the addresses above, and the page's own inline scripts by fingerprint. */
export function contentSecurityPolicy(html: string): string {
  const hashes = inlineScripts(html).map(
    (script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`,
  );
  return Object.entries(ALLOWED)
    .map(([directive, sources]) => [directive, ...sources, ...(directive === "script-src" ? hashes : [])].join(" "))
    .join("; ");
}

/** Puts the policy right after the charset, before anything it has to govern. */
export function withContentSecurityPolicy(html: string): string {
  if (!CHARSET.test(html)) throw new Error("The page has no charset tag to place its Content Security Policy after.");
  return html.replace(
    CHARSET,
    (charset) =>
      `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(html)}" />`,
  );
}

/** Built pages only: the development server injects inline styles and a socket of its own. */
export function contentSecurityPolicyPlugin(): Plugin {
  return {
    name: "foliodash-content-security-policy",
    apply: "build",
    transformIndexHtml: { order: "post", handler: withContentSecurityPolicy },
  };
}
