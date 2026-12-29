"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { GameSplash } from "@/components/game/GameSplash.tsx";
/* "After hours": every screen in here can fail or come back empty, and the crash is error.tsx. */
import "@/styles/lost.css";

/* The shell (the game shell, the jump box, the ceremony's gate) persists across every signed-in
 * route: App Router layouts don't remount on a child navigation. Every route here is a game
 * screen, so while the shell's chunk loads the first frame is the game's own dark screen. */
const AppShell = dynamic(
  () => import("@/aurora/AppShell").then((m) => m.AppShell),
  { ssr: false, loading: () => <GameSplash /> },
);

export default function ShellLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
