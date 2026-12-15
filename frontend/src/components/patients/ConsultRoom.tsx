"use client";
/* The consult room while a consult is on: the bar, the stage with the patient under the lamp,
 * Iris and the hands key, the caption plate, the keys and the clipboard (docs/design-locks.md,
 * "Patients, the voice consult").
 *
 * Presentational. Everything it shows is handed in already decided by the engine
 * (useConsult) and the pure rules (consult.ts), so the same component is what the harness
 * drives and what the static preview draws. It owns two things only: which page of the
 * clipboard is open on a phone, and the focus of the typing field. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { GameKey } from "@/components/game/GameKey.tsx";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { Clipboard, type PhaseRows, type SaidRow } from "./Clipboard.tsx";
import type { AvatarState, Floor, Look, Phase, Plate } from "./consult.ts";
import { Glyph, type GlyphName } from "./glyphs.tsx";
import { Patient } from "./Patient.tsx";
import { LampLight, Room } from "./Room.tsx";

export type IrisMood = "idle" | "cheer" | "wave";

const IRIS: Record<IrisMood, string> = {
  idle: "/brand/iris.png",
  cheer: "/brand/poses/cheer.webp",
  wave: "/brand/poses/wave.webp",
};

export interface HandKey { id: string; label: string; primary: boolean }

export interface ConsultRoomProps {
  patientName: string;
  /** "Mdm Tan, 64": the name and age as the bar shows them. */
  title: string;
  procedure: string;
  look: Look;
  phase: Phase;
  floor: Floor;
  avatar: AvatarState;
  listening: boolean;
  hearing: boolean;
  clock: string;
  clockGuide: string;
  over: boolean;
  plate: Plate;
  floorText: string;
  mic: { label: string; glyph: GlyphName; busy: boolean; disabled: boolean; primary: boolean };
  typing: boolean;
  /** Typing cannot be closed: there is no microphone to go back to. */
  typeOnly: boolean;
  typeHint: string;
  /** It is the student's turn to say something: SEND would be taken. */
  sendable: boolean;
  sendPrimary: boolean;
  note: string;
  hands: { say: string; sub: string; keys: HandKey[]; skip: boolean } | null;
  phases: PhaseRows[];
  done: number;
  total: number;
  said: SaidRow[];
  irisMood: IrisMood;
  onMic: () => void;
  onTyping: () => void;
  /** True when the words were taken as this turn. */
  onSend: (text: string) => boolean;
  onEnd: () => void;
  onLeave: () => void;
  onHand: (id: string) => void;
  onSkip: () => void;
}

export function ConsultRoom(p: ConsultRoomProps) {
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);

  // The field takes the keyboard when it opens, and gives it up nowhere else.
  useEffect(() => {
    if (p.typing) field.current?.focus();
  }, [p.typing]);
  // A long reply keeps its newest words in view.
  useEffect(() => {
    const el = body.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.plate.line]);
  // Only the pose on show is in the page; the others are fetched ahead so a swap never blinks.
  useEffect(() => {
    for (const src of Object.values(IRIS)) new Image().src = src;
  }, []);

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    // Words typed while the patient is still answering are kept in the field, not thrown away.
    if (!text || !p.sendable) return;
    if (p.onSend(text)) setDraft("");
  };

  const board = <Clipboard procedure={p.procedure} phases={p.phases} done={p.done} total={p.total} said={p.said} />;

  return (
    <div
      className="pt"
      data-testid="consult"
      data-phase={p.phase}
      data-floor={p.floor}
      data-listening={p.listening}
      data-hearing={p.hearing}
    >
      <div className="pt-bar">
        <GameKey tone="cream" className="pt-bar__leave" aria-label="Leave the consult" data-testid="leave-key" onClick={p.onLeave}>
          <Glyph name="back" />
        </GameKey>
        <div className="pt-bar__who">
          <h1 className="pt-bar__name">{p.title}</h1>
          <p className="pt-bar__proc">{p.procedure}</p>
        </div>
        <span className="pt-clock" data-pace={p.over ? "over" : "ok"} data-testid="consult-clock">
          <Glyph name="clock" />
          <span className="gm-sr">Time so far </span>
          {p.clock}
          <small>{p.clockGuide}</small>
        </span>
        {/* The count is part of the key's name, so what is read out contains what is seen. */}
        <GameKey className="pt-bar__chart" data-testid="chart-key" onClick={() => setSheet(true)}>
          <Glyph name="chart" />
          <span className="gm-sr">Chart: </span>
          {p.done}/{p.total}
          <span className="gm-sr"> steps done</span>
        </GameKey>
      </div>

      <div className="pt-stage">
        <Room />
        <Patient look={p.look} state={p.avatar} name={p.patientName} />
        <LampLight />
      </div>

      <div className="pt-iris" data-mood={p.irisMood} data-testid="examiner">
        <img src={IRIS[p.irisMood]} alt="Iris, the examiner" width={300} height={300} />
      </div>

      {p.hands ? (
        <div className="pt-hands" data-testid="hands">
          <p className="pt-hands__say">
            {p.hands.say}
            {p.hands.sub ? <small>{p.hands.sub}</small> : null}
          </p>
          <div className="pt-hands__keys">
            {p.hands.keys.map((k) => (
              <GameKey key={k.id} tone={k.primary ? "gold" : "blue"} pulse={k.primary} data-testid={`hand-${k.id}`} onClick={() => p.onHand(k.id)}>
                <Glyph name="hand" />
                {k.label}
              </GameKey>
            ))}
            {p.hands.skip ? (
              <button type="button" className="pt-skip" data-testid="skip-step" onClick={p.onSkip}>I can&rsquo;t do this step</button>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="pt-plate" aria-label="Captions" data-testid="plate" data-who={p.plate.who}>
        <div className="pt-plate__head">
          <span className="pt-plate__who" data-who={p.plate.who} data-testid="plate-who"><span>{p.plate.name}</span></span>
          <p className="pt-plate__floor" role="status">
            <span className="pt-bars" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            <span data-testid="floor-line">{p.floorText}</span>
          </p>
        </div>
        <div className="pt-plate__body" ref={body}>
          {p.plate.prev ? <p className="pt-plate__prev" data-testid="plate-prev">{p.plate.prev}</p> : null}
          {p.plate.dots ? (
            <p className="pt-plate__line"><span className="pt-dots" aria-hidden="true"><i /><i /><i /></span></p>
          ) : (
            <p className="pt-plate__line" data-quiet={p.plate.quiet} data-testid="caption">{p.plate.line}</p>
          )}
        </div>
      </section>

      {p.typing ? (
        <form className="pt-type" onSubmit={send} data-testid="type-form">
          <label className="gm-sr" htmlFor="pt-type-field">{p.typeHint}</label>
          <input
            id="pt-type-field"
            ref={field}
            className="pt-type__field"
            data-testid="type-field"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={p.typeHint}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={600}
          />
          <GameKey tone={p.sendPrimary ? "gold" : "blue"} disabled={!p.sendable} data-testid="type-send" aria-label="Send" onClick={send}>
            <Glyph name="send" />
          </GameKey>
        </form>
      ) : p.note ? (
        <p className="pt-note" role="status" data-testid="consult-note">{p.note}</p>
      ) : null}

      <div className="pt-keys">
        <GameKey
          className="pt-keys__side"
          aria-label={p.typing ? "Close the keyboard" : "Type instead"}
          aria-pressed={p.typing}
          disabled={p.typeOnly}
          data-testid="type-key"
          onClick={p.onTyping}
        >
          <Glyph name="keys" />
        </GameKey>
        <GameKey
          tone={p.mic.primary ? "gold" : "blue"}
          size="lg"
          pulse={p.mic.primary && !p.mic.busy && !p.mic.disabled}
          busy={p.mic.busy}
          disabled={p.mic.disabled}
          className="pt-mic"
          data-testid="mic-key"
          onClick={p.onMic}
        >
          <Glyph name={p.mic.glyph} />
          {p.mic.label}
        </GameKey>
        <GameKey tone="danger" className="pt-keys__side" data-testid="end-key" onClick={p.onEnd}>
          End<span className="pt-keys__rest">&nbsp;consult</span>
        </GameKey>
      </div>

      <aside className="pt-board" aria-label="Clipboard">{board}</aside>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Chart" variant="sheet">
        {sheet ? board : null}
      </Sheet>
    </div>
  );
}
