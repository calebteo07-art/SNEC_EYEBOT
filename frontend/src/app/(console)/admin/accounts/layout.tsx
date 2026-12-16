import type { Metadata } from "next";
import type { ReactNode } from "react";

/* Metadata only: the page below is a client component and cannot export it (rule 2). */
export const metadata: Metadata = {
  title: "Accounts",
  description: "Add people, change roles and remove student accounts.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
