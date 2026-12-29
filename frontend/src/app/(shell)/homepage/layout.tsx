import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/home-lobby.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Home",
  description: "Today's quests, your streak, Lumens and League standing in one place.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
