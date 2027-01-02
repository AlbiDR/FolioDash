import type { ComponentProps, JSX, RefObject } from "preact";
import { CardHeader, type CardHeaderProps } from "./card-header";
import "./deep-card.css";

/** How a card is drawn. Left out, it is the ordinary card. */
export type CardLook =
  /** No surface: a block with a hairline above it. */
  | "plain"
  /** The one deep card of a screen, from ink to blue. It holds strata (stratum.tsx) and has no padding of its own. */
  | "deep";

const LOOK_CLASS: Readonly<Record<CardLook, string>> = { plain: "card-plain", deep: "card hero" };

type NoHeader = { readonly [Name in keyof CardHeaderProps]?: undefined };
type NoLabel = { readonly "aria-label"?: undefined };
type Landmark = { readonly as: "section" | "article" | "aside" };

/** A landmark is named, by its title or by words for a screen reader; a plain box is not. */
type Named =
  | ({ readonly as?: "div" | undefined } & NoLabel & (CardHeaderProps | NoHeader))
  | (Landmark & NoLabel & CardHeaderProps & { readonly titleId: string })
  | (Landmark & NoHeader & { readonly "aria-label": string });

/** What goes on the card's element as given. Its name, role and spoken words are not among them. */
type OwnAttributes = Omit<
  ComponentProps<"div">,
  "class" | "className" | "title" | "controls" | "ref" | "role" | "aria-label" | "aria-labelledby" | "aria-live"
>;

export type CardProps = OwnAttributes &
  Named & {
    readonly look?: CardLook | undefined;
    readonly class?: string | undefined;
    readonly ref?: RefObject<HTMLElement | null> | undefined;
  };

/**
 * A card: one group of a screen on its surface, with its title. It is the only file that draws one, and it adds no
 * element of its own around the title or the content. Where the card stands on the page is the screen's, through `class`.
 *
 * @catalogue Layout and navigation
 * @instead an element with the class `card`
 */
export function Card({
  as: Root = "div",
  look,
  class: own,
  ref,
  children,
  title,
  titleBeside,
  titleId,
  level,
  focusable,
  titleRef,
  titleClass,
  eyebrow,
  subtitle,
  spoken,
  quietAtFirst,
  state,
  controls,
  ...attributes
}: CardProps): JSX.Element {
  // Drawn as one element type for the types' sake; the tag is still the one asked for.
  const Element = Root as "div";
  const header = {
    titleBeside,
    titleId,
    level,
    focusable,
    titleRef,
    titleClass,
    eyebrow,
    subtitle,
    spoken,
    quietAtFirst,
    state,
  };
  return (
    <Element
      {...attributes}
      ref={ref as RefObject<never>}
      class={[look === undefined ? "card" : LOOK_CLASS[look], own].filter(Boolean).join(" ")}
      {...(Root !== "div" && title !== undefined && { "aria-labelledby": titleId })}
    >
      {title !== undefined && <CardHeader {...header} title={title} controls={controls} />}
      {children}
    </Element>
  );
}
