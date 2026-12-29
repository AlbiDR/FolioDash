// Checks that the built site is installable: a valid manifest, real icons of the declared
// sizes, a service worker that saves every file the app needs offline, by its digest, and a page that links the manifest.
// It runs after the build. It proves the files are right; whether a browser offers the
// install prompt still has to be seen on a real device.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { contentSecurityPolicy } from "../../../config/content-security-policy.ts";
import { OFFLINE_FILES, ONLINE_ONLY_FILES, digestOf, isListed, siteFiles } from "../../../config/pwa.ts";
import { pngContent } from "../../artifacts/png-content.ts";
import { offlineListProblems } from "./offline-files.ts";

const PUBLIC = "src/interfaces/web/public";
const DIST = "dist/web";

const failures: string[] = [];
const check = (condition: boolean, message: string): void => {
  if (!condition) failures.push(message);
};

interface Icon {
  readonly src?: unknown;
  readonly sizes?: unknown;
  readonly type?: unknown;
  readonly purpose?: unknown;
}
interface Manifest {
  readonly name?: unknown;
  readonly short_name?: unknown;
  readonly start_url?: unknown;
  readonly scope?: unknown;
  readonly id?: unknown;
  readonly display?: unknown;
  readonly theme_color?: unknown;
  readonly background_color?: unknown;
  readonly icons?: unknown;
}

function pngSize(path: string): string | null {
  const bytes = readFileSync(path);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || signature.some((value, index) => bytes[index] !== value)) return null;
  return `${String(bytes.readUInt32BE(16))}x${String(bytes.readUInt32BE(20))}`;
}

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

// The artwork and PNG tests run in `npm test`; here the icons are only checked against their source.
execFileSync(process.execPath, ["scripts/artifacts/icons.ts", "--check"], { stdio: "inherit" });

const manifest = JSON.parse(readFileSync(`${PUBLIC}/manifest.webmanifest`, "utf8")) as Manifest;
for (const field of ["name", "short_name", "start_url", "scope", "id"] as const) {
  check(typeof manifest[field] === "string" && manifest[field] !== "", `the manifest has no ${field}`);
}
// Relative values keep the app working from a sub-folder such as a GitHub Pages project site.
check(
  manifest.start_url === "./" && manifest.scope === "./",
  "start_url and scope must be ./ so the app works under a sub-folder",
);
check(manifest.display === "standalone", "display must be standalone for the app to open without browser chrome");
for (const field of ["theme_color", "background_color"] as const) {
  check(
    typeof manifest[field] === "string" && /^#[0-9a-f]{6}$/iu.test(manifest[field]),
    `${field} must be a six-digit hex colour`,
  );
}

const icons = Array.isArray(manifest.icons) ? (manifest.icons as Icon[]) : [];
for (const icon of icons) {
  const src = typeof icon.src === "string" ? icon.src : "";
  const file = `${PUBLIC}/${src}`;
  if (!existsSync(file)) {
    failures.push(`the icon ${src} does not exist`);
    continue;
  }
  check(icon.type === "image/png", `the icon ${src} must declare type image/png`);
  check(pngSize(file) === icon.sizes, `the icon ${src} is not ${String(icon.sizes)}`);
}
const has = (size: string, purpose: string): boolean =>
  icons.some((icon) => icon.sizes === size && icon.purpose === purpose);
check(has("192x192", "any") && has("512x512", "any"), "the manifest needs 192 and 512 pixel icons");
check(
  has("192x192", "maskable") && has("512x512", "maskable"),
  "the manifest needs 192 and 512 pixel maskable icons so Android can shape it",
);
check(pngSize(`${PUBLIC}/icons/favicon-48.png`) === "48x48", "the PNG favicon must be 48x48");
check(pngSize(`${PUBLIC}/icons/apple-touch-icon.png`) === "180x180", "the Apple touch icon must be 180x180");

if (!existsSync(`${DIST}/sw.js`)) {
  failures.push("the build has no sw.js: run the build first");
} else {
  const worker = readFileSync(`${DIST}/sw.js`, "utf8");
  const built = siteFiles(DIST);
  // Only what is itself shown offline can need another file offline.
  const readers = Object.fromEntries(
    built
      .filter((file) => isListed(file, OFFLINE_FILES) && /\.(?:html|js|css)$/u.test(file))
      .map((file) => [file, readFileSync(join(DIST, file), "utf8")]),
  );
  failures.push(...offlineListProblems(built, { offline: OFFLINE_FILES, onlineOnly: ONLINE_ONLY_FILES }, readers));
  for (const file of built) {
    const entry = `"${file === "index.html" ? "./" : file}":"`;
    if (isListed(file, OFFLINE_FILES))
      check(
        worker.includes(`${entry}${digestOf(readFileSync(join(DIST, file)))}"`),
        `the service worker does not hold the digest of ${file}`,
      );
    else check(!worker.includes(entry), `the service worker saves ${file}, which is not for offline use`);
  }
  for (const file of built.filter((name) => name.endsWith(".js"))) {
    const source = readFileSync(join(DIST, file), "utf8");
    check(
      !source.includes("foliodash-synthetic-acceptance") &&
        !source.includes("foliodash.synthetic-acceptance.ledger.v1"),
      `the production asset ${file} contains synthetic acceptance configuration`,
    );
  }
  check(
    !/googleapis|accounts\.google/u.test(worker),
    "the service worker must not mention Google: it never handles those requests",
  );
  const page = readFileSync(`${DIST}/index.html`, "utf8");
  check(
    (page.match(/name="theme-color"/gu) ?? []).length === 1,
    "the page needs one theme-color tag for Android Chrome",
  );
  // The policy must govern everything after it, and match the page it ships in: a changed inline script would be refused.
  const policyTag = /<meta http-equiv="Content-Security-Policy" content="([^"]*)" \/>/u.exec(page);
  check(policyTag?.[1] === contentSecurityPolicy(page), "the page's Content Security Policy is missing or out of date");
  check(
    policyTag !== null && policyTag.index < page.search(/<(?:script|link|style)\b/u),
    "the Content Security Policy must come before every script, style and link",
  );
  check(
    (page.match(/<meta name="foliodash-build" content="[^"]+"/gu) ?? []).length === 1,
    "the page must say once which build it is",
  );
  check(page.includes("icons/favicon-48.png"), "the page must link the PNG favicon fallback");
  check(/rel="manifest"/u.test(page), "the page does not link the manifest");
  check(/rel="apple-touch-icon"/u.test(page), "the page does not link the Apple touch icon");
  // Link crawlers read the initial HTML without running the app or signing in.
  const site = "https://albidr.github.io/FolioDash/";
  const socialImage = `${site}social/preview.png`;
  const meta = (key: string): string | undefined => {
    const tags = [...page.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"\s*\/?>/gu)].filter(
      (match) => match[1] === key,
    );
    check(tags.length === 1, `expected one static ${key} tag`);
    return tags[0]?.[2];
  };
  check(page.includes(`<link rel="canonical" href="${site}"`), "the page needs the public app canonical URL");
  check(meta("og:type") === "website", "social previews must describe the public application");
  check(
    meta("og:site_name") === "FolioDash" && meta("og:title") === "FolioDash",
    "social previews need the product name",
  );
  check(meta("og:url") === site, "social previews must point to the public app, without account or route parameters");
  check(
    meta("og:image") === socialImage && meta("twitter:image") === socialImage,
    "social cards need the absolute public PNG URL including the Pages subpath",
  );
  check(meta("og:image:type") === "image/png", "social cards must declare their image type");
  check(
    meta("og:image:width") === "1200" && meta("og:image:height") === "630",
    "social card dimensions must match the artwork",
  );
  check(
    meta("twitter:card") === "summary_large_image" && meta("twitter:title") === "FolioDash",
    "social cards must request the large product preview",
  );
  for (const key of ["og:description", "og:image:alt", "twitter:description", "twitter:image:alt"])
    check((meta(key)?.length ?? 0) > 0, `social cards need ${key}`);
  check(pngSize(`${DIST}/social/preview.png`) === "1200x630", "the built social banner must be a 1200x630 PNG");
  // The privacy policy is a standalone page Google's consent screen links to. It must ship, stay static
  // (the policy says there is no tracking), carry the public contact and be reachable from the app.
  if (!existsSync(`${DIST}/privacy/index.html`)) {
    failures.push("the build has no privacy/index.html");
  } else {
    const policy = readFileSync(`${DIST}/privacy/index.html`, "utf8");
    check(!/<script/iu.test(policy), "the privacy page must contain no script");
    check(
      /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/u.exec(policy)?.[1] ===
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'",
      "the privacy page needs its own Content Security Policy: no script and no request",
    );
    check(
      policy.includes('<link rel="canonical" href="https://albidr.github.io/FolioDash/privacy/"'),
      "the privacy page needs its public canonical URL",
    );
    check(policy.includes("aalbi97+foliodash@gmail.com"), "the privacy page must carry the public contact");
    check(policy.includes('href="../"'), "the privacy page must link back to the app with a relative link");
    check(
      !/https?:\/\/(?!albidr\.github\.io|policies\.google\.com|developers\.google\.com|myaccount\.google\.com|docs\.github\.com|github\.com|eodhd\.com)/u.test(
        policy.replace(/<link[^>]*>/gu, ""),
      ),
      "the privacy page links an unexpected site",
    );
    const linked = filesUnder(DIST)
      .filter((file) => file.endsWith(".js") && file !== `${DIST}/sw.js`)
      .some((file) => readFileSync(file, "utf8").includes("./privacy/"));
    check(linked, "no app script links to the privacy page");
  }
  pngContent(readFileSync(`${DIST}/social/preview.png`));
}

if (failures.length > 0) {
  process.stderr.write(`PWA check failed:\n${failures.map((entry) => `- ${entry}`).join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `PWA check passed (${String(icons.length)} manifest icons, service worker saves the files for offline use).\n`,
  );
}
