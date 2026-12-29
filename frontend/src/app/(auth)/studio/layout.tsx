import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/studio.css";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Eyecon Studio",
  description: "Choose the Eyecon that represents you around EyeBot.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
