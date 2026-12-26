import { expect, it } from "vitest";
import { UNKNOWN_BUILD, buildLabelOf } from "./build-label";
import { commitUrl, describeBuild } from "./update-notice";

/** A page whose build tag holds `content`, or that has no such tag. */
const page = (content?: string): Parameters<typeof buildLabelOf>[0] => ({
  querySelector: (selector) =>
    content !== undefined && selector === 'meta[name="foliodash-build"]' ? { getAttribute: () => content } : null,
});

it("reads the label as the build wrote it", () => {
  const label = "b2bff6a-dirty - built 2026-12-19 01:57 UTC";
  expect(buildLabelOf(page(label))).toBe(label);
  expect(buildLabelOf(page("oracle"))).toBe("oracle");
});

it("says that the build is unknown when the page has no label, and leads to no commit", () => {
  for (const without of [page(), page(""), page("  ")]) expect(buildLabelOf(without)).toBe(UNKNOWN_BUILD);
  expect(commitUrl(describeBuild(UNKNOWN_BUILD).revision)).toBeNull();
});
