"use client";
/* Accounts (docs/design-locks.md, "The staff room", Accounts and Provisioning). Admin only:
   the route re-guards a typed URL and require_admin guards every read and write behind it.

   The register book (students and staff together) and the "Add people" card. The moves are
   exactly the old console's (aurora/screens/AdminProvisioning.tsx), moved onto each row's ⋯
   menu: a student can be made a trainer, made an admin (confirmed) or removed (confirmed); a
   trainer made an admin (confirmed); an admin made a trainer. Nothing here removes staff
   access, and your own row and the built-in admin offer no moves; the server refuses a change
   to your own role or making the last admin a trainer (409) and its words are shown as sent.

   The register waits for BOTH reads. Students alone would show a promoted trainer as a student
   with a Remove on their row, so a failed staff read fails the whole register. */
import { useId, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApproved, useStaff } from "@/hooks/useAdmin";
import { useAuth } from "@/screens/AuthContext";
import type { ApprovedStudent } from "@/screens/adminShared";
import { Freshness, Failed } from "./states";
import { Icon } from "./icons";
import {
  FILTERS, filterCounts, pageSlice, registerRows, visibleRows,
  type Filter, type Move, type RegisterRow, type StaffIn,
} from "./accountsView";
import { promote, removeStudent } from "./accounts/api";
import { RowMenu } from "./accounts/RowMenu";
import { ConfirmDialog } from "./accounts/ConfirmDialog";
import { AddPeople } from "./accounts/AddPeople";

type Note = { tone: "ok" | "bad"; text: string };
type Pending = { kind: "remove" | "admin"; row: RegisterRow; trigger: HTMLButtonElement | null };

export function Accounts() {
  const approved = useApproved();
  const staff = useStaff();
  const { user } = useAuth();
  const qc = useQueryClient();
  const regId = useId();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [note, setNote] = useState<Note | null>(null);
  // Removals in flight: hidden at once, shown again if the call fails.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<Pending | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  const me = user?.email ?? "";
  const ready = approved.data !== undefined && staff.data !== undefined;
  const failed = (approved.data === undefined && approved.isError) || (staff.data === undefined && staff.isError);

  const all = useMemo(
    () => (ready ? registerRows(approved.data ?? [], (staff.data ?? []) as StaffIn[], me) : []),
    [ready, approved.data, staff.data, me],
  );
  const byEmail = useMemo(() => (ready ? new Map(all.map((r) => [r.email, r])) : null), [ready, all]);
  const shown = useMemo(() => all.filter((r) => !hidden.has(r.email)), [all, hidden]);
  const counts = filterCounts(shown, search);
  const view = pageSlice(visibleRows(shown, filter, search), page);

  const mark = (set: typeof setBusy, email: string, on: boolean) =>
    set((s) => { const n = new Set(s); if (on) n.add(email); else n.delete(email); return n; });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });

  const changeRole = async (row: RegisterRow, to: "trainer" | "admin") => {
    mark(setBusy, row.email, true);
    setNote(null);
    const r = await promote(row.email, to);
    mark(setBusy, row.email, false);
    void refresh();
    if (r.ok) setNote({ tone: "ok", text: `${row.name} is now ${to === "admin" ? "an admin" : "a trainer"}.` });
    else if (r.status === 0) setNote({ tone: "bad", text: `Couldn't reach the server. Check ${row.name}'s role once the register refreshes.` });
    else setNote({ tone: "bad", text: `Couldn't change ${row.name}'s role. ${r.message}` });
  };

  const remove = async (row: RegisterRow) => {
    mark(setHidden, row.email, true);
    mark(setBusy, row.email, true);
    setNote(null);
    const r = await removeStudent(row.email);
    mark(setBusy, row.email, false);
    if (r.ok) {
      // Gone from every list at once, then the whole board reconciles with the server.
      qc.setQueryData<ApprovedStudent[]>(["admin", "approved"], (old) =>
        (old ?? []).filter((s) => (s.email ?? "").trim().toLowerCase() !== row.email));
      setNote({ tone: "ok", text: `Removed ${row.name}'s account. To give access back, add the same email again.` });
      await refresh();
      mark(setHidden, row.email, false);
      return;
    }
    mark(setHidden, row.email, false);
    void refresh();
    setNote({
      tone: "bad",
      text: r.status === 0
        ? `Couldn't reach the server. Check whether ${row.name} is still in the register once it refreshes.`
        : `Couldn't remove ${row.name}'s account. ${r.message}`,
    });
  };

  const onPick = (row: RegisterRow, move: Move, trigger: HTMLButtonElement | null) => {
    if (busy.has(row.email)) return;
    if (move === "make_trainer") void changeRole(row, "trainer");
    else if (move === "make_admin") setPending({ kind: "admin", row, trigger });
    else setPending({ kind: "remove", row, trigger });
  };

  const onClosed = (confirmed: boolean) => {
    const p = pending;
    setPending(null);
    if (!p) return;
    // A removed row takes its ⋯ button with it, so focus goes to the register's heading.
    if (confirmed && p.kind === "remove") headRef.current?.focus();
    else if (p.trigger?.isConnected && document.activeElement !== p.trigger) p.trigger.focus();
  };

  const find = (email: string) => {
    setSearch(email);
    setFilter("all");
    setPage(1);
    searchRef.current?.focus();
  };

  const retry = () => {
    if (approved.isError) void approved.refetch();
    if (staff.isError) void staff.refetch();
  };

  const meKnown = me.trim() !== "";
  const emptyLine = search.trim()
    ? `Nobody matches “${search.trim()}”${filter === "all" ? "" : " here"}.`
    : filter === "waiting" ? "Everyone has signed in."
    : filter === "staff" ? "No staff accounts."
    : filter === "students" ? "No student accounts yet."
    : "No accounts yet. Add people with the card beside the register.";

  return (
    <div className="sr-wall" data-testid="sr-accounts">
      <div className="sr-page">
        <div className="sr-head">
          <h1>Accounts</h1>
          <Freshness queries={[approved, staff]} />
        </div>
        <div className="sr-acc">
          <section className="sr-acc-book" aria-labelledby={regId} aria-busy={!ready && !failed ? true : undefined} data-testid="sr-accounts-register">
            <div className="sr-acc-leaf">
              <div className="sr-acc-leafhead">
                <h2 id={regId} ref={headRef} tabIndex={-1}>The register</h2>
                <label className="sr-field sr-acc-search">
                  <Icon name="search" />
                  <span className="sr-vh">Search by name or email</span>
                  <input
                    ref={searchRef} type="search" placeholder="Name or email" value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    autoComplete="off" spellCheck={false} data-testid="sr-accounts-search"
                  />
                </label>
              </div>

              {failed ? (
                <Failed what="the register" onRetry={retry} />
              ) : !ready ? (
                <div className="sr-acc-blank" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="sr-acc-blankrow"><span className="sr-blank-line" /><span className="sr-blank-line" /></div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="sr-acc-chips" role="group" aria-label="Show">
                    {FILTERS.map((f) => (
                      <button
                        key={f.key} type="button" className="sr-acc-chip" aria-pressed={filter === f.key}
                        onClick={() => { setFilter(f.key); setPage(1); }} data-testid={`sr-accounts-filter-${f.key}`}
                      >
                        {f.label} <span className="sr-num">{counts[f.key]}</span>
                      </button>
                    ))}
                  </div>

                  <p className="sr-acc-note" role="status" data-testid="sr-accounts-note">{note?.tone === "ok" ? note.text : ""}</p>
                  {note?.tone === "bad" && (
                    <div className="sr-acc-err" role="alert" data-testid="sr-accounts-error"><Icon name="alert" /><p>{note.text}</p></div>
                  )}
                  {!meKnown && (
                    <p className="sr-acc-help">Couldn&apos;t tell which account is yours, so the row menus are off. Sign out and back in to use them.</p>
                  )}

                  <div role="table" aria-labelledby={regId} className="sr-acc-table">
                    <div role="row" className="sr-acc-cols">
                      <span role="columnheader">Name</span>
                      <span role="columnheader">Email</span>
                      <span role="columnheader">Role</span>
                      <span role="columnheader">Status</span>
                      <span role="columnheader"><span className="sr-vh">Actions</span></span>
                    </div>
                    {view.rows.map((r) => (
                      <div
                        key={r.email} role="row" className="sr-acc-row" aria-busy={busy.has(r.email) || undefined}
                        data-testid="sr-accounts-row" data-email={r.email} data-kind={r.kind} data-role={r.role} data-you={r.you || undefined}
                      >
                        <span role="cell" className="sr-acc-nm">
                          {r.name}
                          {r.you && <small> you</small>}
                          {r.builtin && <small> built-in</small>}
                        </span>
                        <span role="cell" className="sr-acc-em">{r.email}</span>
                        <span role="cell" className="sr-acc-role">{r.roleLabel}</span>
                        <span role="cell" className={r.signedIn ? "sr-acc-st" : "sr-acc-st sr-acc-st--wait"}>
                          {r.signedIn ? "Signed in" : "Not signed in"}
                        </span>
                        <span role="cell" className="sr-acc-act">
                          {r.moves.length > 0 && (
                            <RowMenu row={r} busy={busy.has(r.email)} onPick={(m, t) => onPick(r, m, t)} />
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                  {view.rows.length === 0 && <p className="sr-acc-empty" data-testid="sr-accounts-empty">{emptyLine}</p>}

                  {view.pages > 1 && (
                    <div className="sr-acc-pager" data-testid="sr-accounts-pager">
                      <span className="sr-num">Page {view.page} of {view.pages}</span>
                      <button
                        type="button" className="sr-linkbtn" aria-disabled={view.page === 1 || undefined}
                        onClick={() => { if (view.page > 1) setPage(view.page - 1); }} data-testid="sr-accounts-prev"
                      >
                        <Icon name="left" /><span>Previous page</span>
                      </button>
                      <button
                        type="button" className="sr-linkbtn" aria-disabled={view.page === view.pages || undefined}
                        onClick={() => { if (view.page < view.pages) setPage(view.page + 1); }} data-testid="sr-accounts-next"
                      >
                        <span>Next page</span><Icon name="right" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <AddPeople byEmail={byEmail} onFind={find} />
        </div>
      </div>

      {pending?.kind === "remove" && (
        <ConfirmDialog
          title={`Remove ${pending.row.name}'s account?`}
          cancelLabel="Keep account"
          confirm={<>Remove <span data-ct-answer>{pending.row.name}</span></>}
          danger
          onConfirm={() => void remove(pending.row)}
          onClosed={onClosed}
          testid="sr-accounts-dialog-remove"
        >
          <p className="sr-acc-dlg-em">{pending.row.email}</p>
          <ul>
            <li>They can no longer sign in.</li>
            <li>They leave the staff room&apos;s lists. Their past work stays in the records.</li>
            <li>To give access back, add the same email again. They get a new temporary password.</li>
          </ul>
        </ConfirmDialog>
      )}
      {pending?.kind === "admin" && (
        <ConfirmDialog
          title={`Make ${pending.row.name} an admin?`}
          cancelLabel="Cancel"
          confirm="Make admin"
          onConfirm={() => void changeRole(pending.row, "admin")}
          onClosed={onClosed}
          testid="sr-accounts-dialog-admin"
        >
          <p className="sr-acc-dlg-em">{pending.row.email}</p>
          <ul>
            <li>They can add and remove accounts, and change anyone&apos;s role.</li>
            <li>They can read the audit log.</li>
            {pending.row.kind === "student" && <li>They count as staff from now on, not as a student.</li>}
          </ul>
        </ConfirmDialog>
      )}
    </div>
  );
}
