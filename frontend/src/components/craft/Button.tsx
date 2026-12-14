"use client";
/* The one Button (rule 10). Primary is the press-down toy key: a face that sinks onto a
 * solid edge. One primary per view; secondary, ghost and danger for the rest. Labels stay
 * on one line and ellipsise with a title (rule 5). Taps play the tap cue (sounds are on by default). */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cue } from "@/lib/feedback.ts";
import { cx } from "./cx.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  block?: boolean;
  /** A glyph before the label (decorative; the label carries the meaning). */
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", block, icon, className, children, type = "button", onClick, title, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "ct-btn",
        variant !== "primary" && `ct-btn--${variant}`,
        size !== "md" && `ct-btn--${size}`,
        block && "ct-btn--block",
        className,
      )}
      title={title ?? (typeof children === "string" ? children : undefined)}
      onClick={(e) => {
        cue("tap");
        onClick?.(e);
      }}
      {...rest}
    >
      <span className="ct-btn__face">
        {icon ? <span className="ct-btn__glyph">{icon}</span> : null}
        <span className="ct-label">{children}</span>
      </span>
    </button>
  );
});
