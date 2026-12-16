import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Staff room",
  description: "Who needs you today, where the cohort is weakest, and how the stations are going.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
