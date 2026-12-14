import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Virtual patients",
  description: "Pick a virtual patient and run the OSCE station from history to handover.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
