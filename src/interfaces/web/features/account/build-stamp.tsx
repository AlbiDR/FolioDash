import type { JSX } from "preact";

/** Which build of the app this page is running, so a stale page is never mistaken for the new one. */
export function BuildStamp(props: { readonly build: string }): JSX.Element {
  const [revision, builtAt] = props.build.split(" - ");
  return (
    <p class="footnote build-stamp">
      FolioDash build:{" "}
      {builtAt === undefined ? (
        props.build
      ) : (
        <>
          {revision} · <span class="build-time">{builtAt}</span>
        </>
      )}
    </p>
  );
}
