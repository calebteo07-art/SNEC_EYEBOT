import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). No
   stylesheet here: this layout also wraps the practice day (/cases/day), which draws none of
   the patients' figure. The waiting room's page and the consult room's layout import it. */
export const metadata: Metadata = {
  title: "Virtual patients",
  description: "The clinic waiting room: pick your next virtual patient, see how far through the clinic you are, and call them into the consult room.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
