import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "See a patient",
  description: "Call a patient in and see them through five steps in three minutes.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
