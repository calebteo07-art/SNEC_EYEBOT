"use client";
/* The toy key (docs/design-locks.md, Full arcade amendment): a one-hue face with a gloss on
 * its top half, a 3px ink outline and a solid lip it presses onto. Gold is the ONE primary
 * key on a screen, and `pulse` makes it bounce; blue is every other action; cream and danger
 * are for menus. Renders a link when given `href`. Every press plays a cue: the tap, unless the
 * key says its press earned another. */
import Link from "next/link";
import { forwardRef, type MouseEvent, type ReactNode } from "react";
import { cue, type Cue } from "@/lib/feedback.ts";
import { cx } from "@/components/craft/cx.ts";

export interface GameKeyProps {
  tone?: "blue" | "gold" | "cream" | "danger";
  size?: "md" | "lg";
  block?: boolean;
  /** The one primary key on the screen bounces. */
  pulse?: boolean;
  href?: string;
  disabled?: boolean;
  busy?: boolean;
  sound?: Cue;
  /** The key that sends a form, so Enter works in its fields. */
  submit?: boolean;
  className?: string;
  children: ReactNode;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  "aria-label"?: string;
  "aria-pressed"?: boolean;
  "data-testid"?: string;
  id?: string;
}

export const GameKey = forwardRef<HTMLElement, GameKeyProps>(function GameKey(
  { tone = "blue", size = "md", block, pulse, href, disabled, busy, sound = "tap", submit, className, children, onClick, ...rest },
  ref,
) {
  const cls = cx(
    "gm-key",
    tone !== "blue" && `gm-key--${tone}`,
    size === "lg" && "gm-key--lg",
    block && "gm-key--block",
    pulse && "gm-key--pulse",
    className,
  );
  const press = (e: MouseEvent<HTMLElement>) => {
    cue(sound);
    onClick?.(e);
  };
  const face = <span className="gm-key__face"><span className="gm-key__label">{children}</span></span>;
  if (href) {
    return (
      <Link ref={ref as React.Ref<HTMLAnchorElement>} href={href} className={cls} onClick={press} {...rest}>
        {face}
      </Link>
    );
  }
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type={submit ? "submit" : "button"}
      className={cls}
      disabled={disabled}
      aria-busy={busy || undefined}
      onClick={press}
      {...rest}
    >
      {face}
    </button>
  );
});
