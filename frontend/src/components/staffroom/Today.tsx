"use client";
/* Today (/admin), the page a trainer opens every morning (docs/design-locks.md, "The staff
   room"): the cork board of who needs you, the whiteboard of what to teach next, and the
   printout of how the cohort is doing. The words and counts come from todayView.ts and board.ts;
   this file only lays them out and keeps each object honest about its own read: loading is
   blank paper in place, a failed first read is that object saying so with Retry, and a
   failed refresh keeps the data and says so in the header (<Freshness>). */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  useAtRisk, useCohort, useCohortAnalytics, usePerformanceTrend, useRoster,
  type AtRiskRow, type Cohort, type CohortAnalytics, type PerformanceTrend, type RosterRow,
} from "@/hooks/useAdmin";
import { truncationNote } from "@/aurora/components/admin/performanceTrendView";
import { Logo } from "@/aurora/Logo";
import { boardView, type BoardCard } from "./board";
import { TrendChart } from "./charts";
import { AllDisciplines, DisciplineSwitch, useDiscipline } from "./discipline";
import { plural, sgLongDate } from "./format";
import { Icon } from "./icons";
import { Failed, Freshness } from "./states";
import { topicTotals } from "./topicsView";
import {
  MEASURES, WINDOW_DAYS, activeFigure, emptyLine, footLines, passFigure, plaqueCount,
  safetyFigure, trendData, trendSentence, trendTitle, whiteboard, type Figure, type Foot, type Measure,
} from "./todayView";

/** How long the first cards take to settle (eight at 40 ms apart, plus the move). After it,
    a card that mounts (a later arrival, a discipline switch back) lands without motion. */
const SETTLE_MS = 1200;

export function Today() {
  const { discipline } = useDiscipline();
  const cohort = useCohort();
  const atRisk = useAtRisk();
  const roster = useRoster();
  const analytics = useCohortAnalytics(discipline, WINDOW_DAYS);
  const trend = usePerformanceTrend(WINDOW_DAYS, discipline);
  const total = cohort.data?.total;

  return (
    <div className="sr-wall">
      <div className="sr-page sr-today" data-testid="sr-today">
        <div className="sr-head">
          <h1>Today</h1>
          <span className="sr-meta" data-testid="sr-today-meta">
            {sgLongDate(Date.now())}
            {typeof total === "number" && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="sr-num" data-testid="sr-today-cohort-size">{plural(total, "student")}</span>
                {" "}<AllDisciplines />
              </>
            )}
          </span>
          <Freshness queries={[cohort, atRisk, roster, analytics, trend]} />
        </div>
        <DisciplineSwitch phone />
        <div className="sr-today-room">
          <CorkBoard atRisk={atRisk} roster={roster} />
          <div className="sr-today-side">
            <Whiteboard analytics={analytics} />
            <Printout cohort={cohort} analytics={analytics} trend={trend} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── The cork board ─────────────────────────────────────────────────────── */

function CorkBoard({ atRisk, roster }: { atRisk: UseQueryResult<AtRiskRow[]>; roster: UseQueryResult<RosterRow[]> }) {
  const { discipline } = useDiscipline();
  // The roster exactly as the Today tab's Priority count reads it (Shell.tsx), so the tab
  // and the board can never disagree. While its first read is out the board waits, rather
  // than showing everyone and then narrowing under the trainer's eyes.
  const ready = atRisk.data !== undefined && !roster.isPending;
  const board = ready ? boardView(atRisk.data, roster.isSuccess ? roster.data : null, discipline) : null;
  const failed = atRisk.data === undefined && atRisk.isError;

  // The cards on the board at its first good read settle once; nothing settles after.
  const [firstIds, setFirstIds] = useState<Set<string> | null>(null);
  if (board && firstIds === null) setFirstIds(new Set(board.cards.map((c) => c.studentId)));
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (firstIds === null || settled) return;
    const t = window.setTimeout(() => setSettled(true), SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [firstIds, settled]);

  return (
    <section className="sr-today-cork" aria-labelledby="sr-today-needs" aria-busy={!board && !failed ? true : undefined} data-testid="sr-today-board">
      <div className="sr-today-plaque">
        <h2 id="sr-today-needs">Who needs you</h2>
        {/* No "0 · none priority" over an empty board: the card under it says so in words. */}
        {board && board.total > 0 && <span className="sr-today-count sr-num" data-testid="sr-today-count">{plaqueCount(board)}</span>}
        {board && !board.scoped && <AllDisciplines />}
      </div>

      {failed ? (
        <Failed what="who needs you" onRetry={() => atRisk.refetch()} />
      ) : !board ? (
        <div className="sr-today-cards" aria-hidden="true" data-testid="sr-today-blank">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sr-today-li">
              <div className="sr-blank sr-today-blankcard">
                <span className="sr-blank-line" />
                <span className="sr-blank-line" />
                <span className="sr-blank-line" />
              </div>
            </div>
          ))}
        </div>
      ) : board.total === 0 ? (
        <div className="sr-today-empty" data-testid="sr-today-empty">
          <img className="sr-today-iris" src="/brand/iris.png" alt="" width={168} height={168} />
          <p>{emptyLine(board.scoped ? discipline : "all")}</p>
        </div>
      ) : (
        <>
          <ol className="sr-today-cards" data-testid="sr-today-cards">
            {board.cards.map((c, i) => (
              <Card key={c.studentId} card={c} index={i} settle={!settled && !!firstIds?.has(c.studentId)} />
            ))}
          </ol>
          <BoardFoot {...footLines(board)} />
        </>
      )}
    </section>
  );
}

function Card({ card, index, settle }: { card: BoardCard; index: number; settle: boolean }) {
  return (
    <li className="sr-today-li">
      <Link
        href={`/admin/students/${encodeURIComponent(card.studentId)}`}
        className={`sr-today-card${settle ? " sr-today-card--settle" : ""}`}
        data-band={card.band}
        data-testid="sr-today-card"
        style={settle ? ({ "--i": index } as CSSProperties) : undefined}
      >
        <span className="sr-today-ord sr-num">{index + 1}</span>
        <span className="sr-today-body">
          <span className="sr-today-main">
            <span className="sr-today-top">
              <span className="sr-today-name" data-testid="sr-today-name">{card.name}</span>
              {card.role && <span className="sr-today-disc" data-testid="sr-today-disc">{card.role}</span>}
              <span className="sr-today-bw" data-testid="sr-today-band">{card.bandWord}</span>
            </span>
            {card.evidence && <span className="sr-today-ev" data-testid="sr-today-evidence">{card.evidence}</span>}
            {card.also.length > 0 && <span className="sr-today-also" data-testid="sr-today-also">Also: {card.also.join(" · ")}</span>}
          </span>
          <span className="sr-today-next" data-testid="sr-today-next">
            <b>Next</b>
            <span>{card.next}</span>
            <Icon name="go" />
          </span>
        </span>
      </Link>
    </li>
  );
}

function FootWords({ foot }: { foot: Foot }) {
  return (
    <>
      {foot.lead}
      {foot.tail && (
        <>
          <span aria-hidden="true"> · </span>
          <b className={foot.morePriority > 0 ? "sr-today-hot" : undefined}>{foot.tail}</b>
        </>
      )}
    </>
  );
}

/** The foot line, in both widths' words; CSS shows the phone's at 700 px and under, where
    only the first four cards are on the board. */
function BoardFoot({ wide, phone }: { wide: Foot; phone: Foot }) {
  return (
    <div className="sr-today-foot">
      <Link href="/admin/students?need=1" className="sr-link sr-today-footlink" data-testid="sr-today-more">
        <span className="sr-today-foot-wide" data-testid="sr-today-more-wide"><FootWords foot={wide} /></span>
        <span className="sr-today-foot-phone" data-testid="sr-today-more-phone"><FootWords foot={phone} /></span>
        <Icon name="right" />
      </Link>
    </div>
  );
}

/* ── The whiteboard ─────────────────────────────────────────────────────── */

function Whiteboard({ analytics }: { analytics: UseQueryResult<CohortAnalytics> }) {
  const { discipline } = useDiscipline();
  const data = analytics.data;
  const wb = data ? whiteboard(data.topics) : null;
  return (
    <section
      className="sr-today-wb" aria-labelledby="sr-today-teach" data-testid="sr-today-whiteboard"
      aria-busy={data === undefined && !analytics.isError ? true : undefined}
    >
      <div className="sr-today-wbface">
        <h2 id="sr-today-teach">Teach next</h2>
        {!wb ? (
          analytics.isError ? (
            <Failed what="the topics" onRetry={() => analytics.refetch()} />
          ) : (
            <div className="sr-today-wbblank">
              <span className="sr-blank-line" />
              <span className="sr-blank-line" />
              <span className="sr-blank-line" />
            </div>
          )
        ) : (
          <>
            {wb.teach.length === 0 ? (
              <p className="sr-today-none" data-testid="sr-today-teach-none">
                {wb.thin.length > 0 ? "No topic has enough data to rank yet." : `No stations or answers in the last ${WINDOW_DAYS} days.`}
              </p>
            ) : (
              <ol className="sr-today-topics">
                {wb.teach.map((t, i) => (
                  <li key={t.group} className="sr-today-topic" data-testid="sr-today-topic">
                    <span className="sr-today-rank sr-num">{i + 1}</span>
                    <h3>
                      {t.label}
                      {/* Under All the two pools share one list, so each group says whose it is. */}
                      {discipline === "all" && t.pool && <span className="sr-today-disc">{t.pool}</span>}
                    </h3>
                    {t.missed && (
                      <p className="sr-today-what" data-testid="sr-today-missed">Most missed: <q>{t.missed.step}</q></p>
                    )}
                    {t.facts.length > 0 && <p className="sr-today-facts" data-testid="sr-today-facts">{t.facts.join(" · ")}</p>}
                  </li>
                ))}
              </ol>
            )}
            {wb.thin.length > 0 && (
              <p className="sr-today-thin" data-testid="sr-today-thin">
                <b>Not enough data yet:</b> {wb.thin.map((t) => `${t.label} (${t.evidence})`).join(", ")}
              </p>
            )}
          </>
        )}
        <div className="sr-today-wbfoot">
          <Link href="/admin/topics" className="sr-link" data-testid="sr-today-alltopics">
            All topics, last {WINDOW_DAYS} days <Icon name="right" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── The printout ───────────────────────────────────────────────────────── */

function Printout({ cohort, analytics, trend }: {
  cohort: UseQueryResult<Cohort>;
  analytics: UseQueryResult<CohortAnalytics>;
  trend: UseQueryResult<PerformanceTrend>;
}) {
  // The same 30-day groups the whiteboard ranks and the Topics page adds up.
  const totals = analytics.data ? topicTotals(analytics.data.topics) : null;
  return (
    <section className="sr-today-sheet" aria-labelledby="sr-today-cohort" data-testid="sr-today-printout">
      <div className="sr-today-lh">
        <Logo size={22} title="EyeBot" />
        <h2 id="sr-today-cohort">The cohort</h2>
      </div>
      <dl className="sr-today-figs">
        <FigureSlot
          label="Active this week" testId="sr-today-fig-active" what="who was active" query={cohort}
          figure={cohort.data ? activeFigure(cohort.data) : null} mark={<AllDisciplines />}
        />
        <FigureSlot
          label="Station pass rate" testId="sr-today-fig-pass" what="the pass rate" query={analytics}
          figure={totals ? passFigure(totals) : null}
        />
        <FigureSlot
          label="Safety fails" testId="sr-today-fig-safety" what="the safety fails" query={analytics}
          figure={totals ? safetyFigure(totals) : null}
        />
      </dl>
      <Trend trend={trend} />
    </section>
  );
}

function FigureSlot({ label, testId, what, query, figure, mark }: {
  label: string;
  testId: string;
  what: string;
  query: UseQueryResult<unknown>;
  figure: Figure | null;
  mark?: ReactNode;
}) {
  const busy = !figure && !query.isError;
  const failed = !figure && query.isError;
  return (
    // A failed figure takes the sheet's full width: its sentence and Retry don't fit a third.
    <div className={`sr-today-fig${failed ? " sr-today-fig--failed" : ""}`} data-testid={testId} aria-busy={busy || undefined}>
      <dt>{label}</dt>
      {figure ? (
        <>
          <dd className="sr-today-v sr-num" data-testid={`${testId}-value`}>{figure.value}</dd>
          <dd className="sr-today-d" data-testid={`${testId}-detail`}>{figure.detail}</dd>
        </>
      ) : query.isError ? (
        <dd className="sr-today-wide"><Failed className="sr-today-figfail" what={what} onRetry={() => query.refetch()} /></dd>
      ) : (
        <dd className="sr-today-figblank sr-today-wide"><span className="sr-blank-line" /><span className="sr-blank-line" /></dd>
      )}
      {/* Last, so the three values stay on one line across the sheet. */}
      {mark && <dd className="sr-today-mark sr-today-wide">{mark}</dd>}
    </div>
  );
}

function Trend({ trend }: { trend: UseQueryResult<PerformanceTrend> }) {
  const [measure, setMeasure] = useState<Measure>("avg_score");
  const data = trend.data;
  const m = MEASURES.find((x) => x.key === measure) ?? MEASURES[0];

  if (!data) {
    return (
      <div className="sr-today-trend" data-testid="sr-today-trend" aria-busy={trend.isError ? undefined : true}>
        <h3 className="sr-today-trendtitle">{trendTitle(measure, undefined)}</h3>
        {trend.isError
          ? <Failed what="the trend" onRetry={() => trend.refetch()} />
          : <div className="sr-blank sr-today-chartblank" />}
      </div>
    );
  }

  const series = trendData(data, measure);
  const drawn = series.some((d) => d.value !== null);
  const sentence = trendSentence(data);
  // With nothing scored at all, the line in place of the chart already says so.
  const scoredInWindow = (data.window?.trajectory?.n ?? 0) > 0;
  const note = truncationNote(data);
  const unit = data.period === "week" ? "week" : "day";
  return (
    <div className="sr-today-trend" data-testid="sr-today-trend">
      <div className="sr-today-trendhead">
        <h3 className="sr-today-trendtitle" data-testid="sr-today-trend-title">{trendTitle(measure, data.period)}</h3>
        <div className="sr-seg sr-today-measure" role="group" aria-label="Measure" data-testid="sr-today-measure">
          {MEASURES.map((x) => (
            <button
              key={x.key} type="button" data-measure={x.key}
              aria-pressed={measure === x.key} onClick={() => setMeasure(x.key)}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      {drawn ? (
        <TrendChart
          data={series}
          unit={m.unit}
          height={140}
          testId="sr-today-chart"
          title={`${m.title} per ${unit}, last ${WINDOW_DAYS} days; a ${unit} with nothing scored is a gap`}
        />
      ) : (
        <p className="sr-today-say" data-testid="sr-today-trend-empty">No scored stations in the last {WINDOW_DAYS} days.</p>
      )}
      {sentence && (drawn || scoredInWindow) && <p className="sr-today-say" data-testid="sr-today-trend-say">{sentence}</p>}
      {note && <p className="sr-today-note" data-testid="sr-today-trend-truncated">{note}</p>}
    </div>
  );
}
