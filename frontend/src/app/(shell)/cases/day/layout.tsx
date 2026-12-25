import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/day.css";

/* Metadata, and this route's stylesheet: the day sheet's rules load with it, and with no
   other screen under /cases. The page below is a client component and cannot export
   metadata (rule 2). */
export const metadata: Metadata = {
  title: "A day in the clinic",
  description: "A practice clinic: your unlocked patients booked one after another, one question each about the order of the procedure, against the clinic's clock. No score is kept.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
