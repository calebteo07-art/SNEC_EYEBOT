import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Students",
  description: "Every student's progress, mastery and recent activity.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
