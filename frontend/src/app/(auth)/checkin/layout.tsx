import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/lost.css";
import "@/styles/checkin.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Daily check-in",
  description: "Answer today's check-in question to keep your streak going.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
