"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { GameSplash } from "@/components/game/GameSplash.tsx";

/* The shell (the game shell, the command palette, the ceremony's gate) persists across all
 * authenticated routes: App Router layouts don't remount on child navigations. Every route
 * here is a game screen, so while the shell's chunk loads the first frame is the game's own
 * dark screen. */
const AppShell = dynamic(
  () => import("@/aurora/AppShell").then((m) => m.AppShell),
  { ssr: false, loading: () => <GameSplash /> },
);

export default function ShellLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
