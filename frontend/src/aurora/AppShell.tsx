"use client";
/* The application shell: the game shell around the route's screen, the ⌘K jump box and the
   Monday ceremony's gate. The Atlas Rail shell that stood here for a route with no game screen
   went on 2026-12-30: no route had been one since the Studio left. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/screens/AuthContext";
import { useProgress } from "@/hooks/useProgress";
import { useReducedMotion } from "@/aurora/motion";
import { syncStreakFromBackend } from "@/lib/legacy/gamification";
import { CommandPalette, type Destination } from "./components/CommandPalette";
import { LeagueCeremony } from "@/components/game/CeremonyGate.tsx";
import { GameShell } from "@/components/game/GameShell.tsx";
import { gameScreen } from "@/components/game/screens.ts";

/* Where the Monday league ceremony may interrupt. An ALLOWLIST, not an exclude-list: a
   full-screen celebration landing mid-OSCE-station or mid-deck would cost a student real
   marks, and an exclude-list rots the moment someone adds a timed route. These two are
   where a celebration belongs, and a student who studies daily hits /homepage constantly. */
const CEREMONY_ROUTES = ["/homepage", "/leaderboard"];

const STUDY: Destination[] = [
  { href: "/homepage", label: "Homepage" },
  { href: "/flashcards", label: "Flashcards" },
  { href: "/chat", label: "Tutor" },
  { href: "/cases", label: "Virtual Patients" },
];
/* Trainers/admins get one extra palette destination — the Admin page. */
const ADMIN_DEST: Destination = { href: "/admin", label: "Admin" };

export function AppShell({ children }: { children: ReactNode }) {
  useReducedMotion(); // AURORA owns html[data-motion] now that the legacy MotionProvider is gone
  const { user } = useAuth();
  const { data: progress } = useProgress();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);

  /* Mirror the backend streak into the local cache, as the legacy shell did. */
  useEffect(() => {
    if (!progress) return;
    syncStreakFromBackend(progress.streak);
  }, [progress]);

  /* Global ⌘K / Ctrl+K toggles the palette. Never over another dialog: a sheet, the tour or the
     ceremony has the screen until it is closed. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o && !document.querySelector("dialog[open]"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const role = user?.role ?? "student";
  const destinations = useMemo<Destination[]>(() => {
    if (role === "admin" || role === "trainer") return [...STUDY, ADMIN_DEST];
    return STUDY;
  }, [role]);

  /* Every route under app/(shell) is a game screen (tests/route_styles_logic.mjs fails on
     one that is not), so a path without one is drawn bare rather than not at all. */
  const game = gameScreen(pathname);
  return (
    <>
      {game ? <GameShell scene={game.scene} screen={game.screen}>{children}</GameShell> : children}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} destinations={destinations} />
      <LeagueCeremony enabled={!!user && CEREMONY_ROUTES.includes(pathname)} />
    </>
  );
}
