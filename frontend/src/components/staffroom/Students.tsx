"use client";
/* Students (/admin/students), the filing cabinet (docs/design-locks.md, "The staff room"): one
   steel drawer per discipline, following the switch, and a Staff drawer under All that is never
   counted in the cohort. Inside a drawer, one manila folder per student, the whole folder the
   link to their page. The view-model is studentsView.ts; this file draws it and holds the page's
   own state (search, the need filter, the sort, which drawers are open).

   Reads: the roster decides who is in the cabinet, the staff list takes staff out of it, and
   the bands set the default order, so the cabinet waits for those three to settle and draws
   blank drawers until then. The approved list only adds not-signed-in rows at the ends. */
import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useApproved, useAtRisk, useRoster, useStaff, type Discipline } from "@/hooks/useAdmin";
import { DisciplineSwitch, useDiscipline } from "./discipline";
import { Failed, Freshness } from "./states";
import { Icon } from "./icons";
import { plural } from "./format";
import {
  answersLabel, cabinetView, countLabel, defaultOpen, drawersWithRows, nextSort, parseSort, scoreLabel, sortChoices,
  sortValue, stationsLabel, streakLabel, weakLabel, DEFAULT_SORT,
  type CabinetInput, type Drawer, type PendingRow, type Sort, type SortKey, type StaffDrawer, type StaffPerson, type StudentRow,
} from "./studentsView.ts";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "need", label: "Needs you" },
  { key: "last", label: "Last active" },
  { key: "station", label: "Stations" },
  { key: "recall", label: "Recall" },
  { key: "sessions", label: "Sessions" },
  { key: "weak", label: "Weak topics" },
  { key: "streak", label: "Streak" },
];
const STAFF_COLUMNS = ["Name", "Role", "Last active", "Sessions", "Streak"];
/** How many blank drawers stand in while the cabinet loads: the switch's drawers, plus Staff under All. */
const BLANKS: Record<Discipline, number> = { all: 4, oa_psa: 2, ot: 1 };

type Read = { data: unknown; isError: boolean };
const has = (q: Read) => q.data !== undefined;
/** A failed FIRST read. A failed refetch keeps its data (the header says so via Freshness). */
const failedFirst = (q: Read) => q.isError && q.data === undefined;
const needYou = (n: number) => `${n} need${n === 1 ? "s" : ""} you`;

/** A figure's label, shown inline only where the column headers are not (narrow widths). */
function K({ children }: { children: ReactNode }) {
  return <span className="sr-st-k">{children} </span>;
}

/** A gap: a quiet dash for the eye, nothing for a screen reader. */
function Gap() {
  return <span className="sr-st-gap" aria-hidden="true">—</span>;
}

export function Students() {
  const roster = useRoster();
  const atRisk = useAtRisk();
  const staff = useStaff();
  const approved = useApproved();
  const { discipline } = useDiscipline();
  const uid = useId();

  // Today's "N more to watch" opens this page with ?need=1. Read on arrival, and again if the
  // query changes under a mounted page; turning the filter off stays the trainer's call.
  const needParam = useSearchParams()?.get("need") === "1";
  const [needOnly, setNeedOnly] = useState(needParam);
  const [seenParam, setSeenParam] = useState(needParam);
  if (needParam !== seenParam) {
    setSeenParam(needParam);
    if (needParam) setNeedOnly(true);
  }
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  // Only the drawers someone opened or closed by hand; every other drawer follows defaultOpen.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});

  const settled = (q: Read) => has(q) || q.isError;
  const ready = has(roster) && settled(staff) && settled(atRisk);
  const base: CabinetInput = {
    roster: roster.data ?? [],
    atRisk: atRisk.data ?? null,
    approved: approved.data ?? null,
    staff: staff.data ?? null,
    discipline,
  };
  const cab = ready ? cabinetView({ ...base, query, needOnly, sort }) : null;
  const open: Record<string, boolean> = { ...(cab ? defaultOpen(cab) : {}), ...chosen };
  const bandsKnown = atRisk.data !== undefined;
  const staffFailed = failedFirst(staff);

  const toggle = (key: string) => setChosen((c) => ({ ...c, [key]: !open[key] }));
  // A search or the need filter opens every drawer holding a match.
  const openMatches = (next: { query?: string; needOnly?: boolean }) => {
    if (!ready) return;
    const keys = drawersWithRows(cabinetView({ ...base, query: next.query ?? query, needOnly: next.needOnly ?? needOnly, sort }));
    setChosen((c) => ({ ...c, ...Object.fromEntries(keys.map((k) => [k, true])) }));
  };

  const staffLine = staffFailed && (
    <div data-testid="sr-students-staff-failed">
      <Failed what="staff, so staff may be listed as students" onRetry={() => staff.refetch()} />
    </div>
  );

  let cabinet: ReactNode;
  if (failedFirst(roster)) {
    cabinet = (
      <div data-testid="sr-students-roster-failed">
        <Failed what="the students" onRetry={() => roster.refetch()} />
      </div>
    );
  } else if (!cab) {
    cabinet = (
      <div className="sr-st-cabinet" aria-busy="true" data-testid="sr-students-blank">
        {Array.from({ length: BLANKS[discipline] }, (_, i) => (
          <div key={i} className="sr-st-drawer" aria-hidden="true">
            <div className="sr-st-front sr-st-front--blank">
              <span className="sr-st-holder sr-st-holder--blank"><span className="sr-blank-line" /></span>
              <span className="sr-st-handle" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (needOnly && !bandsKnown) {
    // The filter answers from the bands; with no bands it would show an empty cabinet, which
    // reads as "nobody needs you". Say what failed instead.
    cabinet = (
      <div data-testid="sr-students-need-failed">
        <Failed what="who needs you" onRetry={() => atRisk.refetch()} />
      </div>
    );
  } else {
    const filtering = needOnly || query.trim() !== "";
    cabinet = (
      <div className="sr-st-cabinet" data-testid="sr-students-cabinet">
        {cab.drawers.map((d) => (
          <StudentDrawer
            key={d.key}
            id={`${uid}-${d.key}`}
            d={d}
            open={!!open[d.key]}
            onToggle={() => toggle(d.key)}
            sort={sort}
            onSort={(key) => setSort(nextSort(sort, key))}
            bandsKnown={bandsKnown}
            filtering={filtering}
            query={query.trim()}
          />
        ))}
        {discipline === "all" && (cab.staff ? (
          <StaffCabinet
            id={`${uid}-staff`}
            s={cab.staff}
            open={!!open.staff}
            onToggle={() => toggle("staff")}
            filtering={filtering}
            needOnly={needOnly}
          />
        ) : staffLine)}
      </div>
    );
  }

  return (
    <div className="sr-wall">
      <div className="sr-page sr-st" data-testid="sr-students">
        <div className="sr-head">
          <h1>Students</h1>
          {cab && (
            <span className="sr-meta" data-testid="sr-students-meta">
              <span className="sr-num">{plural(cab.students, "student")}</span>
              {cab.need !== null && <span className="sr-num"> · {needYou(cab.need)}</span>}
              {!!cab.notSignedIn && <span className="sr-num"> · {cab.notSignedIn} not signed in yet</span>}
            </span>
          )}
          <Freshness queries={[roster, atRisk, staff, approved]} />
        </div>
        <DisciplineSwitch phone />

        <div className="sr-st-tools">
          <label className="sr-field sr-st-search">
            <Icon name="search" />
            <span className="sr-vh">Find a student by name or email</span>
            <input
              type="search"
              value={query}
              placeholder="Find a student by name or email"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim()) openMatches({ query: e.target.value });
              }}
              data-testid="sr-students-search"
            />
          </label>
          <button
            type="button"
            className="sr-toggle"
            aria-pressed={needOnly}
            onClick={() => {
              setNeedOnly(!needOnly);
              if (!needOnly) openMatches({ needOnly: true });
            }}
            data-testid="sr-students-need"
          >
            <span className="sr-box" aria-hidden="true" />
            Only who needs you
          </button>
          {/* Narrow widths have no column headers, so this one select sorts instead. */}
          <label className="sr-field sr-st-sort">
            <span className="sr-st-sort-k">Sort</span>
            <select
              value={sortValue(sort)}
              onChange={(e) => setSort(parseSort(e.target.value) ?? DEFAULT_SORT)}
              data-testid="sr-students-sort"
            >
              {sortChoices(sort).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <Icon name="chev" className="sr-st-sort-chev" />
          </label>
        </div>

        {cab && (
          <div className="sr-st-lines">
            {failedFirst(atRisk) && !needOnly && (
              <div data-testid="sr-students-bands-failed">
                <Failed what="who needs you, so no one below is marked Priority or Watch" onRetry={() => atRisk.refetch()} />
              </div>
            )}
            {(cab.stationsUnread || cab.recallUnread) && (
              <div data-testid="sr-students-figures-failed">
                <Failed
                  what={`${cab.stationsUnread ? "station scores and recall" : "recall"}, so ${cab.stationsUnread ? "those columns show" : "that column shows"} —`}
                  onRetry={() => roster.refetch()}
                />
              </div>
            )}
            {failedFirst(approved) && (
              <div data-testid="sr-students-approved-failed">
                <Failed what="the accounts not signed in yet" onRetry={() => approved.refetch()} />
              </div>
            )}
            {discipline !== "all" && staffLine}
          </div>
        )}

        {cabinet}
      </div>
    </div>
  );
}

/* ── A drawer ─────────────────────────────────────────────────────────────── */

function DrawerFront({ id, label, count, state, open, onToggle, testid }: {
  id: string; label: string; count: number; state: ReactNode; open: boolean; onToggle: () => void; testid: string;
}) {
  return (
    <h2 className="sr-st-h">
      <button
        type="button"
        className="sr-st-front"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={onToggle}
        data-testid={`sr-students-front-${testid}`}
      >
        <span className="sr-st-holder">
          <span className="sr-st-label" id={`${id}-label`} data-ct-answer>{label}</span>
          <span className="sr-st-count sr-num">{count}<span className="sr-vh"> signed in,</span></span>
        </span>
        <span className="sr-st-handle" aria-hidden="true" />
        <span className="sr-st-state">
          {state}
          <span className="sr-st-oc" aria-hidden="true">
            {open ? "Close" : "Open"}
            <Icon name={open ? "up" : "chev"} />
          </span>
        </span>
      </button>
    </h2>
  );
}

function StudentDrawer({ id, d, open, onToggle, sort, onSort, bandsKnown, filtering, query }: {
  id: string; d: Drawer; open: boolean; onToggle: () => void; sort: Sort; onSort: (key: SortKey) => void;
  bandsKnown: boolean; filtering: boolean; query: string;
}) {
  const label = `${d.code} · ${d.name}`;
  const state = (
    <>
      {d.need !== null && (
        <span className="sr-st-need" data-testid={`sr-students-need-${d.key}`}>
          <b className="sr-num">{d.need}</b> need{d.need === 1 ? "s" : ""} you
        </span>
      )}
      {d.notSignedIn > 0 && (
        <span className="sr-num" data-testid={`sr-students-waiting-${d.key}`}>
          {d.need !== null && <span aria-hidden="true">· </span>}{d.notSignedIn} not signed in
        </span>
      )}
    </>
  );
  const empty = d.rows.length + d.pending.length === 0;
  return (
    <section className="sr-st-drawer" aria-labelledby={`${id}-label`} data-testid={`sr-students-drawer-${d.key}`}>
      <DrawerFront id={id} label={label} count={d.count} state={state} open={open} onToggle={onToggle} testid={d.key} />
      <div className="sr-st-body" id={`${id}-body`} hidden={!open} data-testid={`sr-students-body-${d.key}`}>
        {empty ? (
          <p className="sr-st-empty" data-testid="sr-students-empty">
            {!filtering ? "No students here yet." : query ? "No one here matches your search." : "No one here needs you."}
          </p>
        ) : (
          <div role="table" aria-label={label} className="sr-st-table">
            <div role="rowgroup" className="sr-st-colgroup">
              <div role="row" className="sr-st-cols">
                {COLUMNS.map((c) => {
                  const active = sort.key === c.key;
                  return (
                    <div role="columnheader" key={c.key} aria-sort={active ? sort.dir : undefined} className={c.key === "streak" ? "sr-st-end" : undefined}>
                      <button
                        type="button"
                        className="sr-st-sortbtn"
                        onClick={() => onSort(c.key)}
                        data-testid={`sr-students-sorthead-${c.key}`}
                      >
                        {c.label}
                        {active && <Icon name={sort.dir === "descending" ? "chev" : "up"} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div role="rowgroup" className="sr-st-rows">
              {d.rows.map((r) => <Folder key={r.id} r={r} bandsKnown={bandsKnown} />)}
              {d.pending.map((p) => <Waiting key={p.email} p={p} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Folder({ r, bandsKnown }: { r: StudentRow; bandsKnown: boolean }) {
  return (
    <div role="row" className="sr-st-row" data-band={r.band ?? undefined} data-student-id={r.id} data-testid="sr-students-row">
      <div role="rowheader" className="sr-st-nm">
        <Link href={r.href} prefetch={false} className="sr-st-link" data-testid="sr-students-link">{r.name}</Link>
      </div>
      <div role="cell" className="sr-st-band">
        {r.bandWord
          ? <span className="sr-st-bandword">{r.bandWord}</span>
          : bandsKnown && <><span className="sr-st-quiet" aria-hidden="true">—</span><span className="sr-vh">Not flagged</span></>}
      </div>
      <div role="cell"><K>Last active</K>{r.lastActive}</div>
      <Figure label="Stations" value={r.station} count={stationsLabel(r.stations)} testid="sr-students-station" />
      <Figure label="Recall" value={r.recall} count={answersLabel(r.answers)} testid="sr-students-recall" />
      <div role="cell" className="sr-num"><K>Sessions</K>{countLabel(r.sessions)}</div>
      <div role="cell" className="sr-num">{r.weak === null && <K>Weak topics</K>}{weakLabel(r.weak)}</div>
      <div role="cell" className="sr-num sr-st-end">
        <span><K>Streak</K>{streakLabel(r.streak)}</span>
        <span className="sr-st-go" aria-hidden="true"><Icon name="go" /></span>
      </div>
    </div>
  );
}

/** A 0-100 figure over the count behind it: "78" above "over 2 stations" in the grid, and
    "Stations 78 over 2 stations" on one line where the headers are hidden. */
function Figure({ label, value, count, testid }: { label: string; value: number | null; count: string; testid: string }) {
  return (
    <div role="cell" className="sr-num sr-st-fig" data-testid={testid}>
      <K>{label}</K>{value === null ? <Gap /> : scoreLabel(value)}
      {count && <span className="sr-st-fig-n"> {count}</span>}
    </div>
  );
}

/** An account not signed in yet: a white folder, no link (there is no profile to open). */
function Waiting({ p }: { p: PendingRow }) {
  return (
    <div role="row" className="sr-st-row sr-st-row--pend" data-testid="sr-students-pending">
      <div role="rowheader" className="sr-st-nm"><span className="sr-st-pname">{p.name}</span></div>
      <div role="cell" className="sr-st-band"><span className="sr-st-stamp">Not signed in</span></div>
      <div role="cell" className="sr-st-added sr-num">{p.added && `Added ${p.added}`}</div>
      <div role="cell" className="sr-st-none"><Gap /></div>
      <div role="cell" className="sr-st-none"><Gap /></div>
      <div role="cell" className="sr-st-none"><Gap /></div>
      <div role="cell" className="sr-st-none"><Gap /></div>
      <div role="cell" className="sr-st-none sr-st-end"><Gap /></div>
    </div>
  );
}

/* ── Staff: trainers and admins, never in a cohort figure ─────────────────── */

function StaffCabinet({ id, s, open, onToggle, filtering, needOnly }: {
  id: string; s: StaffDrawer; open: boolean; onToggle: () => void; filtering: boolean; needOnly: boolean;
}) {
  const label = "Staff · trainers and admins";
  const state = (
    <>
      <span>Not in the cohort&apos;s figures</span>
      {s.notSignedIn > 0 && <span className="sr-num"><span aria-hidden="true">· </span>{s.notSignedIn} not signed in</span>}
    </>
  );
  return (
    <section className="sr-st-drawer" aria-labelledby={`${id}-label`} data-testid="sr-students-drawer-staff">
      <DrawerFront id={id} label={label} count={s.count} state={state} open={open} onToggle={onToggle} testid="staff" />
      <div className="sr-st-body" id={`${id}-body`} hidden={!open} data-testid="sr-students-body-staff">
        {s.rows.length === 0 ? (
          <p className="sr-st-empty" data-testid="sr-students-empty">
            {needOnly ? "Staff are not on the list of who needs you." : filtering ? "No one here matches your search." : "No staff accounts yet."}
          </p>
        ) : (
          <div role="table" aria-label={label} className="sr-st-table sr-st-table--staff">
            <div role="rowgroup" className="sr-st-colgroup">
              <div role="row" className="sr-st-cols">
                {STAFF_COLUMNS.map((c, i) => (
                  <div role="columnheader" key={c} className={i === STAFF_COLUMNS.length - 1 ? "sr-st-end" : undefined}>
                    <span className="sr-st-colname">{c}</span>
                  </div>
                ))}
              </div>
            </div>
            <div role="rowgroup" className="sr-st-rows">
              {s.rows.map((p) => <StaffFolder key={p.key} p={p} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function StaffFolder({ p }: { p: StaffPerson }) {
  return (
    <div role="row" className={`sr-st-row${p.signedIn ? "" : " sr-st-row--pend"}`} data-testid="sr-students-staff-row">
      <div role="rowheader" className="sr-st-nm">
        {p.href
          ? <Link href={p.href} prefetch={false} className="sr-st-link" data-testid="sr-students-link">{p.name}</Link>
          : <span className="sr-st-pname">{p.name}</span>}
      </div>
      <div role="cell" className="sr-st-role">{p.role}</div>
      {p.signedIn ? (
        <>
          <div role="cell"><K>Last active</K>{p.lastActive}</div>
          <div role="cell" className="sr-num"><K>Sessions</K>{countLabel(p.sessions)}</div>
          <div role="cell" className="sr-num sr-st-end">
            <span><K>Streak</K>{streakLabel(p.streak)}</span>
            {p.href && <span className="sr-st-go" aria-hidden="true"><Icon name="go" /></span>}
          </div>
        </>
      ) : (
        <>
          <div role="cell"><span className="sr-st-stamp">Not signed in</span></div>
          <div role="cell" className="sr-st-none"><Gap /></div>
          <div role="cell" className="sr-st-none sr-st-end"><Gap /></div>
        </>
      )}
    </div>
  );
}
