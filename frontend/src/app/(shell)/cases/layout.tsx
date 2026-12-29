import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/patients.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Virtual patients",
  description: "The clinic waiting room: pick your next virtual patient, see how far through the clinic you are, and call them into the consult room.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
