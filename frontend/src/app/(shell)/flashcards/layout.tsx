import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/flashcards.css";

/* Metadata, and this route's stylesheet: the theatre's rules load with the theatre.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Flashcards",
  description: "Spaced-repetition flashcard decks for your role, level by level.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
