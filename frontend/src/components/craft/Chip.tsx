"use client";
/* The one Chip. Pass `pressed` to make it a toggle button; the selected state adds a check
 * glyph and aria-pressed, so it never relies on colour alone. Without onClick it is a label. */
import type { ReactNode } from "react";
import { cue } from "@/lib/feedback.ts";
import { cx } from "./cx.ts";
import { CheckGlyph } from "./glyphs.tsx";

export interface ChipProps {
  children: ReactNode;
  pressed?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Chip({ children, pressed, onClick, className }: ChipProps) {
  const label = <span className="ct-label">{children}</span>;
  if (!onClick) return <span className={cx("ct-chip", className)}>{label}</span>;
  return (
    <button
      type="button"
      className={cx("ct-chip", className)}
      aria-pressed={pressed ?? false}
      title={typeof children === "string" ? children : undefined}
      onClick={() => {
        cue("tap");
        onClick();
      }}
    >
      {pressed ? <CheckGlyph className="ct-chip__glyph" /> : null}
      {label}
    </button>
  );
}
