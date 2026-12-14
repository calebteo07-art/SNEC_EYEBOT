import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Audit log",
  description: "A record of every staff action in EyeBot.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
