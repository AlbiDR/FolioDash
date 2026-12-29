import type { ComponentProps, JSX } from "preact";

/**
 * How far something is, as a filled part of a sunken track (shared/ui/motion/work.css). The fill grows to where it is and
 * never past what is known. It is a drawing only: whoever uses it says the same in words, or gives it a role and a name.
 *
 * @catalogue Messages and status
 * @instead a progress bar or a strip made by hand
 */
export function FillBar({
  from = 0,
  to,
  look = "work",
  class: own,
  style,
  ...attributes
}: Omit<ComponentProps<"div">, "class" | "style"> & {
  /** Where the filled part begins and ends, from 0 to 1. */
  readonly from?: number;
  readonly to: number;
  /** `work` is the bar of a running save. `strip` is a thin one in a list, in the color its `--series-color` gives. */
  readonly look?: "work" | "strip";
  readonly class?: string;
  readonly style?: Readonly<Record<string, string>>;
}): JSX.Element {
  const share = (value: number): string => `${String(Math.min(1, Math.max(0, value)) * 100)}%`;
  return (
    <div
      {...attributes}
      class={`fill-bar${own === undefined ? "" : ` ${own}`}`}
      data-look={look}
      style={{ ...style, "--start": share(from), "--completion": share(to - from) }}
    />
  );
}
