import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Topics",
  description: "Where the cohort is weakest, topic by topic, with the counts behind every rate.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
