/* The one Badge: a short status in words, or a count in the slashed-zero mono. */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { AlertGlyph, CheckGlyph, SparkGlyph } from "./glyphs.tsx";

export type BadgeTone = "brand" | "success" | "warning" | "danger" | "lumen";

const GLYPH: Partial<Record<BadgeTone, typeof CheckGlyph>> = {
  success: CheckGlyph,
  warning: AlertGlyph,
  danger: AlertGlyph,
  lumen: SparkGlyph,
};

export function Badge({ tone = "brand", count, children }: { tone?: BadgeTone; count?: boolean; children: ReactNode }) {
  const G = GLYPH[tone];
  return (
    <span className={cx("ct-badge", tone !== "brand" && `ct-badge--${tone}`, count && "ct-badge--count")}>
      {G ? <G className="ct-badge__glyph" /> : null}
      {children}
    </span>
  );
}
