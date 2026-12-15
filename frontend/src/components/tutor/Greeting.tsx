"use client";
/* The board before a conversation: the greeting in big chalk, the five starters as index
 * cards under magnets, and the last three conversations as notes taped up to reopen. With no
 * saved conversation the notes block is not rendered at all: no empty state, no placeholder. */
import type { CSSProperties } from "react";
import type { StoredSession } from "@/aurora/lib/tutorSessions";
import { GameKey } from "@/components/game/GameKey.tsx";
import { cue } from "@/lib/feedback.ts";
import { STARTERS, ago, notePreview, starterText } from "./board.ts";
import { CornerDoodle, Squiggle, StarterIcon } from "./glyphs.tsx";

export function Greeting({
  greeting, firstName, sessions, onStarter, onResume,
}: {
  greeting: { before: string; after: string; sub: string };
  firstName: string;
  sessions: StoredSession[];
  /** A starter goes into the field. It never sends by itself. */
  onStarter: (text: string) => void;
  onResume: (s: StoredSession) => void;
}) {
  const recent = sessions.slice(0, 3);
  const now = Date.now();

  return (
    <div className="tu-body" data-testid="tutor-landing">
      <div className="tu-hello">
        <CornerDoodle />
        <p className="tu-hello__title tu-chalked" data-testid="tutor-hello">
          {greeting.before}<em>{firstName}<Squiggle /></em>{greeting.after}
        </p>
        <p className="tu-hello__sub">{greeting.sub}</p>
      </div>

      <h2 className="tu-h">Start with one of these</h2>
      <ul className="tu-cards" data-testid="tutor-starters">
        {STARTERS.map((s, i) => (
          <li key={s.glyph} style={{ "--i": i } as CSSProperties}>
            <button
              type="button"
              className="tu-card"
              data-testid="tutor-starter"
              onClick={() => {
                cue("tap");
                onStarter(starterText(s));
              }}
            >
              <span className="tu-card__ico"><StarterIcon glyph={s.glyph} /></span>
              <span>
                <span className="tu-card__line">{s.lines[0]}</span>
                <span className="tu-card__line">{s.lines[1]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {recent.length > 0 ? (
        <>
          <h2 className="tu-h">Pick up where you left off</h2>
          <ul className="tu-notes" data-testid="tutor-notes">
            {recent.map((s) => (
              <li key={s.id} className="tu-note" data-testid="tutor-note">
                <p className="tu-note__topic">{s.topic}</p>
                {notePreview(s.preview) ? <p className="tu-note__sum">{notePreview(s.preview)}</p> : null}
                <span className="tu-note__when">{ago(s.updatedAt, now)}</span>
                <GameKey onClick={() => onResume(s)} data-testid="tutor-resume">
                  Resume<span className="gm-sr">: {s.topic}</span>
                </GameKey>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
