"use client";
/* The staff room's own lost and broken pages: a white note taped to the cork, in plain words,
 * under the room's own bar. No corridor, no arcade title and no Iris: this is a desk. */
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/screens/AuthContext";
import { LostScreen, useInBrowser } from "./LostScreen.tsx";
import { useCrashCode } from "./PowerCut.tsx";
import { isStaffRole, STAFF_404, STAFF_CRASH } from "./lostModel.ts";

const StaffRoom = dynamic(() => import("@/components/staffroom/Shell").then((m) => m.StaffRoom), { ssr: false });

function Note({ words, code, children }: { words: { title: string; line: string }; code?: string; children: ReactNode }) {
  return (
    <div className="sr-wall">
      <div className="lc-cork">
        <section className="lc-note" data-testid="staff-note" role={code ? "alert" : undefined}>
          <h1>{words.title}</h1>
          <p>{words.line}</p>
          <div className="lc-note__keys">{children}</div>
          {code ? <p className="lc-note__ref">If it keeps happening, quote <b data-testid="crash-code">{code}</b></p> : null}
        </section>
      </div>
    </div>
  );
}

/** A staff page that crashed. The bar and its tabs are the room's, so they stay. */
export function StaffCrash({ error }: { error: unknown }) {
  const code = useCrashCode(error);
  const onToday = usePathname() === "/admin"; // a link to the page that just broke goes nowhere
  return (
    <Note words={STAFF_CRASH} code={code}>
      <button type="button" className="sr-btn sr-btn--primary" onClick={() => window.location.reload()}>Reload</button>
      {onToday ? null : <Link className="sr-btn" href="/admin">Back to Today</Link>}
    </Note>
  );
}

/** An unknown /admin link. Staff get the note in their own room; anyone else gets the corridor,
 *  like any other wrong link. Until the browser knows who it is, the wall and nothing on it. */
export function StaffMissing() {
  const { user } = useAuth();
  if (!useInBrowser()) return <div className="sr"><div className="sr-wall" /></div>;
  if (!isStaffRole(user?.role)) return <LostScreen />;
  return (
    <StaffRoom>
      <Note words={STAFF_404}><Link className="sr-btn sr-btn--primary" href="/admin">Back to Today</Link></Note>
    </StaffRoom>
  );
}
