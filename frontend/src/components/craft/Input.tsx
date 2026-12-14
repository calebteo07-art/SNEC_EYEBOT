"use client";
/* Input and OtpField. A visible label is required (no placeholder-as-label); the error says
 * what went wrong and how to fix it, with a glyph AND words. */
import { forwardRef, useId, type InputHTMLAttributes } from "react";
import { cx } from "./cx.ts";
import { AlertGlyph } from "./glyphs.tsx";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, className, ...rest }, ref) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="ct-field">
      <label className="ct-field__label" htmlFor={id}>{label}</label>
      {hint ? <span className="ct-field__hint" id={`${id}-hint`}>{hint}</span> : null}
      <input
        ref={ref}
        id={id}
        className={cx("ct-input", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        {...rest}
      />
      {error ? (
        <span className="ct-field__error" id={`${id}-error`}>
          <AlertGlyph width={18} height={18} />
          {error}
        </span>
      ) : null}
    </div>
  );
});

/** A one-time code: one field (so paste and SMS autofill work), mono with slashed zeros. */
export const OtpField = forwardRef<HTMLInputElement, Omit<InputProps, "inputMode" | "autoComplete"> & { length?: number }>(
  function OtpField({ length = 6, className, ...rest }, ref) {
    return (
      <Input
        ref={ref}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`[0-9]{${length}}`}
        maxLength={length}
        spellCheck={false}
        className={cx("ct-otp", className)}
        {...rest}
      />
    );
  },
);
