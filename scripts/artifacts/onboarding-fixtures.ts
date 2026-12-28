import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createOnboardingFixtures, ONBOARDING_EXPECTED } from "../../tests/fixtures/onboarding-files";

const OUTPUT = "dist/acceptance/onboarding";

// Only generated synthetic files are written here. No financial input or Google access.
for (const [name, bytes] of await createOnboardingFixtures()) {
  const path = join(OUTPUT, name);
  mkdirSync(dirname(path), { recursive: true });
  // Put in place whole: another audit may be reading the same file.
  const aside = `${path}.${String(process.pid)}`;
  writeFileSync(aside, bytes);
  renameSync(aside, path);
  process.stdout.write(`Wrote synthetic fixture: ${path}\n`);
}
writeFileSync(join(OUTPUT, "expected-results.json"), `${JSON.stringify(ONBOARDING_EXPECTED, null, 2)}\n`);
process.stdout.write("Generated local acceptance files only. No Google calls or device transfers were made.\n");
