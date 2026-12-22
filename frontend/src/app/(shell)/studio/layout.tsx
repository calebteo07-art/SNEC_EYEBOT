import type { Metadata } from "next";
import type { ReactNode } from "react";
/* The studio is the one screen still in the old shell, so this route alone loads the
   shell's rules, then the studio's own (the order index.css had). */
import "@/aurora/rail.css";
import "@/aurora/studio.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Eyecon Studio",
  description: "Choose the Eyecon that represents you around EyeBot.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
