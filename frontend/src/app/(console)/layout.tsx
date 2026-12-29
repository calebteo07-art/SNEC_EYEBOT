"use client";
/* The staff room's route group (docs/design-locks.md, "The staff room"). Providers (QueryClient
   and Auth) come from the ROOT layout, so this group simply omits AppShell: no game shell, no
   rail, no HUD, and the room owns its own <main>. AdminGuard bounces anyone who is not a
   trainer or an admin; require_staff and require_admin are the real gates on the server. */
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import "@/styles/staffroom.css";
import "@/styles/staffroom-today.css";
import "@/styles/staffroom-students.css";
import "@/styles/staffroom-folder.css";
import "@/styles/staffroom-topics.css";
import "@/styles/staffroom-accounts.css";
import "@/styles/staffroom-audit.css";

const AdminGuard = dynamic(
  () => import("@/screens/AdminGuard").then((m) => m.AdminGuard),
  { ssr: false },
);
const StaffRoom = dynamic(
  () => import("@/components/staffroom/Shell").then((m) => m.StaffRoom),
  { ssr: false },
);

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <AdminGuard>
      <StaffRoom>{children}</StaffRoom>
    </AdminGuard>
  );
}
