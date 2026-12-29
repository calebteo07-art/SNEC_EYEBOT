"use client";
/* The consult room while a consult is on: the bar, the stage with the patient under the lamp,
 * Iris and the hands key, the caption plate, the keys and the clipboard (docs/design-locks.md,
 * "Patients, the voice consult").
 *
 * Presentational. Everything it shows is handed in already decided by the engine
 * (useConsult) and the pure rules (consult.ts), so the same component is what the harness
 * drives and what the static preview draws. It owns three things only: which page of the
 * clipboard is open on a phone, the words being typed, and where the script is scrolled.
 *
 * In type mode (`mode="type"`) the caption plate becomes the whole script and one compose row
 * (TALK, the field, SEND, END) takes the place of the keys. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { autogrow } from "@/aurora/lib/autogrow";
import { GameKey } from "@/components/game/GameKey.tsx";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { Clipboard, type PhaseRows, type SaidRow } from "./Clipboard.tsx";
import type { AvatarState, Floor, Look, Mode, Phase, Plate } from "./consult.ts";
import { Glyph, type GlyphName } from "./glyphs.tsx";
import { GradeCard } from "./GradeCard.tsx";
import { Patient } from "./Patient.tsx";
import { LampLight, Room } from "./Room.tsx";

export type IrisMood = "idle" | "cheer" | "wave";

const IRIS: Record<IrisMood, string> = {
  idle: "/brand/iris.png",
  cheer: "/brand/poses/groove.webp",
  wave: "/brand/poses/wave.webp",
};

export interface HandKey { id: string; label: string; primary: boolean }

/* The typed field grows to four lines, then scrolls. */
const FIELD_MAX = 96;

export interface ConsultRoomProps {
  mode: Mode;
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
  /** What the skip valve's key says, and whether it is checking the student's work. */
  skipLabel: string;
  skipBusy: boolean;
  /* ── Type mode only. ── */
  /** Every line said so far, in order, each named. */
  script: SaidRow[];
  /** The patient's reply is on its way or arriving. */
  replying: boolean;
  /** Iris is grading a technique. */
  marking: boolean;
  /** Who the typed words go to: "To Mr Lim", or "To Iris" during an assessed step. */
  typeTo: string;
  /** The browser can listen, so TALK is offered. */
  canTalk: boolean;
  /** The student's own turn: the mode may switch now. */
  canSwitch: boolean;
  onTalk: () => void;
}

export function ConsultRoom(p: ConsultRoomProps) {
  const typed = p.mode === "type";
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLOListElement>(null);

  // The field takes the keyboard when it opens, and gives it up nowhere else.
  useEffect(() => {
    if (p.typing && !typed) field.current?.focus();
  }, [p.typing, typed]);
  // Typed: the field is the keyboard's home when its addressee changes. Not on a touch screen,
  // where taking focus would raise the keyboard over the patient unasked.
  useEffect(() => {
    if (typed && window.matchMedia("(pointer: fine)").matches) area.current?.focus();
  }, [typed, p.typeTo]);
  useLayoutEffect(() => { if (typed) autogrow(area.current, FIELD_MAX); }, [typed, draft]);

  // The script keeps the start of its newest entry in view: a long grade card or reply is
  // read from its top, a short one sits at the foot.
  const lastText = p.script.length ? p.script[p.script.length - 1].text : "";
  useLayoutEffect(() => {
    const el = log.current;
    const last = el?.lastElementChild as HTMLElement | null | undefined;
    if (!el || !last) return;
    const pad = 12;
    const top = last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    el.scrollTop = Math.max(0, top - pad - Math.max(0, el.clientHeight - last.offsetHeight - 2 * pad));
  }, [typed, p.script.length, lastText, p.replying, p.marking]);
  // A long reply keeps its newest words in view.
  useEffect(() => {
    const el = body.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.plate.line]);
  // Only the pose on show is in the page; the others are fetched ahead so a swap never blinks.
  useEffect(() => {
    for (const src of Object.values(IRIS)) new Image().src = src;
  }, []);

  const send = (e?: { preventDefault(): void }) => {
    e?.preventDefault();
    const text = draft.trim();
    // Words typed while the patient is still answering are kept in the field, not thrown away.
    if (!text || !p.sendable) return;
    if (p.onSend(text)) setDraft("");
  };
  // Enter sends; Shift+Enter is a new line; a word still being composed (an IME) is not sent.
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    send(e);
  };

  const board = <Clipboard procedure={p.procedure} phases={p.phases} done={p.done} total={p.total} said={p.said} />;

  return (
    <div
      className="pt"
      data-testid="consult"
      data-mode={p.mode}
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
        {typed ? <span className="pt-badge" data-testid="typed-badge"><Glyph name="keys" />Typed</span> : null}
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
              <button type="button" className="pt-skip" data-testid="skip-step" disabled={p.skipBusy} onClick={p.onSkip}>{p.skipLabel}</button>
            ) : null}
          </div>
        </div>
      ) : null}

      {typed ? (
        <section className="pt-plate pt-log" aria-label="What has been said" data-testid="plate" data-who={p.plate.who}>
          <div className="pt-plate__head">
            <span className="pt-plate__who" data-who={p.plate.who} data-testid="plate-who"><span>{p.plate.name}</span></span>
            <p className="pt-plate__floor" role="status"><span data-testid="floor-line">{p.floorText}</span></p>
          </div>
          <Script rows={p.script} name={p.patientName} replying={p.replying} marking={p.marking} list={log} />
        </section>
      ) : (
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
      )}

      {typed ? (
        <form className="pt-compose" onSubmit={send} data-testid="type-form">
          {p.note ? <p className="pt-note" role="status" data-testid="consult-note">{p.note}</p> : null}
          {p.canTalk ? (
            <GameKey className="pt-compose__talk" aria-label="Talk instead" disabled={!p.canSwitch} data-testid="talk-key" onClick={p.onTalk}>
              <Glyph name="mic" />
              <span className="pt-compose__rest">Talk</span>
            </GameKey>
          ) : null}
          <label className="pt-typebox" htmlFor="pt-type-area">
            <span className="pt-typebox__to" data-testid="type-to">{p.typeTo}</span>
            <textarea
              id="pt-type-area"
              ref={area}
              rows={1}
              data-testid="type-field"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              placeholder={p.typeHint}
              autoComplete="off"
              enterKeyHint="send"
              maxLength={600}
            />
          </label>
          <GameKey
            className="pt-compose__send"
            tone={draft.trim() && p.sendable ? "gold" : "blue"}
            pulse={!!draft.trim() && p.sendable}
            disabled={!p.sendable || !draft.trim()}
            data-testid="type-send"
            onClick={send}
          >
            <Glyph name="send" />
            <span className="pt-compose__rest">Send</span>
          </GameKey>
          <GameKey tone="danger" className="pt-compose__end" data-testid="end-key" onClick={p.onEnd}>
            End<span className="pt-keys__rest">&nbsp;consult</span>
          </GameKey>
        </form>
      ) : (
        <>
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
        </>
      )}

      <aside className="pt-board" aria-label="Clipboard">{board}</aside>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Chart" variant="sheet">
        {sheet ? board : null}
      </Sheet>
    </div>
  );
}

/* Type mode's script: every line, newest at the foot, each named. A script on the room's plate,
   not chat bubbles. The reply still arriving is the one line being written: its words as they
   stream, or Iris's thinking dots before the first. */
function Script({ rows, name, replying, marking, list }: {
  rows: SaidRow[]; name: string; replying: boolean; marking: boolean; list: RefObject<HTMLOListElement | null>;
}) {
  const last = rows[rows.length - 1];
  const emptyReply = replying && last?.who === "patient" && last.text === "";
  const drawn = emptyReply ? rows.slice(0, -1) : rows;
  const writing = replying && !emptyReply && last?.who === "patient";
  const waiting = replying && !writing;
  return (
    <ol className="pt-log__lines" aria-live="polite" aria-label="Script" ref={list} data-testid="log">
      {drawn.length === 0 && !waiting ? <li className="pt-log__empty">Nothing has been said yet.</li> : null}
      {drawn.map((r, i) => {
        const now = writing && i === drawn.length - 1;
        return (
          <li key={r.id} data-who={r.who} data-grade={r.grade ? "true" : undefined} aria-busy={now || undefined} data-testid="log-line">
            <b>{r.name}</b>
            <div>
              {r.grade ? <GradeCard grade={r.grade} /> : r.text}
              {now ? <span className="pt-caret" aria-hidden="true" /> : null}
            </div>
          </li>
        );
      })}
      {waiting ? (
        <li data-who="patient" aria-busy="true" data-testid="log-waiting">
          <b>{name}</b>
          <div><span className="pt-dots" aria-hidden="true"><i /><i /><i /></span><span className="gm-sr">{name} is thinking</span></div>
        </li>
      ) : null}
      {marking ? (
        <li data-who="iris" aria-busy="true" data-testid="log-marking">
          <b>Iris</b>
          <div><span className="pt-dots" aria-hidden="true"><i /><i /><i /></span><span className="gm-sr">Iris is marking your technique</span></div>
        </li>
      ) : null}
    </ol>
  );
}
