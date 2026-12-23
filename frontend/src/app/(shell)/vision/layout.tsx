import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/vision.css";

/* Metadata, and this route's stylesheet: the vision simulator's rules load with it.
   The page below is a client component and cannot export metadata (rule 2). */
export const metadata: Metadata = {
  title: "Through their eyes",
  description: "An illustration of a clinic corridor through the eyes of a patient with an eye condition, with the sentence from your notes beside every effect, and a drill that asks which condition a picture shows.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
