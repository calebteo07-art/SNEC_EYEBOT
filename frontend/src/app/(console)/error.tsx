"use client";
/* A staff page that crashed: the note, inside the staff room, whose tabs still work. */
import { StaffCrash } from "@/components/lost/StaffNote.tsx";

export default function ConsoleError({ error }: { error: Error & { digest?: string } }) {
  return <StaffCrash error={error} />;
}
