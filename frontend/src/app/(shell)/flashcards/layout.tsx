import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/flashcards.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Flashcards",
  description: "Spaced-repetition flashcard decks for your role, level by level.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
