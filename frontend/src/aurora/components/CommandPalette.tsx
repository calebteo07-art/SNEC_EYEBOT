"use client";
/* The ⌘K / Ctrl+K jump box: a filterable list of destinations. Esc closes, ↑/↓ move, Enter goes.
 *
 * A native modal <dialog>, like craft/Sheet.tsx: Tab stays inside, the page behind is inert, Esc
 * closes it and focus goes back to where it was. Focus stays in the field while the arrows move
 * the highlight, so the list is a listbox and the field names the highlighted option
 * (aria-activedescendant): that is what a screen reader says as it moves. */
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { leaveGuard } from "@/aurora/lib/leaveGuard";

export type Destination = { href: string; label: string };

interface Props {
  onClose: () => void;
  destinations: Destination[];
}

/** Mounted only while it is open, so it always opens empty and on its first row. */
export function CommandPalette({ open, ...props }: Props & { open: boolean }) {
  return open ? <Box {...props} /> : null;
}

function Box({ onClose, destinations }: Props) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return destinations;
    return destinations.filter((d) => d.label.toLowerCase().includes(q));
  }, [query, destinations]);

  // Closed before it leaves the page: close() is what hands focus back to the opener.
  useLayoutEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  // An active session arms leaveGuard: intercept routes the jump through the screen's
  // forfeit confirm (which navigates on confirm) instead of leaving the round for free.
  const go = (href: string) => {
    onClose();
    if (leaveGuard.intercept(href)) return;
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.max(0, Math.min(i + 1, results.length - 1))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); const d = results[active]; if (d) go(d.href); }
  };

  const found = results.length > 0;
  return (
    <dialog
      ref={ref}
      className="aurora-palette-backdrop"
      aria-label="Command palette"
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="aurora-palette" onKeyDown={onKeyDown}>
        <input
          className="aurora-palette-input"
          placeholder="Jump to…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          aria-label="Search destinations"
          role="combobox"
          aria-expanded={found}
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          aria-activedescendant={found ? `${id}-${active}` : undefined}
        />
        <div className="aurora-palette-list" id={`${id}-list`} role={found ? "listbox" : undefined} aria-label={found ? "Destinations" : undefined}>
          {found ? (
            results.map((d, i) => (
              <button
                key={d.href}
                id={`${id}-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === active}
                className="aurora-palette-item"
                data-active={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(d.href)}
              >
                <span>{d.label}</span>
              </button>
            ))
          ) : (
            <p className="aurora-palette-empty" role="status">No matches</p>
          )}
        </div>
        <div className="aurora-palette-hint">
          <span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span>
        </div>
      </div>
    </dialog>
  );
}
