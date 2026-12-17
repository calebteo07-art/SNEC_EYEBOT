"use client";
/* The roster console: the h1, the four group tabs and the open group's slots. Every slot is
   memoised on plain props that change only for the slots a pick or a hop touches, so a pick
   repaints two slots and never the other 81. */
import { Fragment, memo, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cx } from "@/components/craft/cx.ts";
import { FLOOR, I, TRAY_BAY, thumbSrc } from "./art.tsx";
import { NAMES } from "./studioLines.ts";
import {
  ALL_LOOKS, GROUPS, checkedRef, frameOf, groupOf, randomLabel, slotLabel, tabMarks,
  type Group, type GroupKey, type StudioState,
} from "./studioModel.ts";

/** How a group's slot images load: lazily until idle, eagerly once idle or open, and at high
    priority when a tab switch opens a group that hasn't loaded yet. */
export type LoadMode = "lazy" | "eager" | "high";

const ICON: Record<GroupKey, ReactNode> = { outfits: I.hanger, hats: I.hat, extras: I.extra, faces: I.face };

/* Each slot's screen centres on what its look changes. Built once, so a slot's style never
   changes identity and never breaks its memo. */
const FRAME_STYLE = new Map<string, CSSProperties>(ALL_LOOKS.map((ref) => {
  const [fx, fy, fs] = frameOf(ref);
  return [ref, { "--fx": `${fx}%`, "--fy": `${fy}%`, "--fs": fs } as CSSProperties];
}));

const CURSOR_TAG = <b className="ps-cur__tag">P1</b>;

interface SlotProps {
  look: string;
  label: string;
  checked: boolean;
  /** The radiogroup's one tab stop. */
  stop: boolean;
  /** The P1 cursor sits here (the pick, outside a roll). */
  cursor: boolean;
  worn: boolean;
  /** The roll's cursor is passing through. */
  hop: boolean;
  /** The roll's afterimage, newest first; -1 for none. */
  ghost: number;
  mode: LoadMode;
}

const Slot = memo(function Slot({ look, label, checked, stop, cursor, worn, hop, ghost, mode }: SlotProps) {
  return (
    <button
      className={cx("ps-slot", cursor && "is-picked", worn && "is-worn", hop && "is-hop")}
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      tabIndex={stop ? 0 : -1}
      data-ref={look}
    >
      <span className="ps-slot__key">
        <span className="ps-slot__face">
          <span className="ps-slot__screen">
            <img
              className="ps-slot__img"
              src={thumbSrc(look)}
              alt=""
              width={256}
              height={256}
              loading={mode === "lazy" ? "lazy" : "eager"}
              fetchPriority={mode === "high" ? "high" : undefined}
              style={FRAME_STYLE.get(look)}
            />
          </span>
          <span className="ps-slot__tag">{NAMES[look]}</span>
        </span>
      </span>
      <span className="ps-wear" aria-hidden="true" hidden={!worn}>
        <span className="ps-wear__tick">{I.check}</span>Wearing
      </span>
      {(cursor || hop) && (
        <span key={hop ? "hop" : "pick"} className={hop ? "ps-cur ps-cur--hop" : "ps-cur"} aria-hidden="true">{CURSOR_TAG}</span>
      )}
      {ghost >= 0 && <span className="ps-cur ps-cur--ghost" data-n={ghost} aria-hidden="true" />}
    </button>
  );
});

const RandomSlot = memo(function RandomSlot({ g, hint, hop, ghost }: { g: Group; hint: boolean; hop: boolean; ghost: number }) {
  return (
    <button
      className={cx("ps-slot ps-slot--rand", hint && "is-hint", hop && "is-hop")}
      type="button"
      data-act="roll-group"
      data-group={g.key}
      aria-label={randomLabel(g)}
    >
      <span className="ps-slot__key">
        <span className="ps-slot__face">
          <span className="ps-slot__screen ps-rand__screen"><span className="ps-rand__q" aria-hidden="true">?</span>{I.dice}</span>
          <span className="ps-slot__tag" aria-hidden="true">Random</span>
        </span>
      </span>
      <span className="ps-hintring" aria-hidden="true" />
      {hop && <span className="ps-cur ps-cur--hop" aria-hidden="true">{CURSOR_TAG}</span>}
      {ghost >= 0 && <span className="ps-cur ps-cur--ghost" data-n={ghost} aria-hidden="true" />}
    </button>
  );
});

function Panel({ g, s, open, mode }: { g: Group; s: StudioState; open: boolean; mode: LoadMode }) {
  const checked = checkedRef(s);
  // The roll's cursor and afterimages live in the rolling group only ("?" is its Random slot).
  const roll = s.roll && groupOf(s.roll.target) === g ? s.roll : null;
  const trail = roll?.trail ?? [];
  return (
    <div className="ps-panel" role="tabpanel" id={`ps-panel-${g.key}`} aria-labelledby={`ps-tab-${g.key}`} data-group={g.key} hidden={!open}>
      <div className="ps-grid">
        {g.subs.map((sub, i) => {
          const sid = `ps-sub-${sub.key}`;
          const stop = checked && sub.refs.includes(checked) ? checked : sub.refs[0];
          return (
            <Fragment key={sub.key}>
              {sub.label && (
                <p className="ps-sub"><span id={sid}>{sub.label}</span><span className="ps-sub__n" aria-hidden="true">{sub.refs.length}</span></p>
              )}
              {i === 0 && <RandomSlot g={g} hint={s.needpick && open} hop={roll?.hop === "?"} ghost={trail.indexOf("?")} />}
              <div
                className="ps-group"
                role="radiogroup"
                aria-labelledby={sub.label ? sid : undefined}
                aria-label={sub.label ? undefined : g.label}
                data-sub={sub.key}
              >
                {sub.refs.map((ref) => (
                  <Slot
                    key={ref}
                    look={ref}
                    label={slotLabel(ref, s)}
                    checked={ref === checked}
                    stop={ref === stop}
                    cursor={!s.roll && ref === s.pick}
                    worn={ref === s.worn}
                    hop={roll?.hop === ref}
                    ghost={roll ? trail.indexOf(ref) : -1}
                    mode={mode}
                  />
                ))}
              </div>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

export interface RosterProps {
  s: StudioState;
  loading: boolean;
  modes: Record<GroupKey, LoadMode>;
  trayRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
}

export function Roster({ s, loading, modes, trayRef, scrollRef }: RosterProps) {
  const pickG = s.pick ? groupOf(s.pick)?.key : undefined;
  const wornG = s.worn ? groupOf(s.worn)?.key : undefined;
  const rollG = s.roll ? groupOf(s.roll.target) : undefined;
  return (
    <div className="ps-roster" inert={s.saving || loading || s.saved}>
      <div className="ps-floor" aria-hidden="true">{FLOOR}</div>
      <div className="ps-deck">
        <header className="ps-head">
          <h1 className="ps-head__title">Choose your look</h1>
          <p className="ps-rule">One look at a time.<span className="ps-rule__more"> Tap one to try it on.</span></p>
          <p className={cx("ps-readout", !!s.roll && "is-rolling")} aria-hidden="true">
            <span className="ps-readout__k ps-readout__roll">Rolling</span>
            <span className="ps-readout__n">
              {rollG && s.roll ? String(rollG.refs.indexOf(s.roll.hop) + 1).padStart(2, "0") : String(ALL_LOOKS.length)}
            </span>
            <span className="ps-readout__k ps-readout__of">{rollG ? `/${rollG.refs.length}` : "Looks"}</span>
          </p>
        </header>
        <div className="ps-tabs" role="tablist" aria-label="Look groups">
          {GROUPS.map((g) => {
            const on = g.key === s.tab;
            return (
              <button
                key={g.key}
                className="ps-tab"
                type="button"
                role="tab"
                id={`ps-tab-${g.key}`}
                aria-selected={on}
                aria-controls={`ps-panel-${g.key}`}
                tabIndex={on ? 0 : -1}
                data-tab={g.key}
              >
                <span className="ps-tab__face">
                  <span className="ps-tab__in">
                    <span className="ps-tab__ico" aria-hidden="true">{ICON[g.key]}</span>
                    <span className="ps-tab__name">{g.label}</span>
                    <span className="ps-tab__n">{g.refs.length}<span className="gm-sr">{` looks${tabMarks(g, s)}`}</span></span>
                  </span>
                </span>
                <span className="ps-tab__mark ps-tab__mark--wear" aria-hidden="true" hidden={wornG !== g.key}>{I.check}</span>
                <span
                  className="ps-tab__mark ps-tab__mark--p1"
                  aria-hidden="true"
                  hidden={!(pickG === g.key && s.pick !== s.worn && !on && !s.roll)}
                >P1</span>
              </button>
            );
          })}
        </div>
        <div className="ps-tray" data-group={s.tab} ref={trayRef}>
          {TRAY_BAY}
          <div className="ps-tray__scroll" ref={scrollRef}>
            {GROUPS.map((g) => <Panel key={g.key} g={g} s={s} open={g.key === s.tab} mode={modes[g.key]} />)}
          </div>
          <p className="ps-loading" aria-hidden="true">Loading looks…</p>
          <span className="ps-more" aria-hidden="true">{I.chev}</span>
        </div>
      </div>
    </div>
  );
}
