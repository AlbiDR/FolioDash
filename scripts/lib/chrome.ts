/**
 * How Playwright finds Chrome: the installed Chrome channel, or the executable named by CHROME_PATH. Setting the
 * variable must not fall back to Playwright's own bundled Chromium, which CI does not install.
 */
export function chromeLaunch(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): { channel: string } | { executablePath: string } {
  const path = environment["CHROME_PATH"];
  return path === undefined || path === "" ? { channel: "chrome" } : { executablePath: path };
}
