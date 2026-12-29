/* The password card, for a new student's forced first step and for a change from the account menu
 * (docs/design-locks.md, "Bring it into focus"): a cream plate before the bay's round door.
 * A native <dialog>, like craft/Sheet.tsx: showModal() gives the focus trap and the inert page
 * behind, which the forced step needs, since nothing behind it may be reached until it is done.
 * Fetched when it opens (PasswordCard.tsx), so it brings its own rules with it. */
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff } from "lucide-react";
import { AlertGlyph, CrossGlyph } from "@/components/craft/glyphs.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { useAuth } from "./AuthContext";
import { errorDetail } from "@/lib/errorDetail";
import "@/styles/password.css";

interface Props {
  forced?: boolean;
  onClose?: () => void;
  onSuccess: () => void;
}

export function ChangePasswordModal({ forced = false, onClose, onSuccess }: Props) {
  const { setMustChangePassword } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const uid = useId();

  const open = () => {
    const d = dialog.current;
    if (!d?.isConnected || d.open) return;
    d.showModal();
    firstField.current?.focus();
  };
  /* An effect, not a layout effect: the account sheet that opened this closes in the same commit and
     hands focus back to its own opener first, which is then where this one returns it. */
  useEffect(open, []);
  // Closed while still in the page, so the browser gives focus back.
  useLayoutEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (next.length < 8) { setError("New password must be at least 8 characters."); return; }
    if (next !== confirm)  { setError("Passwords do not match."); return; }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      if (res.status === 401) { setError("Current password is incorrect."); return; }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(errorDetail(d));
        return;
      }
      setMustChangePassword(false);
      onSuccess();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fields = [
    ...(!forced ? [{ label: "Current password",       val: current, set: setCurrent, show: showCurrent, toggle: () => setShowCurrent(v => !v) }] : []),
    { label: "New password (min 8 chars)", val: next,    set: setNext,    show: showNext,    toggle: () => setShowNext(v => !v) },
    { label: "Confirm new password",       val: confirm, set: setConfirm, show: showConfirm, toggle: () => setShowConfirm(v => !v) },
  ];

  const overlay = (
    <dialog
      ref={dialog}
      className="pw gm-layer"
      aria-labelledby={`${uid}-title`}
      aria-describedby={forced ? `${uid}-why` : undefined}
      onClick={(e) => { if (!forced && e.target === e.currentTarget) onClose?.(); }}
      onCancel={(e) => { e.preventDefault(); if (!forced) onClose?.(); }}
      // Esc can close a dialog whatever `cancel` said. `closedby` stops that for the forced one; a
      // browser without it opens the card again. A close event that arrives after that is old news.
      onClose={() => { if (forced) open(); else if (!dialog.current?.open) onClose?.(); }}
      {...(forced ? { closedby: "none" } : null)}
    >
      <div className="pw-card" data-testid="password-card">
        <h2 id={`${uid}-title`} className="gm-ribbon">{forced ? "Set your password" : "Change password"}</h2>
        {forced ? (
          <p className="pw-why" id={`${uid}-why`}>Your account requires a password change before you can continue.</p>
        ) : onClose ? (
          <button type="button" className="pw-close" onClick={onClose} aria-label="Close"><CrossGlyph width={24} height={24} /></button>
        ) : null}

        <form onSubmit={handleSubmit}>
          {fields.map(({ label, val, set, show, toggle }, i) => (
            <div className="ct-field" key={label}>
              <label className="ct-field__label" htmlFor={`${uid}-${i}`}>{label}</label>
              <div className="pw-in">
                <input
                  id={`${uid}-${i}`}
                  ref={i === 0 ? firstField : undefined}
                  type={show ? "text" : "password"}
                  value={val}
                  onChange={(e) => set(e.target.value)}
                  className="ct-input"
                  placeholder="••••••••"
                />
                <button type="button" onClick={toggle} className="pw-eye" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff size={24} aria-hidden="true" /> : <Eye size={24} aria-hidden="true" />}
                </button>
              </div>
            </div>
          ))}

          {error ? <p className="ct-field__error" role="alert"><AlertGlyph width={22} height={22} />{error}</p> : null}

          <GameKey submit block tone="gold" size="lg" disabled={submitting} busy={submitting}>
            {submitting ? "Updating…" : "Update password"}
          </GameKey>
        </form>
      </div>
    </dialog>
  );

  // Portal to <body> so a transformed ancestor on the page can't trap the
  // position:fixed overlay and let it scroll with the content.
  return typeof document !== "undefined" ? createPortal(overlay, document.body) : null;
}
