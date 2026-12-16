"use client";
/* Audit (docs/design-locks.md, "The staff room"): the logbook, admin-only. One plain
   sentence per event, grouped by Singapore day, newest first; failures in red with the alert
   icon and the words. Filters are index tabs on the book's top edge, search sits in its
   header, and a line opens its raw record in place. Beside it the tally, scoped to the
   events actually read: "In these 200 events, from 2 to 16 December".

   useAudit reads the newest 200 events; a 503 is a failure, never an empty log. The roster
   and staff lists only turn stored account ids into names, so the page never waits on them
   and a failed read of either just leaves the short id. */
import { Fragment, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useAudit, useRoster, useStaff, type AuditEvent } from "@/hooks/useAdmin";
import { useAuth } from "@/screens/AuthContext";
import { Failed, Freshness } from "./states";
import { Icon } from "./icons";
import { plural } from "./format";
import {
  FILTERS, capitalise, dayNote, eventKey, groupByDay, inFilter, isFailure, lineTime, matches, nameBook,
  recordFields, sentence, spanWords, tally, type AuditFilter, type NameBook,
} from "./auditView";

export function Audit() {
  const audit = useAudit();
  const roster = useRoster();
  const staff = useStaff();
  const { user } = useAuth();
  const [filter, setFilter] = useState<AuditFilter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const names = useMemo(
    () => nameBook([
      ...(roster.data ?? []),
      ...(staff.data ?? []),
      // The built-in admin is on neither list, and is usually who reads this page.
      user ? { student_id: user.studentId, full_name: user.fullName, email: user.email } : null,
    ]),
    [roster.data, staff.data, user],
  );

  const events = audit.data;
  const failed = audit.isError && events === undefined;
  const shown = useMemo(
    () => (events ?? []).filter((e) => inFilter(e, filter) && matches(e, query, names)),
    [events, filter, query, names],
  );
  const days = useMemo(() => groupByDay(shown), [shown]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // A tablist moves with the arrow keys, Home and End; the choice follows focus.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = FILTERS.length - 1;
    const j = e.key === "ArrowRight" ? (i === last ? 0 : i + 1)
      : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (j === null) return;
    e.preventDefault();
    setFilter(FILTERS[j].key);
    tabs.current[j]?.focus();
  };

  return (
    <div className="sr-wall" data-testid="sr-audit">
      <div className="sr-page">
        <div className="sr-head">
          <h1>Audit</h1>
          <span className="sr-meta">Newest first · Singapore time</span>
          <Freshness queries={[audit]} />
        </div>

        <div className="sr-au">
          <section className="sr-au-book" aria-labelledby="sr-au-title" aria-busy={events === undefined && !failed} data-testid="sr-audit-book">
            {events !== undefined && (
              <div className="sr-au-tabs" role="tablist" aria-label="Show" data-testid="sr-audit-tabs">
                {FILTERS.map((f, i) => (
                  <button
                    key={f.key}
                    ref={(el) => { tabs.current[i] = el; }}
                    type="button"
                    role="tab"
                    id={`sr-au-tab-${f.key}`}
                    aria-selected={filter === f.key}
                    aria-controls="sr-au-panel"
                    tabIndex={filter === f.key ? 0 : -1}
                    className="sr-au-tab"
                    data-filter={f.key}
                    data-testid="sr-audit-tab"
                    onClick={() => setFilter(f.key)}
                    onKeyDown={(e) => onTabKey(e, i)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
            <div
              className="sr-au-page"
              id="sr-au-panel"
              role={events !== undefined ? "tabpanel" : undefined}
              aria-labelledby={events !== undefined ? `sr-au-tab-${filter}` : undefined}
            >
              <div className="sr-au-head">
                <h2 id="sr-au-title">
                  {events === undefined ? "Latest events" : `Latest ${plural(events.length, "event")}`}
                </h2>
                {events !== undefined && (
                  <label className="sr-field sr-au-search">
                    <Icon name="search" />
                    <span className="sr-vh">Search a person or action</span>
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search a person or action"
                      autoComplete="off"
                      data-testid="sr-audit-search"
                    />
                  </label>
                )}
              </div>
              {events !== undefined ? (
                events.length === 0 ? (
                  <p className="sr-au-empty" data-testid="sr-audit-empty">Nothing recorded yet.</p>
                ) : days.length === 0 ? (
                  <p className="sr-au-empty" data-testid="sr-audit-empty">
                    {query.trim()
                      ? <>No events match “{query.trim()}” here.</>
                      : `Nothing under ${FILTERS.find((f) => f.key === filter)?.label ?? "this tab"} in these ${plural(events.length, "event")}.`}
                  </p>
                ) : (
                  days.map((d) => (
                    <section key={d.key || "unknown"} className="sr-au-day" aria-labelledby={`sr-au-d-${d.key || "unknown"}`} data-testid="sr-audit-day" data-day={d.key}>
                      <h3 id={`sr-au-d-${d.key || "unknown"}`}>
                        {d.lead} <small>{dayNote(d)}</small>
                      </h3>
                      <ol className="sr-au-lines">
                        {d.events.map((e, i) => {
                          const key = eventKey(e, i);
                          return (
                            <Line key={key} e={e} id={key} names={names} open={open.has(key)} onToggle={() => toggle(key)} />
                          );
                        })}
                      </ol>
                    </section>
                  ))
                )
              ) : failed ? (
                <div className="sr-au-failed">
                  <Failed what="the audit log" onRetry={() => audit.refetch()} />
                </div>
              ) : (
                <BlankLines />
              )}
            </div>
          </section>

          {!failed && <Tally events={events} />}
        </div>
      </div>
    </div>
  );
}

function Line({ e, id, names, open, onToggle }: { e: AuditEvent; id: string; names: NameBook; open: boolean; onToggle: () => void }) {
  const fail = isFailure(e.action);
  const rec = `sr-au-rec-${id.replace(/[^\w-]/g, "")}`;
  return (
    <li className="sr-au-item" data-open={open ? "" : undefined}>
      <button
        type="button"
        className="sr-au-line"
        aria-expanded={open}
        aria-controls={open ? rec : undefined}
        data-action={e.action}
        data-fail={fail ? "" : undefined}
        data-testid="sr-audit-line"
        onClick={onToggle}
      >
        <span className="sr-au-t">{lineTime(e)}</span>
        <span className="sr-au-s">
          {fail && <Icon name="alert" className="sr-au-alert" />}
          <span className="sr-au-txt" data-ct-answer>
            {capitalise(sentence(e, names)).map((g, i) => (g.who ? <b key={i}>{g.text}</b> : <Fragment key={i}>{g.text}</Fragment>))}
          </span>
          {e.ip ? <span className="sr-au-ip">{e.ip}</span> : null}
          <Icon name={open ? "chev" : "go"} className="sr-au-go" />
        </span>
      </button>
      {open && (
        <dl className="sr-au-rec" id={rec} data-testid="sr-audit-record">
          {recordFields(e).map(([k, v]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </li>
  );
}

/** What these events hold, and over which days. Counted from the events read, so it says
    so: never "this week", never "ever". */
function Tally({ events }: { events: AuditEvent[] | undefined }) {
  if (events === undefined) {
    return (
      <aside className="sr-au-tally" aria-busy="true" aria-label="Tally" data-testid="sr-audit-tally">
        <BlankLines n={4} />
      </aside>
    );
  }
  const t = tally(events);
  const span = spanWords(events);
  const rows: [string, number, boolean][] = [
    ["Sign-ins", t.signins, false],
    ["Security", t.security, false],
    ["Roles", t.roles, false],
    ["Failed or refused sign-ins", t.failedSignIns, true],
    ["Failed reset codes", t.failedResets, true],
    ["Blocked or flagged messages", t.blocked, true],
    ["App errors", t.appErrors, true],
  ];
  return (
    <aside className="sr-au-tally" aria-labelledby="sr-au-tally-h" data-testid="sr-audit-tally">
      <h2 id="sr-au-tally-h">In {t.total === 1 ? "this one event" : `these ${t.total} events`}</h2>
      {span && <p className="sr-au-scope" data-testid="sr-audit-scope">{span}</p>}
      <dl className="sr-au-counts">
        {rows.map(([k, v, bad]) => (
          <div key={k} className="sr-au-count" data-bad={bad && v > 0 ? "" : undefined} data-testid="sr-audit-count" data-k={k}>
            <dt>{k}</dt>
            <dd className="sr-num">{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function BlankLines({ n = 8 }: { n?: number }) {
  return (
    <div className="sr-au-blank" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <span key={i} className="sr-blank-line" />)}
    </div>
  );
}
