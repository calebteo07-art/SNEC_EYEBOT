"use client";
/* The staff room's frame (docs/design-locks.md, "The staff room"): one white top bar with the
   graphite "Staff room" plate, the parts as folder tabs, and on the right the discipline
   switch (Today, Students and Topics only), "Student app" and the console's own Sign out.
   It owns the page's only <main>; each page owns its one <h1>.

   Accounts and Audit render for role === "admin" only. That is presentation, not security:
   the two routes re-guard a typed URL, and require_admin re-enforces every read and write
   behind them on the server. */
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SIGN_OUT_FAILED, useAuth, useSignOut } from "@/screens/AuthContext";
import { useAtRisk, useRoster } from "@/hooks/useAdmin";
import { Logo } from "@/aurora/Logo";
import { DisciplineProvider, DisciplineSwitch, useDiscipline } from "./discipline";
import { boardView } from "./board";
import { Icon } from "./icons";

const TEACHING = [
  { href: "/admin", label: "Today" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/topics", label: "Topics" },
];
const GOVERNANCE = [
  { href: "/admin/accounts", label: "Accounts" },
  { href: "/admin/audit", label: "Audit" },
];
/** The parts whose figures the discipline switch can move. */
const SWITCHED = new Set(["/admin", "/admin/students", "/admin/topics"]);

function isActive(path: string, href: string): boolean {
  // A student's folder lives under Students, so the Students tab stays the open one.
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
}

/** Today's Priority count: the board's K under the chosen discipline, so the tab and the
    board can never disagree. Nothing while loading or failed, and nothing for a zero. */
function PriorityCount() {
  const atRisk = useAtRisk();
  const roster = useRoster();
  const { discipline } = useDiscipline();
  // Data, not isSuccess: a failed refresh keeps the board's cards, so it keeps this count too.
  if (atRisk.data === undefined || roster.isPending) return null; // the board waits for both too
  const k = boardView(atRisk.data, roster.isSuccess ? roster.data : null, discipline).priority;
  if (k === 0) return null;
  return (
    <span className="sr-tab-count sr-num" data-testid="sr-priority-count">
      {k}<span className="sr-vh"> priority</span>
    </span>
  );
}

function Bar() {
  const path = usePathname() ?? "/admin";
  const { user } = useAuth();
  const { signOut, signingOut, signOutFailed } = useSignOut();
  const tab = (t: { href: string; label: string }) => {
    const active = isActive(path, t.href);
    return (
      <Link key={t.href} href={t.href} className="sr-tab" aria-current={active ? "page" : undefined}>
        {t.label}
        {t.href === "/admin" && <PriorityCount />}
      </Link>
    );
  };
  return (
    <>
    <header className="sr-bar">
      <div className="sr-plate">
        <Logo size={22} tone="white" title="EyeBot" />
        <span>Staff room</span>
      </div>
      <nav className="sr-tabs" aria-label="Staff room">
        {TEACHING.map(tab)}
        {user?.role === "admin" && (
          <>
            <span className="sr-tab-sep" aria-hidden="true" />
            {GOVERNANCE.map(tab)}
          </>
        )}
      </nav>
      <div className="sr-bar-right">
        {SWITCHED.has(path) && <DisciplineSwitch />}
        <Link href="/homepage" className="sr-btn sr-btn--ghost" data-testid="sr-student-app">
          <Icon name="left" />
          <span>Student app</span>
        </Link>
        <button
          type="button"
          className="sr-btn sr-btn--sm"
          aria-busy={signingOut || undefined}
          onClick={() => void signOut()}
          data-testid="sr-signout"
        >
          <Icon name="out" />
          <span>{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </header>
    {signOutFailed && (
      <div className="sr-stay" role="alert" data-testid="sr-signout-failed">
        <Icon name="alert" />
        <p>{SIGN_OUT_FAILED}</p>
      </div>
    )}
    </>
  );
}

export function StaffRoom({ children }: { children: ReactNode }) {
  return (
    <DisciplineProvider>
      <div className="sr" data-testid="sr-room">
        <Bar />
        <main id="main" className="sr-main">{children}</main>
      </div>
    </DisciplineProvider>
  );
}
