import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/league.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "The League",
  description: "This week's League standings. The board resets every Monday.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
