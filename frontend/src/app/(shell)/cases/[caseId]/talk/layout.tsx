import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/patients.css";

/* Metadata, and this route's stylesheet: the patients' figure and the consult room. The page
   below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "OSCE consult",
  description: "Take a history from a virtual patient, out loud or typed, then get graded feedback.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
