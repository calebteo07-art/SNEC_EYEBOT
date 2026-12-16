"use client";
/* A register row's ⋯ menu: the WAI-ARIA menu button. The button says whose actions these are;
   the menu opens on the first item (Up arrow: the last), arrows cycle, Home and End jump, Esc
   closes and hands focus back to the button, Tab or a click elsewhere just closes it. The
   header names the current role, so nobody grants admin without seeing what the person is now.
   Picking an item puts focus back on the button first, so a confirm dialog opened from it
   returns focus there when it closes. */
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../icons";
import { MOVE_LABEL, currentRoleWords, type Move, type RegisterRow } from "../accountsView";

export function RowMenu({ row, busy, onPick }: {
  row: RegisterRow;
  busy: boolean;
  onPick: (move: Move, trigger: HTMLButtonElement | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [focusAt, setFocusAt] = useState<"first" | "last" | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const menuId = `${id}-menu`;
  const headId = `${id}-head`;

  const list = () => items.current.filter((b): b is HTMLButtonElement => b !== null);

  useEffect(() => {
    if (!open || !focusAt) return;
    const l = list();
    (focusAt === "first" ? l[0] : l[l.length - 1])?.focus();
    setFocusAt(null);
  }, [open, focusAt]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // A write already in flight on this row: the button stays focusable (aria-disabled, not
  // disabled, so focus is never dropped) but opens nothing.
  const openAt = (at: "first" | "last") => {
    if (busy) return;
    setOpen(true);
    setFocusAt(at);
  };

  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); openAt("first"); }
    else if (e.key === "ArrowUp") { e.preventDefault(); openAt("last"); }
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const l = list();
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => { e.preventDefault(); l[(n + l.length) % l.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(l.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };

  const pick = (m: Move) => {
    setOpen(false);
    btn.current?.focus();
    onPick(m, btn.current);
  };

  return (
    <div
      ref={wrap}
      className="sr-acc-act-in"
      onBlur={(e) => { if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}
    >
      <button
        ref={btn}
        type="button"
        className="sr-acc-more"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-disabled={busy || undefined}
        aria-label={`Actions for ${row.name}`}
        onClick={() => (open ? setOpen(false) : openAt("first"))}
        onKeyDown={onButtonKey}
        data-testid="sr-accounts-menu-button"
      >
        <Icon name="dots" />
      </button>
      {open && (
        <div className="sr-acc-pop" data-testid="sr-accounts-menu-pop">
          <p className="sr-acc-mh" id={headId}>
            {row.name} · currently <b>{currentRoleWords(row)}</b>
          </p>
          <div role="menu" id={menuId} aria-labelledby={headId} onKeyDown={onMenuKey} data-testid="sr-accounts-menu">
            {row.moves.map((m, i) => (
              <Fragment key={m}>
                {m === "remove" && <div role="separator" className="sr-acc-sep" />}
                <button
                  ref={(el) => { items.current[i] = el; }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="sr-acc-mi"
                  onClick={() => pick(m)}
                  data-move={m}
                  data-testid={`sr-accounts-move-${m}`}
                >
                  <span>{MOVE_LABEL[m]}</span>
                  {m === "make_admin" && <small>asks you to confirm</small>}
                </button>
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
