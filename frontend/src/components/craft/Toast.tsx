"use client";
/* Toasts go through the app's one sonner <Toaster> (app/providers.tsx); this only gives them
 * the craft look. Every tone carries a title in words, not just a colour. */
import { toast as sonner } from "sonner";
import { cue } from "@/lib/feedback.ts";
import { cx } from "./cx.ts";
import { AlertGlyph, CheckGlyph, InfoGlyph } from "./glyphs.tsx";

export type ToastTone = "info" | "success" | "danger";

const GLYPH = { info: InfoGlyph, success: CheckGlyph, danger: AlertGlyph } as const;

export function ToastCard({ tone, title, body }: { tone: ToastTone; title: string; body?: string }) {
  const G = GLYPH[tone];
  return (
    <div className={cx("ct-toast", `ct-toast--${tone}`)}>
      <G className="ct-toast__glyph" />
      <div>
        <strong className="ct-toast__title">{title}</strong>
        {body ? <span>{body}</span> : null}
      </div>
    </div>
  );
}

export function toast(title: string, opts: { tone?: ToastTone; body?: string } = {}) {
  const tone = opts.tone ?? "info";
  if (tone === "success") cue("correct");
  return sonner.custom(() => <ToastCard tone={tone} title={title} body={opts.body} />);
}
