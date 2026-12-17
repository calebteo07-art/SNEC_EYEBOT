"use client";
/* 3 · The starlane: every student a ship in their own lane, on one scale in Lumens, with the
 * warp line as the promotion cut. One renderer for this week and for Monday's replay.
 *
 * The lanes are read, never pressed: the rival's half of the duel and the cohort list open a
 * student's card, so nothing here takes a tap. Each lane speaks one line (laneLabel); the
 * drawing beside it is hidden from screen readers. */
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { AvatarConfig } from "@/aurora/avatar/axes.generated";
import { fmtLumens, laneLabel, ord, type LaneItem, type LaneScale, type Racer, type Ship } from "./league.ts";
import { Face, G } from "./parts.tsx";

type Pilot = Racer & { avatar_config?: Partial<AvatarConfig> | null | unknown };
type Kind = "you" | "rival" | "zone" | "pack";

/** A side-view starship drawn in code, the student's Eyecon in its porthole. The porthole is
 *  an HTML layer over the drawing (an SVG <image> could only show a baked tile, and a
 *  composited Eyecon has none); its rim is a second, tiny drawing on top, so the face sits
 *  inside the rim exactly as the mock's clip did. */
function ShipArt({ kind, avatar, rival, threat }: { kind: Kind; avatar: Pilot["avatar_config"]; rival: boolean; threat: boolean }) {
  return (
    <span className="du-ship">
      <svg viewBox="0 0 140 48" className="du-ship__svg" data-kind={kind} aria-hidden="true" focusable="false">
        <path className="s-flame2" d="M28 13 0 24l28 11z" />
        <path className="s-flame" d="M28 17.5 11 24l17 6.5z" />
        <path className="s-fin" d="M40 11 30 1h22l12 10zM40 37 30 47h22l12-10z" />
        <path className="s-body" d="M26 16q0-6 8-6h56q36 3 46 14-10 11-46 14H34q-8 0-8-6z" />
        <path className="s-stripe" d="M40 21.5h30v5H40z" />
        <path className="s-nose" d="M118 17q12 3 18 7-6 4-18 7z" />
        <circle className="s-port" cx="92" cy="24" r="12.5" />
      </svg>
      <span className="du-ship__port"><Face config={avatar as Partial<AvatarConfig> | null} size={28} /></span>
      <svg viewBox="0 0 140 48" className="du-ship__svg du-ship__rim" data-kind={kind} aria-hidden="true" focusable="false">
        <circle className="s-port-rim" cx="92" cy="24" r="11.5" />
      </svg>
      {rival && (
        <i className="du-lock" data-threat={threat || undefined} aria-hidden="true"><b /><b /><b /><b /></i>
      )}
    </span>
  );
}

export interface LanesProps<T extends Pilot> {
  ships: Ship<T>[];
  items: LaneItem<T>[];
  scale: LaneScale<T> | null;
  me: Ship<T> | null;
  rival: Ship<T> | null;
  zone: number;
  promote: number;
  top: boolean;
  league: string;
  next: string | null;
  /** The chase is "pass": my ship shows its intercept course to my rival. */
  chasing?: boolean;
  threat?: boolean;
  replay?: boolean;
  loading?: boolean;
  /** Each ship's lane on my last visit (priorLanes): a ship that changed places slides from it. */
  prior?: Map<string, number> | null;
  /** The place a lane shows, when it is not its lane: the replay's rank_final, holes and all. */
  place?: (s: Ship<T>) => number;
}

/** My last visit's lane of each ship, by name, as overtakes() reads names: a name seen twice
 *  in either order cannot be told apart, so it never slides (two staff both shown as "Student"
 *  would swap on every visit). */
export function priorLanes(last: string[] | null, now: string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!last) return out;
  const twice = (list: string[]) => list.filter((n, i) => list.indexOf(n) !== i);
  const dup = new Set([...twice(last), ...twice(now)]);
  last.forEach((n, i) => { if (!dup.has(n)) out.set(n, i + 1); });
  return out;
}

const FOLD = (it: Extract<LaneItem, { kind: "fold" }>, league: string, replay: boolean) =>
  it.grid && !replay ? `${it.count} more on the grid`
    : it.tail ? `${it.count} more in ${league}${replay ? " last week" : ", all in the cohort"}`
    : `${it.count} more ${it.count === 1 ? "ship" : "ships"}`;

export function Lanes<T extends Pilot>(p: LanesProps<T>) {
  const { ships, items, scale, me, rival, zone, promote, top, league, next, replay = false, loading = false } = p;
  const list = useRef<HTMLOListElement>(null);
  const line = scale?.line ?? null;
  const at = (s: Ship<T>) => scale?.at(s) ?? 0;

  // The intercept course shows only where it is longer than a ship, so it never shrinks to a
  // stray ring beside my nose. Its length is a CSS calc over the run, so it is measured.
  const chasing = !!p.chasing;
  useLayoutEffect(() => {
    const ol = list.current;
    if (!ol) return;
    const check = () => {
      for (const g of ol.querySelectorAll<HTMLElement>(".du-ghost")) {
        const w = parseFloat(getComputedStyle(g).getPropertyValue("--shipw")) || 0;
        g.hidden = false;
        g.hidden = g.getBoundingClientRect().width < w;
      }
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(ol);
    return () => ro.disconnect();
  }, [items, scale, me, rival, chasing]);

  const visible = new Set(items.flatMap((it) => (it.kind === "lane" ? [it.ship.lane] : [])));
  const unbroken = (a: number, b: number) => {
    for (let l = Math.min(a, b); l <= Math.max(a, b); l++) if (!visible.has(l)) return false;
    return true;
  };

  let n = 0;
  const lane = (s: Ship<T>) => {
    const i = n++;
    const pos = at(s);
    const kind: Kind = s === me ? "you" : s === rival ? "rival" : s.lane <= zone ? "zone" : "pack";
    // Past the warp line, whoever it is: my lane and my rival's are drawn past it too.
    const past = line !== null && s.lane <= zone;
    const empty = s.xp <= 0;
    // A ship that changed places since my last visit slides from its old lane when every lane
    // between is on screen; across a fold it fades in where it now is.
    const was = (!replay && p.prior?.get(s.name)) || s.lane;
    const swap = was !== s.lane && unbroken(was, s.lane) ? was - s.lane : 0;
    const arrive = was !== s.lane && !swap;
    // The course never crosses the warp line: a rival past it is reached at the line.
    const to = rival ? (line !== null && rival.lane <= zone ? Math.min(at(rival), line) : at(rival)) : 0;
    const ghost = !replay && s === me && p.chasing && rival && to - pos > 0.05;
    const pin = !replay && s === me && rival && Math.abs(rival.lane - s.lane) === 1;
    const shown = p.place ? p.place(s) : s.lane;
    const said = laneLabel({ ship: s, me, zone, replay });
    const label = shown !== s.lane && said.startsWith(`${ord(s.lane)}, `) ? `${ord(shown)}, ${said.slice(ord(s.lane).length + 2)}` : said;
    return (
      <li key={`${s.lane}-${s.name}`} className="du-lane" data-testid={replay ? undefined : "league-lane"} data-kind={kind} data-lane={s.lane}
        data-zone={past || undefined} data-empty={empty || undefined} aria-current={s === me ? "true" : undefined}
        data-threat={(s === rival && p.threat) || undefined} data-swap={swap ? "" : undefined} data-arrive={arrive ? "" : undefined}
        style={{ "--p": pos.toFixed(3), "--i": i, "--swap": swap } as CSSProperties}>
        <span className="gm-sr">{label}.</span>
        <span className="du-tag" aria-hidden="true">
          <span className="du-tag__pos">{empty ? "–" : shown}</span>
          <Face config={s.avatar_config as Partial<AvatarConfig> | null} size={30} className="du-tag__face" />
          <span className="du-tag__nm">{s.name}</span>
          {s === me && <i className="du-tag__you">You</i>}
          <span className="du-tag__xp">{empty ? "0" : fmtLumens(s.xp)}</span>
        </span>
        <span className="du-run" aria-hidden="true">
          {ghost && <i className="du-ghost" style={{ "--to": to.toFixed(3) } as CSSProperties} />}
          <span className="du-fly">
            <i className="du-trail" />
            <ShipArt kind={kind} avatar={s.avatar_config} rival={s === rival} threat={!!p.threat} />
          </span>
        </span>
        {pin && rival && <i className="du-vsmark" data-at={rival.lane < s.lane ? "top" : "bottom"} aria-hidden="true">VS</i>}
      </li>
    );
  };

  const allZero = ships.length > 0 && ships.every((s) => s.xp <= 0);
  const sub = loading ? "Reading the grid…"
    : `${league} sector · ${ships.length} ${ships.length === 1 ? "ship" : "ships"}${allZero ? " on the grid" : ""}`;
  const tag = loading ? null : line === null ? (
    <span className="du-warptag" data-top="" data-solo={top ? undefined : ""} data-testid={replay ? undefined : "league-warpline"}>
      {top ? "Top league · No warp line" : `Only ship in ${league} · nobody moves up`}
    </span>
  ) : (
    <span className="du-warptag" data-near={line < 0.35 ? "" : undefined} data-testid={replay ? undefined : "league-warpline"}>
      Warp line · Top {promote} <span className="gm-sr">to </span>{G.to} {next}
    </span>
  );

  return (
    // The folds and warp tag are uppercase code labels, and the longest ("2 more in Volt, all in
    // the cohort") passes the 30 characters Impeccable allows caps body copy; they are labels.
    <div className="du-lanes" data-impeccable-ignore="all-caps-body" data-top={line === null && !loading ? "" : undefined} style={{ "--w": (line ?? 1).toFixed(3) } as CSSProperties}>
      <p className="du-lanes__head">
        <span className="du-lanes__title">Starlane</span>
        <span className="du-lanes__sub">{sub}</span>
        {tag}
      </p>
      <div className="du-field">
        {/* The stars drift over the run only: this layer starts where the name column ends. */}
        <i className="du-stars" aria-hidden="true" />
        <ol ref={list} className="du-list" data-testid={replay ? undefined : "league-lanes"} aria-label={loading ? "Lanes" : `${league} lanes${replay ? ", last week" : ""}`}>
          {loading
            ? Array.from({ length: 5 }, (_, k) => (
              <li key={k} className="du-lane" data-skel=""><span className="du-tag" /><span className="du-run" /></li>
            ))
            : items.map((it, k) => it.kind === "lane" ? lane(it.ship) : (
              <li key={`fold-${k}`} className="du-fold" data-testid={replay ? undefined : "league-fold"}><span>{FOLD(it, league, replay)}</span></li>
            ))}
        </ol>
      </div>
    </div>
  );
}
