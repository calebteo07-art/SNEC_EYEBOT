import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Student folder",
  description: "One student's level, stations, findings and notes, for the weekly one-to-one.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
