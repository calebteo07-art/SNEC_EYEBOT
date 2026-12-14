/* ProgressBar and ProgressRing. The bar's fill scales on the compositor; both always say
 * the number in words (rule 14), so colour is never the only signal. */
import type { CSSProperties } from "react";
import { cx } from "./cx.ts";

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function ProgressBar({
  label, value, max = 1, valueText, tone = "brand",
}: { label: string; value: number; max?: number; valueText?: string; tone?: "brand" | "lumen" | "success" }) {
  const f = clamp01(value / max);
  return (
    <div className={cx("ct-progress", tone !== "brand" && `ct-progress--${tone}`)}>
      <div className="ct-progress__head">
        <span className="ct-label">{label}</span>
        <span className="ct-progress__value">{valueText ?? `${Math.round(f * 100)}%`}</span>
      </div>
      <div
        className="ct-progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
      >
        {/* The fraction is the one per-instance value: a custom property, styled in craft.css. */}
        <div className="ct-progress__fill" style={{ "--ct-fill": f } as CSSProperties} />
      </div>
    </div>
  );
}

export function ProgressRing({
  label, value, max = 1, size = 72, valueText,
}: { label: string; value: number; max?: number; size?: number; valueText?: string }) {
  const f = clamp01(value / max);
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ct-ring" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={valueText}>
      <svg width={size} height={size} aria-hidden="true">
        <circle className="ct-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle className="ct-ring__fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - f)} />
      </svg>
      <span className="ct-ring__label">{valueText ?? `${Math.round(f * 100)}%`}</span>
    </div>
  );
}
