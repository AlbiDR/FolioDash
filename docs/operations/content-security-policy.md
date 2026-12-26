# Content Security Policy

What the built app may load and where it may send data, enforced by the browser. If a hostile script ever reached the page, it could load code only from this site and from Google's sign-in script, and send requests only to the addresses below. It is one layer of protection, not a complete one: see [Limits](#limits).

Status: **Built and checked on 2026-12-26 in Chrome, Playwright WebKit (Safari's engine) and Firefox, with Google's real sign-in script and a made-up client ID. A real sign-in on the deployed site, in Safari itself and on an Android phone, is not checked yet.**

## Where it is

| Piece             | Where                                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The list          | `config/content-security-policy.ts`. The build writes it into `index.html` as a `<meta>` tag, right after the charset, with the fingerprint of the page's one inline script (the theme). The development server has no policy, because it injects its own code                  |
| The privacy page  | A stricter tag written in `src/interfaces/web/public/privacy/index.html`: no script and no request at all                                                                                                                                                                       |
| The build check   | `scripts/verify/output/pwa.ts`: the tag is there, first, and matches the page. `tests/scripts/artifacts/content-security-policy.test.ts`: every Google address the adapters use is on the list                                                                                  |
| The browser check | `scripts/audit/browsers/content-security-probe.ts`, part of `npm run audit:cross-engine`: each engine lets the needed addresses through and refuses a foreign request, a foreign script and an unknown inline script. The same audit fails on any refusal the app itself causes |

## Why each address is allowed

| Allowed                                                                        | For                                                                                                                           |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| The app's own files                                                            | Scripts, styles, fonts, pictures, the manifest and the service worker                                                         |
| `data:` pictures                                                               | The icon shapes in the stylesheet                                                                                             |
| `https://accounts.google.com/gsi/client`                                       | Google's sign-in script, the one script that is not bundled                                                                   |
| `https://accounts.google.com/gsi/` (requests and frames)                       | What that script asks of Google. Google's guide asks for the whole folder, so that an update of theirs does not break sign-in |
| `https://oauth2.googleapis.com/revoke`                                         | Disconnecting. Google's guide does not list it; it was read from the script itself                                            |
| `https://sheets.googleapis.com/v4/` and `https://www.googleapis.com/drive/v3/` | Reading and saving the person's own spreadsheet                                                                               |

The sign-in window is a separate Google page, so this policy does not apply to it.

Google's script also adds a style for its own sign-in button. FolioDash does not use that button, so the style is refused on purpose. The browser console shows one message about it after connecting; it is harmless. Its fingerprint is not on the list because it changes whenever Google changes the script.

## Limits

- GitHub Pages cannot send response headers, so the policy is a tag in the page. A tag cannot stop another site from showing FolioDash in a frame (`frame-ancestors`), and this remains open.
- The policy limits requests, scripts and frames. It does not stop a script from sending the person to another page.
- Every site under `albidr.github.io` has the same origin, so "the app's own files" includes theirs, and they share its browser storage.
- The service worker runs outside the page's policy. It handles only the app's own files ([installable app](pwa.md)).

## When something new is needed

Add the narrowest address to `config/content-security-policy.ts`, give the reason in the table above, and add it to the browser check. Never add `'unsafe-inline'` or `'unsafe-eval'` to the scripts or a wildcard. In an audit, add styles with a constructed style sheet (`document.adoptedStyleSheets`): the policy refuses a `<style>` tag. Wait for something on a page with `untilTrue` (`scripts/lib/audit-timing.ts`): Playwright's `waitForFunction` needs `eval`, which the policy refuses too. Never switch the policy off in an audit (`bypassCSP`), or the audit stops testing the app people use.
