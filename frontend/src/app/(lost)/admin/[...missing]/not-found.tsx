import type { Metadata } from "next";
import { StaffMissing } from "@/components/lost/StaffNote.tsx";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page isn’t in the staff room. The link may be old, or typed slightly wrong.",
};

export default function StaffNotFound() {
  return <StaffMissing />;
}
