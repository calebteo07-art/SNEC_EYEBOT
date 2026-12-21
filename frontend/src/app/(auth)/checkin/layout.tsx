import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/checkin.css";

/* Metadata, and this route's stylesheet: the gate's rules load with the gate and nowhere else.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Daily check-in",
  description: "Answer today's check-in question to keep your streak going.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
