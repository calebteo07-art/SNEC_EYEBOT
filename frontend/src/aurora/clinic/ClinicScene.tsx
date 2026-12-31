"use client";
/* The clinic behind the consult: the exam chair with the patient in it, the lamp, the chart
   and the things a student's hands move. It is a picture of the station's own state and owns
   none of it: the thread beside it stays the record, so the whole scene is hidden from
   assistive tech and nothing in it takes a click. */
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { Patient } from "./Patient";
import { Chart, Lamp } from "./Room";
import { type Act, type AvatarState, actOf, emotionOf, isNotice, lookOf, sayMs } from "./acting";

interface Line { role: "user" | "assistant"; content: string }

/** The patient's pose from the thread: reading what you typed, thinking, or answering. The
    mouth runs while a reply streams in and then for as long as it takes to read. */
function useActing(messages: Line[], thinking: boolean, streaming: boolean, typing: boolean): AvatarState {
  const said = messages.filter((m) => m.role === "assistant" && m.content && !isNotice(m.content));
  const last = said[said.length - 1]?.content ?? "";
  // Replies they have finished saying. A restored consult opens with all of them said.
  const [done, setDone] = useState(said.length);
  const count = said.length;
  useEffect(() => {
    if (streaming || count <= done) return;
    const t = setTimeout(() => setDone(count), sayMs(last));
    return () => clearTimeout(t);
  }, [streaming, count, done, last]);
  const emotion = last ? emotionOf(last) : "calm";
  if (thinking) return { pose: "thinking", emotion, mouth: "rest", nod: false };
  if (streaming || count > done) return { pose: "speaking", emotion, mouth: "talk", nod: false };
  return { pose: typing ? "listening" : "idle", emotion, mouth: "rest", nod: typing };
}

function Props({ act }: { act: Act }) {
  return (
    <div className="cl-props" data-act={act ?? "none"}>
      {/* The slit lamp: chin rest and forehead band in front of the patient. */}
      <svg className="cl-prop cl-machine" viewBox="0 0 400 480">
        <path className="cl-steel" d="M92 480V96a22 22 0 0 1 22-22h172a22 22 0 0 1 22 22v384h-20V104a10 10 0 0 0-10-10H122a10 10 0 0 0-10 10v376z" />
        <rect className="cl-pad" x="150" y="70" width="100" height="30" rx="13" />
        <rect className="cl-pad" x="146" y="318" width="108" height="24" rx="12" />
        <rect className="cl-steel" x="184" y="342" width="32" height="138" />
        <g className="cl-scope">
          <rect className="cl-steel" x="308" y="188" width="74" height="62" rx="16" />
          <rect className="cl-dark" x="292" y="204" width="30" height="30" rx="7" />
          <circle className="cl-beam-src" cx="298" cy="219" r="7" />
          <rect className="cl-steel" x="334" y="250" width="22" height="230" />
        </g>
        <path className="cl-beam" d="M294 212 166 206v24l128 0z" />
      </svg>
      {/* The bottle, over the open eye. */}
      <svg className="cl-prop cl-drops" viewBox="0 0 400 480">
        <g className="cl-bottle">
          <rect className="cl-white" x="142" y="58" width="42" height="66" rx="11" />
          <rect className="cl-label" x="142" y="80" width="42" height="24" />
          <path className="cl-steel" d="M151 124h24l-6 22h-12z" />
        </g>
        <path className="cl-drop" d="M163 158c8 12 11 17 11 23a11 11 0 0 1-22 0c0-6 3-11 11-23z" />
      </svg>
      {/* Hand rub and its bubbles, on the desk's edge. */}
      <svg className="cl-prop cl-wash" viewBox="0 0 400 480">
        <g className="cl-pump">
          <rect className="cl-white" x="26" y="386" width="62" height="86" rx="14" />
          <rect className="cl-label" x="26" y="414" width="62" height="28" />
          <path className="cl-steel" d="M50 386v-22H28v-14h40v36z" />
        </g>
        {[[104, 392, 13], [126, 356, 9], [98, 340, 7], [138, 404, 7], [116, 314, 10]].map(([x, y, r], i) => (
          <circle key={i} className="cl-bubble" cx={x} cy={y} r={r} style={{ "--i": i } as CSSProperties} />
        ))}
      </svg>
      {/* The colour plate and the grid, held up beside the patient. */}
      <svg className="cl-prop cl-plate" viewBox="0 0 400 480">
        <rect className="cl-white" x="14" y="196" width="112" height="132" rx="12" />
        {DOTS.map(([x, y, r, c], i) => <circle key={i} cx={x} cy={y} r={r} className={`cl-d${c}`} />)}
      </svg>
      <svg className="cl-prop cl-grid" viewBox="0 0 400 480">
        <rect className="cl-white" x="14" y="196" width="112" height="122" rx="10" />
        <path className="cl-lines" d={GRID} />
        <circle className="cl-dark" cx="70" cy="257" r="4.5" />
      </svg>
    </div>
  );
}

/* A disc of dots. No numeral is hidden in it: a drawn plate must not pretend to test. */
const DOTS = Array.from({ length: 46 }, (_, i) => {
  const a = i * 2.39996, d = 6.6 * Math.sqrt(i + 0.6);
  return [70 + Math.cos(a) * d, 260 + Math.sin(a) * d, 2.6 + ((i * 7) % 5) * 0.55, i % 3] as const;
});
const GRID = Array.from({ length: 9 }, (_, i) => `M26 ${213 + i * 11}h88M${26 + i * 11} 213v88`).join("");

/** The little screen on the wall that holds the patient's record. */
function Monitor() {
  return (
    <div className="cl-monitor">
      <svg viewBox="0 0 150 118">
        <rect className="cl-dark" x="2" y="2" width="146" height="94" rx="10" />
        <rect className="cl-screen" x="10" y="10" width="130" height="78" rx="4" />
        <circle className="cl-line-fill" cx="30" cy="32" r="11" />
        <path className="cl-rows" d="M50 27h74M50 38h50M20 56h104M20 66h88M20 76h66" />
        <path className="cl-tick" d="M108 70l8 8 15-17" />
        <path className="cl-steel" d="M64 96h22v14h20v6H44v-6h20z" />
      </svg>
    </div>
  );
}

export function ClinicScene({ name, face, messages, thinking, streaming, typing, doing, glasses, up }: {
  name: string;
  face?: string;
  messages: Line[];
  thinking: boolean;
  streaming: boolean;
  typing: boolean;
  /** The panel chip being performed, or the last one while its moment plays. */
  doing: string | null;
  /** The guest visit only: their glasses, on or put away, and whether they are looking up. */
  glasses?: boolean;
  up?: boolean;
}) {
  const state = useActing(messages, thinking, streaming, typing);
  const look = useMemo(() => lookOf(face, name), [face, name]);
  const act = actOf(doing);
  return (
    <div className="cl" data-testid="clinic-scene" data-pose={state.pose} data-act={act ?? "none"} aria-hidden="true">
      <div className="pt-room">
        <div className="pt-pool" />
        <Chart />
        <Monitor />
        <Lamp />
      </div>
      <Patient look={look} state={state} name={name} decorative glasses={glasses} up={up} />
      <div className="pt-cone" />
      <Props act={act} />
    </div>
  );
}
