"use client";
/* The Iris Line: the streak as an enamel strip map hung from the canopy (docs/design-locks.md,
 * "Tap in at the Iris Line"). Its stations come from line.ts; this file only draws them,
 * keeps today in view when the line scrolls, and rolls the train into today when the
 * student taps in (one transform, measured, so it works whatever lies between the stops). */
import { useLayoutEffect, useRef } from "react";
import { Bus, Train } from "./art";
import type { Line, Stop } from "./line";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.motion === "reduce";

function codeText(s: Stop): string {
  if (s.code != null) return `IR ${s.code}`;
  switch (s.kind) {
    case "bridged": return "Bridged";
    case "wait": return "Bus ready";
    case "rest": case "rest-next": return "Rest";
    case "missed": return s.note ?? "Missed";
    default: return "";
  }
}

function Station({ s }: { s: Stop }) {
  if (s.kind === "start") {
    return (
      <li className="ci-st ci-st--start">
        <span className="ci-st__track" />
        <span className="ci-st__plate ci-st__plate--quiet">
          <span className="ci-st__day">Earlier</span>
          <span className="ci-st__code">{s.label}</span>
        </span>
      </li>
    );
  }
  if (s.kind === "gap") {
    return (
      <li className="ci-st ci-st--gap">
        <span className="ci-st__track" />
        <span className="ci-st__dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="ci-st__plate ci-st__plate--quiet"><span className="ci-st__code">{s.label}</span></span>
      </li>
    );
  }
  const cls = ["ci-st", `ci-st--${s.kind}`];
  if (s.tier) cls.push("ci-st--inter");
  if (s.fresh) cls.push("ci-st--fresh");
  if (s.end) cls.push("ci-st--end");
  if (s.old) cls.push("ci-st--old");
  // Today's flag outranks its tier name until the tap-in lights it. Where the train stands,
  // the name moves onto the plate, because the train fills the space above the dot.
  const named = s.tier && !s.flag;
  const name = named && !s.train;
  const plateName = named && s.train;
  if (plateName) cls.push("ci-st--named");
  return (
    <li className={cls.join(" ")} data-key={s.key}>
      {name && (
        <span className="ci-st__name">
          {s.tier}
          {s.earn && <><Bus /><span className="gm-sr">and a bridging bus</span></>}
        </span>
      )}
      {s.flag && (
        <span className="ci-st__flag">
          {s.flag}
          {s.earn && <><Bus /><span className="gm-sr">and a bridging bus</span></>}
        </span>
      )}
      {s.kind === "bridged" && <span className="ci-st__arc" aria-hidden="true"><Bus /></span>}
      {s.kind === "wait" && <span className="ci-st__wait" aria-hidden="true"><Bus /></span>}
      {s.earn && !named && !s.flag && (
        <span className="ci-st__earn"><Bus /><span aria-hidden="true">+1</span><span className="gm-sr">a bridging bus</span></span>
      )}
      <span className="ci-st__track" />
      <span className="ci-st__dot" aria-hidden="true">{s.tier && <i />}</span>
      {s.train && <span className="ci-st__train" data-train=""><Train /></span>}
      <span className={plateName ? "ci-st__plate ci-st__plate--named" : "ci-st__plate"}>
        {plateName && (
          <span className="ci-st__pname">
            {s.tier}
            {s.earn && <><Bus /><span className="gm-sr">and a bridging bus</span></>}
          </span>
        )}
        <span className="ci-st__day">{s.day}</span>
        <span className="ci-st__code">{codeText(s)}</span>
      </span>
    </li>
  );
}

export function IrisLine({ line }: { line: Line }) {
  const scroll = useRef<HTMLDivElement | null>(null);
  const trainAt = useRef<number | null>(null);
  const trainKey = line.stops.find((s) => s.train)?.key ?? null;
  const todayKind = line.stops.find((s) => s.kind === "today" || s.kind === "lit")?.kind;

  // Keep today in view when the line is wider than its window (phones).
  useLayoutEffect(() => {
    const box = scroll.current;
    const today = box?.querySelector<HTMLElement>(".ci-st--today, .ci-st--lit");
    if (!box || !today) return;
    const overflow = box.scrollWidth > box.clientWidth + 1;
    box.dataset.overflow = String(overflow);
    // A window that scrolls takes keyboard focus, so arrow keys can move along the line.
    if (overflow) box.tabIndex = 0;
    else box.removeAttribute("tabindex");
    if (overflow) box.scrollLeft = today.offsetLeft - box.clientWidth / 2 + today.offsetWidth / 2;
  }, [line.stops.length, todayKind]);

  // The train rolls from the stop it waited at into today: measure, then slide back to zero.
  useLayoutEffect(() => {
    const box = scroll.current;
    const train = box?.querySelector<HTMLElement>("[data-train]");
    if (!box || !train) { trainAt.current = null; return; }
    const x = train.getBoundingClientRect().left - box.firstElementChild!.getBoundingClientRect().left;
    const from = trainAt.current;
    trainAt.current = x;
    if (from === null || from === x || reducedMotion()) return;
    train.animate(
      [{ transform: `translateX(${from - x}px)` }, { transform: "translateX(0)" }],
      { duration: 900, easing: "cubic-bezier(0.33, 0.7, 0.2, 1)" },
    );
  }, [trainKey]);

  const { next, bank } = line;
  return (
    <section className="ci-map" aria-label="Your streak line">
      <span className="ci-map__rod ci-map__rod--l" aria-hidden="true" />
      <span className="ci-map__rod ci-map__rod--r" aria-hidden="true" />
      <div className="ci-map__plate">
        <div className="ci-map__head">
          <span className="ci-map__badge" aria-hidden="true">IR</span>
          <h2 className="ci-map__title">The Iris Line</h2>
          <span className="ci-map__sub">Tap in every weekday. Weekends are rest stops.</span>
          <span className="ci-map__chips">
            {bank && <span className="ci-bank"><Bus /><span className="ci-bank__words">1 bridging bus ready</span></span>}
            {next && (
              <span className="ci-map__next">
                <b>{next.stops} {next.stops === 1 ? "stop" : "stops"}</b> to
                <span className="ci-map__inter" aria-hidden="true"><i /><i /></span>
                {next.name}
              </span>
            )}
          </span>
        </div>
        <div className="ci-map__scroll" ref={scroll} role="group" aria-label="Your stops, scroll sideways for more">
          <ol className="ci-line" aria-label="Stations, oldest first">
            {line.stops.map((s) => <Station key={s.key} s={s} />)}
          </ol>
        </div>
      </div>
    </section>
  );
}
