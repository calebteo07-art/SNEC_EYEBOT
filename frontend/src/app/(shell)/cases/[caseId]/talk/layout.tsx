import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "OSCE consult",
  description: "Take a history from a virtual patient, out loud or typed, then get graded feedback.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
