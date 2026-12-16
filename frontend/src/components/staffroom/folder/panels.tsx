"use client";
/* A student's folder: the name block every tab opens with, and the four tabs after Summary
   (Stations, Topics, Sessions, Notes). Each is one full-width sheet in the folder. */
import { type CSSProperties, type Ref } from "react";
import type { StudentDetail } from "@/hooks/useAdmin";
import { plural } from "../format";
import {
  SESSIONS_READ_CAP, MIN_REVIEWS_FOR_WEAK, attemptsView, sessionsView, topicsView,
} from "../folderView";

export interface WhoProps {
  name: string;
  band: { band: "high" | "medium"; word: string } | null;
  discipline: { code: string; name: string } | null;
  compact?: boolean;
}

/** The page's one <h1>. Only the open tab renders, so exactly one of these is ever mounted. */
export function Who({ name, band, discipline, compact }: WhoProps) {
  return (
    <div className={`sr-folder-who${compact ? " sr-folder-who--compact" : ""}`}>
      <h1 id="sr-folder-name" data-testid="sr-folder-name">{name}</h1>
      {(band || discipline) && (
        <div className="sr-folder-tags">
          {band && <span className="sr-folder-band" data-band={band.band} data-testid="sr-folder-band">{band.word}</span>}
          {discipline && <span className="sr-folder-disc" data-testid="sr-folder-discipline">{discipline.code}</span>}
          {discipline?.name && <span>{discipline.name}</span>}
        </div>
      )}
    </div>
  );
}

/* ── Stations: every attempt ─────────────────────────────────────────────── */
export function StationsPanel({ data }: { data: StudentDetail }) {
  const { rows } = attemptsView(data.cases);
  return (
    <>
      <h2>Every station attempt <small>{rows.length ? `${plural(rows.length, "attempt")}, newest first` : "none yet"}</small></h2>
      {rows.length === 0 ? (
        <p className="sr-folder-quiet" data-testid="sr-folder-attempts-none">No station attempts yet.</p>
      ) : (
        <>
          <table className="sr-folder-table sr-folder-table--stack" data-testid="sr-folder-attempts">
            <caption className="sr-vh">Every station attempt, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Date</th><th scope="col">Station</th><th scope="col">Score</th>
                <th scope="col">Result</th><th scope="col">Sub-scores</th><th scope="col">Safety</th>
                <th scope="col">Missed critical steps</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} data-testid="sr-folder-attempt" data-passed={r.passed}>
                  <td data-k="Date" className="sr-num">{r.when}</td>
                  <td data-k="Station">{r.station}</td>
                  <td data-k="Score" className="sr-num">{r.score}</td>
                  <td data-k="Result" className={r.passed ? "sr-folder-pass" : undefined}>{r.passed ? "Passed" : "Not passed"}</td>
                  <td data-k="Sub-scores" className="sr-num" title={r.subTitle}>{r.sub}</td>
                  <td data-k="Safety" className={r.safety === "Unsafe" ? "sr-folder-unsafe" : undefined}>{r.safety}</td>
                  <td data-k="Missed critical steps">
                    {r.missed.length ? (
                      <ul className="sr-folder-missed">{r.missed.map((m, i) => <li key={i}>{m}</li>)}</ul>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* Two scoring eras store bare integers; the denominators carry the difference
              (caseGrade.ts), and this line says it where a hover can't be the only way. */}
          <p className="sr-folder-caption">
            Sub-scores are checklist · consultation and technique · judgement and safety, each out of
            what it was marked on. Before August 2026 the last two were out of 50 and the checklist
            scored nothing, so compare proportions across that date.
          </p>
        </>
      )}
    </>
  );
}

/* ── Topics: whatever the payload carries, each with its count ───────────── */
const fill = (pct: number) => ({ "--w": `${pct}%` }) as CSSProperties;

export function TopicsPanel({ data }: { data: StudentDetail }) {
  const t = topicsView(data);
  const empty = !t.cards.length && !t.retention.length && !t.weak.length && !t.missed.length;
  if (empty) {
    return (
      <>
        <h2>Topics</h2>
        <p className="sr-folder-quiet" data-testid="sr-folder-topics-none">No topic data yet.</p>
      </>
    );
  }
  return (
    <div className="sr-folder-cols">
      {t.cards.length > 0 && (
        <section aria-labelledby="sr-folder-h-cards" data-testid="sr-folder-flashcards">
          <h2 id="sr-folder-h-cards">Flashcards by topic <small>all time</small></h2>
          <ul className="sr-folder-bars">
            {t.cards.map((c) => (
              <li key={c.topic} className={`sr-folder-barrow${c.thin ? " sr-folder-barrow--thin" : ""}`} data-testid="sr-folder-flashcard">
                <span className="sr-folder-barrow-t">{c.topic}</span>
                <span className="sr-folder-bar" aria-hidden="true"><span style={fill(c.pct)} /></span>
                <span className="sr-folder-barrow-n sr-num">{c.pct}% · {c.correct} of {c.total}</span>
                {(c.weak || c.thin) && (
                  <span className="sr-folder-tag" data-tone={c.weak ? "weak" : "thin"}>{c.weak ? "Weak" : "Too few to judge"}</span>
                )}
              </li>
            ))}
          </ul>
          {/* Correct over REVIEWS, not cards: spaced repetition re-serves a missed card, so the
              count grows fastest for the students who study most. */}
          <p className="sr-folder-caption">
            Right answers out of answers given; a card answered again counts again. Under {MIN_REVIEWS_FOR_WEAK} answers is too few to judge.
          </p>
        </section>
      )}
      {t.retention.length > 0 && (
        <section aria-labelledby="sr-folder-h-ret" data-testid="sr-folder-retention">
          <h2 id="sr-folder-h-ret">Retention by topic <small>{plural(t.retention.length, "topic")}</small></h2>
          <ul className="sr-folder-bars">
            {t.retention.map((r) => (
              <li key={r.topic} className="sr-folder-barrow">
                <span className="sr-folder-barrow-t">{r.topic}</span>
                <span className="sr-folder-bar" aria-hidden="true"><span style={fill(r.pct)} /></span>
                <span className="sr-folder-barrow-n sr-num">{r.pct}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {t.weak.length > 0 && (
        <section aria-labelledby="sr-folder-h-weak" data-testid="sr-folder-weak">
          <h2 id="sr-folder-h-weak">Weak topics <small>{t.weak.length}</small></h2>
          <ul className="sr-folder-list">{t.weak.map((w) => <li key={w}>{w}</li>)}</ul>
        </section>
      )}
      {t.missed.length > 0 && (
        <section aria-labelledby="sr-folder-h-missed" data-testid="sr-folder-missed-findings">
          <h2 id="sr-folder-h-missed">Consistently missed <small>{t.missed.length}</small></h2>
          <ul className="sr-folder-list">{t.missed.map((m) => <li key={m}>{m}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

/* ── Sessions ────────────────────────────────────────────────────────────── */
export function SessionsPanel({ data }: { data: StudentDetail }) {
  const rows = sessionsView(data.sessions);
  const capped = rows.length >= SESSIONS_READ_CAP;
  return (
    <>
      <h2>Sessions <small>{rows.length ? `${capped ? `their last ${rows.length}` : plural(rows.length, "session")}, newest first` : "none yet"}</small></h2>
      {rows.length === 0 ? (
        <p className="sr-folder-quiet" data-testid="sr-folder-sessions-none">No sessions yet.</p>
      ) : (
        <table className="sr-folder-table" data-testid="sr-folder-sessions">
          <caption className="sr-vh">Sessions, newest first</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Topic</th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.key} data-testid="sr-folder-session">
                <td className="sr-num sr-folder-when">{s.when}{s.time && <span> {s.time}</span>}</td>
                <td>{s.topic}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ── Notes ───────────────────────────────────────────────────────────────── */
export type SaveState = "idle" | "saving" | "saved" | "error";

export function NotesPanel({
  note, onChange, onSave, state, dirty, inputRef,
}: {
  note: string;
  onChange: (v: string) => void;
  onSave: () => void;
  state: SaveState;
  dirty: boolean;
  inputRef: Ref<HTMLTextAreaElement>;
}) {
  // "Saved" only while the box still holds what was saved: typing on (even mid-save) is unsaved.
  const status = state === "saving" ? ""
    : state === "error" ? "Couldn't save the note. Try again."
    : dirty ? "Not saved yet"
    : state === "saved" ? "Saved" : "";
  return (
    <>
      <h2><label htmlFor="sr-folder-note-input">Staff note</label></h2>
      <textarea
        id="sr-folder-note-input"
        ref={inputRef}
        className="sr-folder-textarea"
        value={note}
        onChange={(e) => onChange(e.target.value)}
        rows={7}
        placeholder="Add a note about this student…"
        data-testid="sr-folder-note-input"
      />
      <div className="sr-folder-note-actions">
        <button
          type="button"
          className="sr-btn sr-btn--primary"
          onClick={onSave}
          disabled={state === "saving"}
          data-testid="sr-folder-note-save"
        >
          {state === "saving" ? "Saving…" : "Save note"}
        </button>
        <span
          className="sr-folder-note-status"
          role="status"
          data-state={state === "error" ? "error" : status === "Saved" ? "saved" : state === "saving" ? "saving" : "idle"}
          data-testid="sr-folder-note-status"
        >
          {status}
        </span>
      </div>
    </>
  );
}
