import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/tutor.css";

/* Metadata, and this route's stylesheet: the classroom's rules load with the classroom.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Tutor",
  description: "Talk a clinical question through with a Socratic tutor that asks before it tells.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
