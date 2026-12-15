import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Voice consult",
  description: "Take a history out loud from a virtual patient who answers in a voice, then get graded feedback.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
