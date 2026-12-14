"use client";
/* The one Tabs: WAI-ARIA tabs with roving focus (arrows, Home, End). Render each panel with
 * <TabPanel> using the same ids. Labels stay on one line; the row scrolls if it must. */
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export interface TabItem { id: string; label: string }

const tabId = (base: string, id: string) => `${base}-tab-${id}`;
const panelId = (base: string, id: string) => `${base}-panel-${id}`;

export function Tabs({
  label, items, value, onChange, idBase,
}: { label: string; items: TabItem[]; value: string; onChange: (id: string) => void; idBase?: string }) {
  const auto = useId();
  const base = idBase ?? auto;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const last = items.length - 1;
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1)
      : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1)
      : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className="ct-tabs" role="tablist" aria-label={label}>
      {items.map((t, i) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            id={tabId(base, t.id)}
            aria-selected={selected}
            aria-controls={panelId(base, t.id)}
            tabIndex={selected ? 0 : -1}
            className="ct-tab"
            title={t.label}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => move(e, i)}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, id, value, children }: { idBase: string; id: string; value: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(idBase, id)} aria-labelledby={tabId(idBase, id)} hidden={id !== value} tabIndex={0} className="ct-focusable">
      {children}
    </div>
  );
}
