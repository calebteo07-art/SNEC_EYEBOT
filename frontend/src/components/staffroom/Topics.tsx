"use client";
/* Topics (docs/design-locks.md, "The staff room"): the whiteboard at full size. Every
   confident topic group ranked, with stations passed (count and a thin bar), safety fails and
   recall, each with its count, and its most missed step; thin groups unranked beneath. Beside
   it, the AI cohort summary exactly as it loads today and the most missed steps.

   The data is useCohortAnalytics, which follows the discipline switch, over 30 or 90 days.
   The total line is topicTotals over every group, the same sum Today's printout prints. */
import { useState, type CSSProperties, type ReactNode } from "react";
import { useCohortAnalytics, useCohortInsight, type CohortAnalytics, type TopicGroupRow } from "@/hooks/useAdmin";
import { flashcardOk } from "@/aurora/components/admin/cohortAnalyticsView";
import { AllDisciplines, DisciplineSwitch, useDiscipline } from "./discipline";
import { Failed, Freshness } from "./states";
import { plural } from "./format";
import {
  NO_DATA, fraction, missLine, missedSteps, passedOf, recallOf, safetyOf, topicSections, topicTotals, totalsLine,
} from "./topicsView";

const WINDOWS = [30, 90] as const;
type Days = (typeof WINDOWS)[number];

export function Topics() {
  const { discipline } = useDiscipline();
  const [days, setDays] = useState<Days>(30);
  const analytics = useCohortAnalytics(discipline, days);
  const insight = useCohortInsight();
  // Data from the last good read: a failed refresh keeps it (the header says so), and a
  // switch of discipline or window clears it, so one never shows under the other's label.
  const data = analytics.data;
  const failed = analytics.isError && data === undefined;

  return (
    <div className="sr-wall" data-testid="sr-topics">
      <div className="sr-page">
        <div className="sr-head">
          <h1>Topics</h1>
          {data && <span className="sr-meta sr-num" data-testid="sr-topics-students">{plural(data.totals.students_in_pool, "student")}</span>}
          <Freshness queries={[analytics]} />
          <div className="sr-seg sr-tp-window" role="group" aria-label="Window" data-testid="sr-topics-window">
            {WINDOWS.map((d) => (
              <button key={d} type="button" aria-pressed={days === d} data-days={d} onClick={() => setDays(d)}>
                {d} days
              </button>
            ))}
          </div>
        </div>
        <DisciplineSwitch phone />

        <div className="sr-tp">
          <section className="sr-tp-wb" aria-labelledby="sr-tp-title" aria-busy={!data && !failed} data-testid="sr-topics-board">
            <div className="sr-tp-face">
              <h2 id="sr-tp-title">Every topic, last {days} days</h2>
              {data ? (
                <Board data={data} days={days} />
              ) : failed ? (
                <Failed what="the topics" onRetry={() => analytics.refetch()} />
              ) : (
                <BlankRows />
              )}
            </div>
          </section>

          <div className="sr-tp-side">
            {/* As it loads today: fetched once, never polled, "" on any failure, and hidden
                while empty. It covers the whole cohort, so it wears All disciplines. No
                button here asks for another one: each is a paid AI call. */}
            {insight.data ? (
              <section className="sr-tp-sheet" aria-labelledby="sr-tp-ai" data-testid="sr-topics-insight">
                <div className="sr-tp-lh">
                  <h2 id="sr-tp-ai">The cohort in words</h2>
                  <AllDisciplines />
                </div>
                <p className="sr-tp-ai">{insight.data}</p>
                <p className="sr-tp-warn">Written by AI. Check it before you share it.</p>
              </section>
            ) : null}
            {!failed && (
              <section className="sr-tp-sheet" aria-labelledby="sr-tp-ms" aria-busy={!data} data-testid="sr-topics-steps">
                <div className="sr-tp-lh">
                  <h2 id="sr-tp-ms">Most missed steps</h2>
                  <span className="sr-tp-when">last {days} days</span>
                </div>
                {data ? <Steps data={data} /> : <BlankRows n={3} />}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Board({ data, days }: { data: CohortAnalytics; days: Days }) {
  const sections = topicSections(data);
  const osceDown = data.sources.osce !== "ok";
  const many = sections.length > 1;
  const rows = sections.some((s) => s.ranked.length + s.thin.length > 0);
  return (
    <>
      <p className="sr-tp-total sr-num" data-testid="sr-topics-total">
        {osceDown
          ? "Station results couldn’t be read just now, so stations and safety show —."
          : totalsLine(topicTotals(data.topics), days)}
      </p>
      <Sources data={data} days={days} />
      {rows && (
        <div className="sr-tp-cols" aria-hidden="true">
          <span />
          <span>Topic and most missed step</span>
          <span>Stations passed</span>
          <span>Safety fails</span>
          <span>Recall</span>
        </div>
      )}
      {sections.map((s) => (
        <div key={s.pool} className="sr-tp-section" data-testid="sr-topics-section" data-pool={s.pool}>
          {many && <h3 className="sr-tp-pool">{s.title}</h3>}
          {s.ranked.length + s.thin.length === 0 && (
            <p className="sr-tp-none">No topic has stations or answers in the last {days} days.</p>
          )}
          {s.ranked.length > 0 && (
            <ol className="sr-tp-list">
              {s.ranked.map((t, i) => (
                <Row key={t.topic_group} t={t} rank={i + 1} days={days} heading={many ? "h4" : "h3"} />
              ))}
            </ol>
          )}
          {s.thin.length > 0 && (
            <>
              <p className="sr-tp-thin-h" data-testid="sr-topics-thin">
                <b>Not enough data yet</b>
                <span> · {plural(s.thin.length, "topic")}, too few students or attempts to rank</span>
              </p>
              <ul className="sr-tp-list">
                {s.thin.map((t) => (
                  <Row key={t.topic_group} t={t} rank={null} days={days} heading={many ? "h4" : "h3"} />
                ))}
              </ul>
            </>
          )}
        </div>
      ))}
    </>
  );
}

/** Recall's source, said once, so a column of "—" never reads as zero. (A station source the
    server couldn't read is said in the total line.) */
function Sources({ data, days }: { data: CohortAnalytics; days: Days }) {
  const line = data.sources.flashcard !== "ok"
    ? "Flashcard answers couldn’t be read just now, so recall shows —."
    : !flashcardOk(data) ? `No flashcard answers in the last ${days} days, so recall shows —.` : null;
  return line ? <p className="sr-tp-source" data-testid="sr-topics-source">{line}</p> : null;
}

function Row({ t, rank, days, heading }: { t: TopicGroupRow; rank: number | null; days: Days; heading: "h3" | "h4" }) {
  const passed = passedOf(t);
  const safety = safetyOf(t);
  const recall = recallOf(t);
  const H = heading;
  const fill = passed ? ({ "--w": `${Math.round(passed.rate * 1000) / 10}%` } as CSSProperties) : undefined;
  return (
    <li
      className="sr-tp-row"
      data-testid="sr-topics-row"
      data-topic={t.topic_group}
      data-rank={rank ?? undefined}
      data-thin={rank === null ? "" : undefined}
    >
      <span className="sr-tp-rank" aria-hidden="true">{rank ?? "–"}</span>
      <div className="sr-tp-name">
        <H>{t.label}</H>
        <p className="sr-tp-miss" data-testid="sr-topics-missed">{missLine(t, days)}</p>
      </div>
      <Fig k="Stations passed" testid="sr-topics-passed">
        <span className="sr-num">{fraction(passed)}</span>
        {passed && (
          <span className="sr-tp-track" aria-hidden="true">
            <span className="sr-tp-fill" style={fill} data-testid="sr-topics-bar" />
          </span>
        )}
      </Fig>
      <Fig k="Safety fails" testid="sr-topics-safety">
        <span className="sr-num">{fraction(safety)}</span>
      </Fig>
      <Fig k="Recall" testid="sr-topics-recall">
        {recall ? (
          <span className="sr-num">
            {recall.pct}% <small>of {plural(recall.n, "answer")}</small>
          </span>
        ) : (
          <span>{NO_DATA}</span>
        )}
      </Fig>
    </li>
  );
}

/** One figure with its label. The label is always there for a screen reader; on a narrow
    board, where the column headers go, it shows inline. */
function Fig({ k, testid, children }: { k: string; testid: string; children: ReactNode }) {
  return (
    <div className="sr-tp-fig" data-testid={testid}>
      <span className="sr-tp-k">{k} </span>
      {children}
    </div>
  );
}

function Steps({ data }: { data: CohortAnalytics }) {
  if (data.sources.osce !== "ok") return <p className="sr-tp-none">Station results couldn’t be read just now.</p>;
  const steps = missedSteps(data.topics, 5);
  if (steps.length === 0) return <p className="sr-tp-none">No critical step missed by more than one student.</p>;
  return (
    <ol className="sr-tp-steps">
      {steps.map((s) => (
        <li key={`${s.topic}|${s.step}`} data-testid="sr-topics-step">
          <span className="sr-tp-step">
            <span>{s.step}</span>
            <span className="sr-tp-grp">{s.group}</span>
          </span>
          <b className="sr-num">{plural(s.students, "student")}</b>
        </li>
      ))}
    </ol>
  );
}

function BlankRows({ n = 5 }: { n?: number }) {
  return (
    <div className="sr-tp-blank" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="sr-tp-blank-row">
          <span className="sr-blank-line" />
          <span className="sr-blank-line" />
        </div>
      ))}
    </div>
  );
}
