import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/league.css";

/* Metadata, and this route's stylesheet: the League's rules load with the League (and with the
   Monday ceremony's chunk, wherever it plays).
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "The League",
  description: "This week's League standings. The board resets every Monday.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
