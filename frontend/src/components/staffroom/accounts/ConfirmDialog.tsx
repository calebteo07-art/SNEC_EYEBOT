"use client";
/* The confirm before a grant of admin or a removal: a native <dialog> opened with showModal(),
   so it sits in the top layer, the page behind it is inert, and Esc closes it for free. Focus
   starts on the safe button. When it closes, the browser hands focus back to whatever had it
   before (the row's ⋯ button, or the form's submit); onClosed tells the caller whether the
   person confirmed, for the one case where that element is gone (a removed row).

   Mount it to open it; it reports its own closing. No cleanup closes it on unmount, because
   React's development double-mount would then close a dialog that is meant to stay open. */
import { useEffect, useId, useRef, type ReactNode } from "react";

export function ConfirmDialog({ title, children, cancelLabel, confirm, danger = false, onConfirm, onClosed, testid }: {
  title: string;
  children: ReactNode;
  cancelLabel: string;
  /** The confirm button's content. A name in it goes inside a data-ct-answer span. */
  confirm: ReactNode;
  danger?: boolean;
  onConfirm: () => void;
  onClosed: (confirmed: boolean) => void;
  testid: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      safe.current?.focus();
    }
  }, []);

  return (
    <dialog
      ref={ref}
      className="sr-acc-dlg"
      aria-labelledby={titleId}
      onClose={() => onClosed(confirmed.current)}
      // A click on the backdrop lands on the <dialog> itself (its content fills it): close.
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      data-testid={testid}
    >
      <div className="sr-acc-dlg-in">
        <h2 id={titleId}>{title}</h2>
        {children}
        <div className="sr-acc-acts">
          <button ref={safe} type="button" className="sr-btn" onClick={() => ref.current?.close()} data-testid="sr-accounts-cancel">
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`sr-btn sr-acc-go ${danger ? "sr-btn--danger" : "sr-btn--primary"}`}
            onClick={() => { confirmed.current = true; onConfirm(); ref.current?.close(); }}
            data-testid="sr-accounts-confirm"
          >
            {confirm}
          </button>
        </div>
      </div>
    </dialog>
  );
}
