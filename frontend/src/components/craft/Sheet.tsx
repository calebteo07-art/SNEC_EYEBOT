"use client";
/* The one Modal/Sheet, on a native <dialog>: showModal() gives the focus trap, Esc, the
 * inert page behind and the top layer (no z-index race with legacy overlays). `variant`
 * "sheet" docks to the bottom edge on a coarse pointer. Close returns focus to the opener. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx.ts";
import { CrossGlyph } from "./glyphs.tsx";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Buttons for the footer; at most one primary. */
  actions?: ReactNode;
  variant?: "modal" | "sheet";
}

export function Sheet({ open, onClose, title, children, actions, variant = "modal" }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={cx("ct-sheet", variant === "sheet" && "ct-sheet--sheet")}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // a click on the backdrop
      }}
    >
      <div className="ct-sheet__head">
        <h2 className="ct-sheet__title" id={titleId}>{title}</h2>
        <button type="button" className="ct-sheet__close" aria-label="Close" onClick={onClose}>
          <CrossGlyph />
        </button>
      </div>
      <div className="ct-sheet__body">{children}</div>
      {actions ? <div className="ct-sheet__actions">{actions}</div> : null}
    </dialog>
  );
}
