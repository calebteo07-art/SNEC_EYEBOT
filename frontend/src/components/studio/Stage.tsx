"use client";
/* The stage: the look on the turntable, the scan-in, the roll's silhouette, the name banner and,
   when editing, the WEARING plate. A new look waits for its image to decode before it scans in,
   and a newer pick drops a stale decode, so the last pick always wins. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Eyecon } from "@/aurora/avatar/Eyecon";
import type { AvatarConfig } from "@/aurora/avatar/axes.generated";
import { CONE, I, RINGS, SHUTTER, thumbSrc, tileSrc } from "./art.tsx";
import { NAMES } from "./studioLines.ts";
import { STATE_SR, STATE_WORD, groupOf, heroAlt, shownRef, stageState, type StudioState } from "./studioModel.ts";

/** A saved look that is not one tile: <Eyecon> draws it, sized to the box it sits in. */
export function Composite({ config, label }: { config: Partial<AvatarConfig>; label?: string }) {
  const box = useRef<HTMLSpanElement | null>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const host = box.current?.parentElement;
    if (!host) return;
    const ro = new ResizeObserver(() => setSize(Math.floor(Math.min(host.clientWidth, host.clientHeight))));
    ro.observe(host);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={box} role={label ? "img" : undefined} aria-label={label}>
      {size > 0 && <Eyecon config={config} background="none" size={size} />}
    </span>
  );
}

/* The picture itself. It mounts once the saved look is known, showing that look as it is; every
   later look decodes first, then swaps in and scans. During a roll it only warms the landing. */
function Print({ tile, rolling, alt, look, onScan }: {
  tile: string | null; rolling: boolean; alt: string; look: Partial<AvatarConfig> | null; onScan: () => void;
}) {
  const [shown, setShown] = useState(tile);
  useEffect(() => {
    if (!tile || tile === shown) return;
    const img = new Image();
    img.src = tileSrc(tile);
    if (rolling) { void img.decode().catch(() => undefined); return; }
    let live = true;
    void img.decode().catch(() => undefined).then(() => {
      if (!live) return;
      setShown(tile);
      onScan();
    });
    return () => { live = false; };
  }, [tile, rolling, shown, onScan]);
  return (
    <span className="ps-print">
      <span className="ps-print__in">
        {shown ? (
          <img className="ps-hero__img" src={tileSrc(shown)} alt={alt} width={512} height={512} />
        ) : look ? (
          <Composite config={look} label={alt} />
        ) : null}
      </span>
    </span>
  );
}

const EMPTY_PRINT = <span className="ps-print"><span className="ps-print__in" /></span>;

export interface StageProps {
  s: StudioState;
  loading: boolean;
  ready: boolean;
  name: string;
  look: Partial<AvatarConfig> | null;
  onScan: () => void;
  stageRef: RefObject<HTMLElement | null>;
  heroRef: RefObject<HTMLDivElement | null>;
  titleRef: RefObject<HTMLDivElement | null>;
  bannerRef: RefObject<HTMLParagraphElement | null>;
  bannerTextRef: RefObject<HTMLSpanElement | null>;
}

export function Stage({ s, loading, ready, name, look, onScan, stageRef, heroRef, titleRef, bannerRef, bannerTextRef }: StageProps) {
  const st = stageState(s, loading);
  const tile = shownRef(s);
  const target = s.roll?.target;
  const sil = useMemo(() => (target ? ({ "--src": `url('${tileSrc(target)}')` } as CSSProperties) : undefined), [target]);
  // The group only, for a look that is a tile; during a roll the roster's readout counts instead.
  const idText = (st === "try" || st === "wear") && (s.pick || s.worn) && tile ? groupOf(tile)?.label ?? "" : "";
  // Trying something else on while editing: the saved look stays pinned, so WEARING is never lost.
  const pin = !!(s.worn || s.composite) && !!(s.roll || (s.pick && s.pick !== s.worn));

  return (
    <section className="ps-stage" aria-label="Preview" ref={stageRef}>
      {CONE}
      <div className="ps-podium" aria-hidden="true">{RINGS}</div>
      <div className="ps-hero" ref={heroRef}>
        {ready ? (
          <Print tile={tile} rolling={!!s.roll} alt={loading ? "" : heroAlt(s)} look={look} onScan={onScan} />
        ) : EMPTY_PRINT}
        <span className="ps-hero__holo" aria-hidden="true">
          <span className="ps-hero__sil ps-hero__sil--pop" style={sil} />
          <span className="ps-hero__sil" style={sil} />
        </span>
        <i className="ps-scan" aria-hidden="true" />
      </div>
      {SHUTTER}
      <div className="ps-title" ref={titleRef}>
        <div className="ps-title__tags" aria-hidden="true">
          <span className="ps-flag">P1</span>
          <span className={`ps-chip ps-chip--${st}`}>
            {st === "wear" ? I.check : st === "roll" ? I.dice : null}
            {STATE_WORD[st]}
          </span>
          <span className="ps-id" hidden={!idText}>{idText}</span>
        </div>
        <p className="ps-banner" ref={bannerRef}>
          <span className="gm-sr ps-banner__sr">{`${STATE_SR[st]}: `}</span>
          <span className="ps-banner__text" ref={bannerTextRef}>{name}</span>
          <span className="ps-stamp" aria-hidden="true">{I.check}Locked in</span>
        </p>
      </div>
      <p className="ps-wearing" hidden={!pin}>
        <span className="ps-wearing__slot">
          {s.worn ? (
            <img src={thumbSrc(s.worn)} alt="" width={256} height={256} />
          ) : look && s.composite ? (
            <Composite config={look} />
          ) : null}
        </span>
        <span className="ps-wearing__text">
          <span className="ps-chip ps-chip--wear" aria-hidden="true">{I.check}Wearing</span>
          <span className="gm-sr">Wearing now: </span>
          <span className="ps-wearing__name">{s.worn ? NAMES[s.worn] : "Current look"}</span>
        </span>
      </p>
    </section>
  );
}
