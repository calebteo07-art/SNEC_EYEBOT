import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/home-lobby.css";
import "@/styles/league.css";

/* Metadata, and this route's stylesheets: the lobby's, and the League's because the Monday
   ceremony plays over the lobby (AppShell, CEREMONY_ROUTES).
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Home",
  description: "Today's quests, your streak, Lumens and League standing in one place.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
