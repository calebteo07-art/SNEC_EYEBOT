import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/staffroom.css";
import "@/styles/staffroom-today.css";
import "@/styles/staffroom-students.css";
import "@/styles/staffroom-folder.css";
import "@/styles/staffroom-topics.css";
import "@/styles/staffroom-accounts.css";
import "@/styles/staffroom-audit.css";

/* Metadata, and this route's stylesheets: the room, then one file per part. No student route loads them.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Staff room",
  description: "Who needs you today, where the cohort is weakest, and how the stations are going.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
