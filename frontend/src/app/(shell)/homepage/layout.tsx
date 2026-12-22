import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/home-lobby.css";

/* Metadata, and this route's stylesheet: the lobby's. The Monday ceremony plays over the lobby
   and brings the League's stylesheet with it, only when there is a result
   (components/game/CeremonyGate.tsx).
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Home",
  description: "Today's quests, your streak, Lumens and League standing in one place.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
