import type { Metadata } from "next";
import { StaffMissing } from "@/components/lost/StaffMissing.tsx";
import "@/styles/lost.css";
import "@/styles/staffroom.css";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page isn’t in the staff room. The link may be old, or typed slightly wrong.",
};

export default function StaffNotFound() {
  return <StaffMissing />;
}
