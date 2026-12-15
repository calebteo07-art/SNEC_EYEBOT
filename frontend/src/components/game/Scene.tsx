/* The place a screen happens in. Decorative, so it is hidden from assistive tech and nothing
 * in it takes a pointer. Text never sits straight on a scene: it sits on a plate.
 *
 * lobby: an illustrated room (generated art, batch listed and approved first:
 * tools/brand/generate_home_art.py), a shaft of sun that breathes, and motes of light.
 * classroom: a painted wall and a string of pennants, all drawn in code (tutor.css), so the
 * Tutor loads none of the lobby's art.
 * consult: the consult room's panelled wall, one gradient (patients.css). Its lamp, chart and
 * patient belong to the screen, which knows who has the floor. */
import type { CSSProperties } from "react";

export type SceneName = "lobby" | "classroom" | "consult";

const FLAGS = 17;

/* One string, a pennant every so often. The string is a parabola and each flag hangs from the
 * same curve (tutor.css works out its height from --t), so nothing here measures the page. */
function Pennants() {
  return (
    <div className="tu-bunting">
      <svg className="tu-bunting__string" viewBox="0 0 100 2" preserveAspectRatio="none">
        <path d="M0 0Q50 2 100 0" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: FLAGS }, (_, i) => (
        <i key={i} className="tu-flag" style={{ "--t": ((i + 0.5) / FLAGS).toFixed(3), "--i": i } as CSSProperties}>
          <svg viewBox="0 0 28 32"><path d="M2 2h24L14 30z" /></svg>
        </i>
      ))}
    </div>
  );
}

export function Scene({ name }: { name: SceneName }) {
  return (
    <div className="gm-scene" data-scene={name} aria-hidden="true">
      <div className="gm-scene__art" />
      {name === "classroom" ? (
        <Pennants />
      ) : name === "consult" ? null : (
        <>
          <div className="gm-scene__ray" />
          <div className="gm-scene__motes"><i /><i /><i /><i /><i /><i /><i /></div>
          <div className="gm-scene__shade" />
        </>
      )}
    </div>
  );
}
