/* Code-drawn glyphs for the craft components: chunky 2.5px round strokes on a 24 grid, so
 * they sit with Fredoka's rounded terminals. Decorative: every use has a text label beside
 * it, so they are aria-hidden (rule 14: words, not colour or icon alone). */
import type { SVGProps } from "react";

type GlyphProps = SVGProps<SVGSVGElement>;

function Glyph({ children, ...rest }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const CheckGlyph = (p: GlyphProps) => <Glyph {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Glyph>;
export const CrossGlyph = (p: GlyphProps) => <Glyph {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Glyph>;
export const AlertGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M12 3.5l9 16H3z" />
    <path d="M12 10v4" />
    <path d="M12 17.25h.01" />
  </Glyph>
);
export const InfoGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5" />
    <path d="M12 7.75h.01" />
  </Glyph>
);
export const SparkGlyph = (p: GlyphProps) => (
  /* A Lumen: a four-point star with soft arms, the reward mark. */
  <Glyph {...p}><path d="M12 3c.8 4.6 2.6 6.6 7 9-4.4 2.4-6.2 4.4-7 9-.8-4.6-2.6-6.6-7-9 4.4-2.4 6.2-4.4 7-9z" /></Glyph>
);
