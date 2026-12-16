"use client";
/* A student's folder (docs/design-locks.md, "The staff room"): the weekly one-to-one, a manila
   folder open on an ash desk with its tabs on the edge (Summary · Stations · Topics · Sessions
   · Notes). It replaces the console's student modal and keeps everything it did: the insight
   mapping into the two report builders, the attempts ledger fetched only on a download click,
   the AI summary only on its own click (a paid call), and a note draft that survives the 30 s
   poll because it is seeded once per student. */
import {
  useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject,
} from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useAtRisk, useStudentDetail, type StudentDetail } from "@/hooks/useAdmin";
import { AttemptsChart, DaysActiveChart, ScaleBar } from "./charts";
import { Failed, Freshness } from "./states";
import { Icon } from "./icons";
import { plural } from "./format";
import {
  PASS_MARK, attemptsTitle, attemptsView, bandFor, daysActiveView, disciplineOfRole, factsView,
  findingsView, folderName, lastPoints, scaleViews, trajectoryWords,
} from "./folderView";
import { NotesPanel, SessionsPanel, StationsPanel, TopicsPanel, Who, type SaveState, type WhoProps } from "./folder/panels";
import { downloadOsceDossier, downloadStudentReport, draftSummary, saveStaffNote } from "./folder/reports";

const TABS = [
  { key: "summary", label: "Summary" },
  { key: "stations", label: "Stations" },
  { key: "topics", label: "Topics" },
  { key: "sessions", label: "Sessions" },
  { key: "notes", label: "Notes" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** Width decides how many station dots fit with their numbers; never the pointer. */
const NARROW = "(max-width: 700px)";
function useNarrow() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

/** The AI summary lives with the folder, not the Summary tab: it is a paid call, so opening
    another tab and coming back must not lose it or invite a second one. */
interface Draft { text: string; busy: boolean; failed: boolean; run: () => void }
function useDraft(studentId: string): Draft {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Only on the click, never on open, and once per folder once it answers.
  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setText(await draftSummary(studentId));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return { text, busy, failed, run };
}

/** Keyed by the id, so moving from one student's folder to another's starts clean: no note
    draft, AI summary or open tab carries over to the wrong student. */
export function Folder({ studentId }: { studentId: string }) {
  return <StudentFolder key={studentId} studentId={studentId} />;
}

function StudentFolder({ studentId }: { studentId: string }) {
  const detailQ = useStudentDetail(studentId || null);
  const atRisk = useAtRisk();
  const qc = useQueryClient();
  const data = detailQ.data;
  // A failed refetch after a good read keeps the folder (Freshness says so in the crumbs);
  // only a failed FIRST read stands in for it.
  const has = data !== undefined;
  const failedFirst = !has && detailQ.isError;

  const [tab, setTab] = useState<TabKey>("summary");
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [focusNote, setFocusNote] = useState(false);

  const draft = useDraft(studentId);
  const [note, setNote] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  // Seed the editable note once per student, NOT on every poll. useStudentDetail refetches
  // every 30 s and a refetch resolves to a new object even when the note hasn't changed, so
  // re-seeding on every `data` would overwrite a half-written note with the server's copy.
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (data && seededFor.current !== studentId) {
      setNote(data.supervisor_note ?? "");
      seededFor.current = studentId;
    }
  }, [data, studentId]);

  useEffect(() => {
    if (focusNote && tab === "notes") {
      noteRef.current?.focus();
      setFocusNote(false);
    }
  }, [focusNote, tab]);

  const crumbsDiscipline = data ? disciplineOfRole(data.role) : null;
  const crumbs = (
    <div className="sr-folder-crumbs">
      <Link href="/admin/students" className="sr-link sr-folder-slip" data-testid="sr-folder-back">
        <Icon name="left" />
        <span>Students</span>
      </Link>
      {crumbsDiscipline && (
        <span className="sr-folder-slip" data-testid="sr-folder-crumb-discipline">
          {crumbsDiscipline.code}{crumbsDiscipline.name ? ` · ${crumbsDiscipline.name}` : ""}
        </span>
      )}
      {data && (
        <span className="sr-folder-slip">
          <Freshness queries={[detailQ]} />
        </span>
      )}
    </div>
  );

  // /detail never answers null: an unknown id gets an empty payload. Every signed-in student
  // has a consent row with an email, so no email and no name means nobody, not a blank folder
  // whose "Save note" would report Saved over a row that doesn't exist.
  const missing = !studentId || data === null || (!!data && !(data.email || "").trim() && !(data.full_name || "").trim());
  let body;
  if (missing) {
    body = (
      <div className="sr-folder-missing" data-testid="sr-folder-missing">
        <h1>No student with this id</h1>
        <p>The link may be old, or the account may have been removed.</p>
        <Link href="/admin/students" className="sr-link">
          <Icon name="left" />
          <span>Back to Students</span>
        </Link>
      </div>
    );
  } else if (failedFirst) {
    body = (
      <div data-testid="sr-folder-failed">
        <h1 className="sr-vh">Student folder</h1>
        <Failed what="this student's folder" onRetry={() => detailQ.refetch()} />
      </div>
    );
  } else {
    body = (
      // The same <article> while loading and once loaded, so the folder opens once per mount:
      // the open class arrives with the first data and stays through every refetch.
      <article
        className={`sr-folder${has ? " sr-folder--open" : ""}`}
        aria-busy={has ? undefined : true}
        aria-labelledby="sr-folder-name"
        data-testid="sr-folder"
      >
        {data ? (
          <Opened
            data={data}
            band={bandFor(atRisk.data, studentId)}
            tab={tab}
            onTab={setTab}
            tabRefs={tabRefs}
            note={note}
            onNote={(v) => { setNote(v); if (saveState !== "saving") setSaveState("idle"); }}
            saveState={saveState}
            noteRef={noteRef}
            draft={draft}
            onEditNote={() => { setTab("notes"); setFocusNote(true); }}
            onSaveNote={async () => {
              setSaveState("saving");
              try {
                await saveStaffNote(studentId, note);
                // The Summary's read-only copy shows what is saved, at once rather than on the
                // next poll. The draft is not re-seeded by this (seededFor).
                qc.setQueryData<StudentDetail | null>(["admin", "student", studentId],
                  (old) => (old ? { ...old, supervisor_note: note } : old));
                setSaveState("saved");
              } catch {
                setSaveState("error");
              }
            }}
          />
        ) : (
          <BlankFolder />
        )}
      </article>
    );
  }

  return (
    <div className="sr-folder-desk" data-testid="sr-folder-desk">
      <div className="sr-page">
        {/* The missing slip carries its own way back; the crumbs would only repeat it. */}
        {!missing && crumbs}
        {body}
      </div>
    </div>
  );
}

/** Loading: the folder in place with blank paper on it, no spinner. */
function BlankFolder() {
  return (
    <>
      <h1 id="sr-folder-name" className="sr-vh">Opening the student&apos;s folder</h1>
      <div className="sr-folder-tabs" aria-hidden="true">
        {TABS.map((t) => <span key={t.key} className="sr-folder-tab sr-folder-tab--blank" />)}
      </div>
      <div className="sr-folder-cover">
        <div className="sr-folder-spread">
          {[0, 1].map((i) => (
            <div key={i} className="sr-folder-sheet sr-blank sr-folder-blank">
              <div className="sr-blank-line sr-folder-blank-line--title" />
              <div className="sr-blank-line" />
              <div className="sr-blank-line sr-folder-blank-line--short" />
              <div className="sr-blank-line" />
              <div className="sr-blank-line sr-folder-blank-line--short" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

interface OpenedProps {
  data: StudentDetail;
  band: WhoProps["band"];
  tab: TabKey;
  onTab: (t: TabKey) => void;
  tabRefs: RefObject<Partial<Record<TabKey, HTMLButtonElement | null>>>;
  note: string;
  onNote: (v: string) => void;
  saveState: SaveState;
  noteRef: RefObject<HTMLTextAreaElement | null>;
  draft: Draft;
  onEditNote: () => void;
  onSaveNote: () => void;
}

function Opened(p: OpenedProps) {
  const { data, tab } = p;
  const who: WhoProps = { name: folderName(data), band: p.band, discipline: disciplineOfRole(data.role) };
  const counts: Partial<Record<TabKey, { n: number; unit: string }>> = {
    stations: { n: data.cases?.length ?? 0, unit: "attempt" },
    sessions: { n: data.sessions?.length ?? 0, unit: "session" },
  };

  // A real tablist: arrows move and open (automatic activation), Home and End jump.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.key === tab);
    const j = e.key === "ArrowRight" ? (i + 1) % TABS.length
      : e.key === "ArrowLeft" ? (i - 1 + TABS.length) % TABS.length
      : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (j === null) return;
    e.preventDefault();
    p.onTab(TABS[j].key);
    p.tabRefs.current[TABS[j].key]?.focus();
  };

  return (
    <>
      <div className="sr-folder-tabs" role="tablist" aria-label={`${who.name}'s folder`} onKeyDown={onKeyDown} data-testid="sr-folder-tabs">
        {TABS.map((t) => {
          const on = t.key === tab;
          const c = counts[t.key];
          return (
            <button
              key={t.key}
              ref={(el) => { p.tabRefs.current[t.key] = el; }}
              type="button"
              role="tab"
              id={`sr-folder-tab-${t.key}`}
              aria-selected={on}
              aria-controls={`sr-folder-panel-${t.key}`}
              tabIndex={on ? 0 : -1}
              className="sr-folder-tab"
              onClick={() => p.onTab(t.key)}
              data-testid={`sr-folder-tab-${t.key}`}
            >
              {t.label}
              {c && c.n > 0 && (
                <span className="sr-folder-tabnum sr-num">
                  {c.n}<span className="sr-vh"> {c.n === 1 ? c.unit : `${c.unit}s`}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="sr-folder-cover">
        {TABS.map((t) => (
          // Every panel exists so each tab's aria-controls resolves; only the open one has
          // content, which also keeps the page at exactly one <h1>.
          <div
            key={t.key}
            role="tabpanel"
            id={`sr-folder-panel-${t.key}`}
            aria-labelledby={`sr-folder-tab-${t.key}`}
            hidden={t.key !== tab}
            className={t.key === "summary" ? "sr-folder-spread" : "sr-folder-single"}
            data-testid={`sr-folder-panel-${t.key}`}
          >
            {t.key === tab && (t.key === "summary"
              ? <Summary data={data} who={who} note={p.note} draft={p.draft} onEditNote={p.onEditNote} />
              : (
                <section className="sr-folder-sheet">
                  <Who {...who} compact />
                  {t.key === "stations" && <StationsPanel data={data} />}
                  {t.key === "topics" && <TopicsPanel data={data} />}
                  {t.key === "sessions" && <SessionsPanel data={data} />}
                  {t.key === "notes" && (
                    <NotesPanel
                      note={p.note}
                      onChange={p.onNote}
                      onSave={p.onSaveNote}
                      state={p.saveState}
                      dirty={p.note !== (data.supervisor_note ?? "")}
                      inputRef={p.noteRef}
                    />
                  )}
                </section>
              ))}
          </div>
        ))}
      </div>
    </>
  );
}

/* ── Summary: who and what to do on the left, the numbers on the right ───── */
function Summary({
  data, who, note, draft, onEditNote,
}: { data: StudentDetail; who: WhoProps; note: string; draft: Draft; onEditNote: () => void }) {
  const facts = factsView(data);
  const findings = findingsView(data.insight);
  const saved = (data.supervisor_note ?? "").trim();
  return (
    <>
      <section className="sr-folder-sheet sr-folder-sheet--l" aria-label="Who and what to do">
        <span className="sr-folder-clip" aria-hidden="true" />
        <Who {...who} />
        <dl className="sr-folder-facts" data-testid="sr-folder-facts">
          {facts.map((f) => (
            <div key={f.key} data-fact={f.key}>
              <dt>{f.k}</dt>
              <dd className="sr-num">{f.v}{f.sub && <small>{f.sub}</small>}</dd>
            </div>
          ))}
        </dl>

        <div className="sr-folder-note" data-testid="sr-folder-note">
          <div className="sr-folder-note-k">
            <span>Staff note</span>
            <button type="button" className="sr-linkbtn" onClick={onEditNote} data-testid="sr-folder-note-edit">
              {saved ? "Edit" : "Add a note"}
            </button>
          </div>
          <p>{saved || "No note yet."}</p>
        </div>

        <h2>What to do</h2>
        {findings === null ? (
          <p className="sr-folder-quiet" data-testid="sr-folder-findings-none">
            No findings: this student&apos;s analysis couldn&apos;t be put together just now. The folder
            refreshes every 30 seconds, so it usually clears on its own.
          </p>
        ) : findings.length === 0 ? (
          <p className="sr-folder-quiet" data-testid="sr-folder-findings-empty">
            Nothing to act on yet: no finding clears the bar on what they&apos;ve done so far.
          </p>
        ) : (
          <ol className="sr-folder-findings" data-testid="sr-folder-findings">
            {findings.map((f) => (
              <li key={`${f.kind}-${f.n}`} className="sr-folder-finding" data-kind={f.kind} data-testid="sr-folder-finding">
                <span className="sr-folder-finding-n" aria-hidden="true">{f.n}</span>
                <p className="sr-folder-claim">
                  {f.safety && <span className="sr-folder-crit" data-testid="sr-folder-safety">SAFETY</span>}
                  {f.claim}
                </p>
                <p className="sr-folder-ev">{f.evidence}</p>
                <p className="sr-folder-act"><b>Next</b> {f.next}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="sr-folder-sheet sr-folder-sheet--r" aria-label="Their numbers">
        <Level data={data} />
        <Stations data={data} />
        <DaysActive data={data} />
        <Reports data={data} note={note} draft={draft} />
      </section>
    </>
  );
}

function Level({ data }: { data: StudentDetail }) {
  const scales = scaleViews(data.mastery);
  return (
    <>
      <h2 className="sr-folder-h-first">Their level <small>out of 100</small></h2>
      {scales.length === 0 ? (
        // Null when the mastery reads failed, or when this account isn't in the student
        // cohort at all (a promoted trainer is on the roster but not in the population).
        // Neither is "scored 0 against their peers".
        <p className="sr-folder-quiet" data-testid="sr-folder-level-none">
          No comparison with the cohort: either the cohort figures couldn&apos;t be read just now, or
          this account isn&apos;t counted in the student cohort (staff aren&apos;t).
        </p>
      ) : (
        scales.map((s) => (
          <div key={s.key} className="sr-folder-scale" data-scale={s.key} data-testid="sr-folder-scale">
            <div className="sr-folder-scale-k">
              {s.label}
              <span className="sr-folder-scale-v sr-num" data-testid="sr-folder-scale-value">{s.valueLabel}</span>
            </div>
            <div className="sr-folder-scale-m">
              <ScaleBar value={s.value} cohort={s.cohort} label={s.aria} />
              <p className="sr-folder-scale-cmp" data-testid="sr-folder-scale-sentence">{s.sentence}</p>
            </div>
          </div>
        ))
      )}
    </>
  );
}

function Stations({ data }: { data: StudentDetail }) {
  const narrow = useNarrow();
  const { points, legacy } = attemptsView(data.cases);
  const { shown, total } = lastPoints(points, narrow ? 6 : 12);
  const trajectory = trajectoryWords(data.insight);
  return (
    <>
      <h2>
        Station scores
        <small>{total === 0 ? "none scored yet" : shown.length < total ? `last ${shown.length} of ${total} scored attempts` : plural(total, "scored attempt")}</small>
      </h2>
      {total === 0 ? (
        <p className="sr-folder-quiet" data-testid="sr-folder-stations-none">No scored stations yet.</p>
      ) : (
        <>
          <div className="sr-folder-legend">
            <span className="sr-folder-key sr-folder-key--passed">Passed</span>
            <span className="sr-folder-key sr-folder-key--not">Not passed</span>
            {trajectory && <span className="sr-folder-traj" data-testid="sr-folder-trajectory">{trajectory}</span>}
          </div>
          <AttemptsChart data={shown} title={attemptsTitle(shown)} pass={PASS_MARK} testId="sr-folder-attempts-chart" />
        </>
      )}
      {legacy > 0 && (
        <p className="sr-folder-caption">
          {plural(legacy, "older attempt")} {legacy === 1 ? "was" : "were"} scored out of 40, so {legacy === 1 ? "it isn't" : "they aren't"} drawn here; see Stations.
        </p>
      )}
    </>
  );
}

function DaysActive({ data }: { data: StudentDetail }) {
  const { weeks, title, gap } = daysActiveView(data);
  if (!weeks.length) return null;
  return (
    <>
      <h2>Days active each week <small>last {weeks.length} weeks</small></h2>
      <DaysActiveChart data={weeks} title={title} testId="sr-folder-days-chart" />
      <p className="sr-folder-caption" data-testid="sr-folder-days-caption">
        A day counts once when it has a session or a finished station, on Singapore dates; weeks
        start on Monday.{gap ? ` ${gap}` : ""}
      </p>
    </>
  );
}

function Reports({ data, note, draft }: { data: StudentDetail; note: string; draft: Draft }) {
  const [busy, setBusy] = useState<"report" | "dossier" | null>(null);
  const [dlFailed, setDlFailed] = useState(false);
  const ready = !!data.insight;

  const get = async (kind: "report" | "dossier") => {
    setBusy(kind);
    setDlFailed(false);
    try {
      if (kind === "report") await downloadStudentReport(data, note);
      else await downloadOsceDossier(data);
    } catch {
      setDlFailed(true);
    }
    setBusy(null);
  };

  const basis = data.insights?.findings ?? [];
  return (
    <>
      <h2>Reports</h2>
      <div className="sr-folder-dl">
        <button type="button" className="sr-btn" onClick={() => get("report")} disabled={!ready || busy !== null} data-testid="sr-folder-report">
          <Icon name="down" />
          <span>{busy === "report" ? "Preparing…" : "Student report"}</span>
        </button>
        <button type="button" className="sr-btn" onClick={() => get("dossier")} disabled={!ready || busy !== null} data-testid="sr-folder-dossier">
          <Icon name="down" />
          <span>{busy === "dossier" ? "Preparing…" : "OSCE dossier"}</span>
        </button>
        {!draft.text && (
          <button type="button" className="sr-btn" onClick={draft.run} disabled={draft.busy} data-testid="sr-folder-draft">
            {draft.busy ? "Drafting…" : draft.failed ? "Try the summary again" : "Draft a summary in words"}
          </button>
        )}
      </div>
      {!ready && (
        <p className="sr-folder-quiet sr-folder-off" data-testid="sr-folder-reports-off">
          The two reports are off: this student&apos;s analysis couldn&apos;t be put together, and a report
          built without it would print &ldquo;no data yet&rdquo; lines that read as findings about the
          student. The folder refreshes every 30 seconds, so this usually clears on its own.
        </p>
      )}
      <p className="sr-folder-warn">
        Reports hold student data: on a shared computer, delete the file after printing. The summary
        is written by AI; check it before you share it.
      </p>
      <div aria-live="polite">
        {dlFailed && (
          <p className="sr-folder-error" data-testid="sr-folder-report-error">Couldn&apos;t build that report just now. Try again.</p>
        )}
        {draft.failed && (
          <p className="sr-folder-error" data-testid="sr-folder-draft-error">Couldn&apos;t draft the summary just now.</p>
        )}
        {draft.text && (
          <div className="sr-folder-ai" data-testid="sr-folder-summary">
            <p className="sr-folder-ai-k">Written by AI · check it before you share it</p>
            <p>{draft.text}</p>
          </div>
        )}
      </div>
      {basis.length > 0 && (
        <details className="sr-folder-basis" data-testid="sr-folder-basis">
          <summary>What the AI summary uses</summary>
          <ul>
            {basis.map((f, i) => <li key={i}><b>{f.feature}</b> {f.text}</li>)}
          </ul>
        </details>
      )}
    </>
  );
}
