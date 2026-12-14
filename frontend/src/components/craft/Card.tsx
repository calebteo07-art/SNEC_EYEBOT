/* The one Card: a white surface with a line and a solid lip, never a grey blur shadow.
 * Group content inside with spacing and type; never put a Card inside a Card. */
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.ts";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  as?: "section" | "article" | "div" | "li";
  tone?: "raised" | "sunk";
  title?: ReactNode;
  /** Heading level for `title`; pick the one that fits the page outline. */
  headingLevel?: 2 | 3 | 4;
}

export function Card({ as: Tag = "section", tone = "raised", title, headingLevel = 2, className, children, ...rest }: CardProps) {
  const H = `h${headingLevel}` as const;
  return (
    <Tag className={cx("ct-card", tone === "sunk" && "ct-card--sunk", className)} {...rest}>
      {title ? <H className="ct-card__title">{title}</H> : null}
      {children}
    </Tag>
  );
}
