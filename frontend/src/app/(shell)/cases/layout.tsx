import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/patients.css";

/* Metadata, and this route's stylesheet: the patients' figure and the consult room, for the waiting
   room here and the consult under it. The waiting room's own file is its page's import.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Virtual patients",
  description: "The clinic waiting room: pick your next virtual patient, see how far through the clinic you are, and call them into the consult room.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
