"use client";
/* An unknown /admin link. Apart from StaffNote.tsx, so the staff room's own crash page does not
 * carry the corridor. */
import dynamic from "next/dynamic";
import Link from "next/link";
import { LostScreen, useWho } from "./LostScreen.tsx";
import { isStaffRole, STAFF_404 } from "./lostModel.ts";
import { Note } from "./StaffNote.tsx";

const StaffRoom = dynamic(() => import("@/components/staffroom/Shell").then((m) => m.StaffRoom), { ssr: false });

/** Staff get the note in their own room; anyone else gets the corridor,
 *  like any other wrong link. Until the browser knows who it is, the wall and nothing on it. */
export function StaffMissing() {
  const who = useWho();
  if (who === undefined) return <div className="sr"><div className="sr-wall" /></div>;
  if (!isStaffRole(who?.role)) return <LostScreen />;
  return (
    <StaffRoom>
      <Note words={STAFF_404}><Link className="sr-btn sr-btn--primary" href="/admin">Back to Today</Link></Note>
    </StaffRoom>
  );
}
