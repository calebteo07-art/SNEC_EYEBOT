/* An /admin link that is no page. Staff get a note in their own room (components/lost/
   StaffNote.tsx draws the room's shell around it), so this route brings the room's rules:
   on `solo` no route gets them from the global entry. The same seven, in the same order, as
   (console)/admin/layout.tsx. tests/route_styles_logic.mjs holds it. */
import type { ReactNode } from "react";
import "@/styles/staffroom.css";
import "@/styles/staffroom-today.css";
import "@/styles/staffroom-students.css";
import "@/styles/staffroom-folder.css";
import "@/styles/staffroom-topics.css";
import "@/styles/staffroom-accounts.css";
import "@/styles/staffroom-audit.css";

export default function MissingStaffLayout({ children }: { children: ReactNode }) {
  return children;
}
