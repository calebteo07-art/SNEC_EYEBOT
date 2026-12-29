"use client";
/* The card before a consult (docs/design-locks.md, "Patients, the voice consult"): who the
 * patient is, what the station is, what leaving costs, and where the student's voice goes,
 * all before the microphone is ever opened. It shows on every open and has no "seen" flag,
 * like the typed station's briefing it replaces. START is the tap the browser needs before
 * a page may listen or speak. Typed (the type-mode amendment), it says nothing is heard or
 * said out loud, has no "where your voice goes", and offers to talk instead. */
import { FORFEIT_LUMENS } from "@/aurora/lib/forfeitGuard";
import { GameKey } from "@/components/game/GameKey.tsx";
import { AUDIO_LINES, avatarOf, faultLine, type Look, type Mode } from "./consult.ts";
import { Glyph } from "./glyphs.tsx";
import { Patient } from "./Patient.tsx";

export interface BeforeProps {
  mode: Mode;
  name: string;
  age: number;
  complaint: string;
  procedure: string;
  minutes: number;
  look: Look;
  /** A reload interrupted this consult: START picks it up where it stopped. */
  resumed: boolean;
  canListen: boolean;
  canSpeak: boolean;
  onStart: () => void;
  /** Switch this card to talking. Absent when the browser cannot listen. */
  onTalk?: () => void;
  onBack: () => void;
}

const IDLE = avatarOf("none", "calm", false);

export function Before(p: BeforeProps) {
  const typed = p.mode === "type";
  return (
    <div className="pt-doc" data-testid="consult-before" data-mode={p.mode}>
      <section className="gm-panel pt-card" aria-labelledby="pt-before-name">
        <p className="gm-ribbon pt-card__ribbon">{typed ? "Typed consult" : "Voice consult"}</p>

        <div className="pt-card__who">
          {/* The picture is named on its frame, and the drawing inside is decorative: the card's page
              scrolls on a short screen, and the drawing's parts are positioned. */}
          <div className="pt-card__face" role="img" aria-label={`${p.name}, the patient`}>
            <Patient look={p.look} state={IDLE} name={p.name} decorative />
          </div>
          <div className="pt-card__id">
            <h1 className="pt-card__name" id="pt-before-name">{p.name}, {p.age}</h1>
            <p className="pt-card__says">{p.complaint}</p>
          </div>
        </div>

        {p.resumed ? (
          <p className="pt-card__note" data-testid="resumed-note">
            You were part-way through this consult. Everything said so far, your ticks, your handover and the clock are kept.
          </p>
        ) : null}

        <ul className="pt-card__facts">
          <li><Glyph name="chart" /><span><b>{p.procedure}</b>. Take the history and do the steps, in order.</span></li>
          {typed ? (
            <li><Glyph name="keys" /><span>Type as you would talk in clinic. {p.name} writes back. No microphone, and nothing is said out loud.</span></li>
          ) : (
            <li><Glyph name="talk" /><span>Talk as you would in clinic. {p.name} answers out loud, and you can cut in.</span></li>
          )}
          <li><Glyph name="hand" /><span>A step done with your hands has its own key beside Iris.</span></li>
          {p.minutes > 0 ? (
            <li><Glyph name="clock" /><span>About {p.minutes} minutes. The clock is for pace: nothing stops when it runs out.</span></li>
          ) : null}
          <li><Glyph name="end" /><span>Once you start, leaving before you submit forfeits {FORFEIT_LUMENS} Lumens.</span></li>
        </ul>

        {typed ? (
          p.onTalk ? (
            <div className="pt-switch">
              <span>Rather say it out loud?</span>
              <GameKey data-testid="talk-instead" onClick={p.onTalk}>
                <Glyph name="mic" />
                Talk instead
              </GameKey>
            </div>
          ) : null
        ) : (
          <div className="pt-card__audio">
            <h2>Where your voice goes</h2>
            <ul>
              {AUDIO_LINES.map((line) => <li key={line}>{line}</li>)}
            </ul>
            {!p.canListen ? <p data-testid="before-fault">{faultLine("unsupported")}</p> : null}
            {!p.canSpeak ? <p>This device has no voice, so the patient&rsquo;s answers show as captions only.</p> : null}
          </div>
        )}

        <div className="pt-card__keys">
          <GameKey tone="cream" data-testid="before-back" onClick={p.onBack}>
            <Glyph name="back" />
            <span className="pt-card__rest">Patients</span>
          </GameKey>
          <GameKey tone="gold" size="lg" pulse data-testid="start-key" onClick={p.onStart}>
            <Glyph name={p.canListen && !typed ? "mic" : "keys"} />
            {p.resumed ? "Carry on" : "Start consult"}
          </GameKey>
        </div>
      </section>
    </div>
  );
}
