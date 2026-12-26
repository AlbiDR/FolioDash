import type { JSX } from "preact";

/** Which build of the app this page is running, so a stale page is never mistaken for the new one. Its revision leads to its commit. */
export function BuildStamp(props: {
  readonly build: string;
  /** The commit's page, or null when the build names none. */
  readonly commit: string | null;
}): JSX.Element {
  const [revision, builtAt] = props.build.split(" - ");
  return (
    <p class="footnote build-stamp">
      FolioDash build:{" "}
      {builtAt === undefined ? (
        props.build
      ) : (
        <>
          {props.commit === null ? (
            revision
          ) : (
            <a href={props.commit} target="_blank" rel="noopener noreferrer">
              {revision}
            </a>
          )}{" "}
          · <span class="build-time">{builtAt}</span>
        </>
      )}
    </p>
  );
}
