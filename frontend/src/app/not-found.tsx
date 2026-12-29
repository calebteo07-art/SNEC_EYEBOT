import type { Metadata } from "next";
import { LostScreen } from "@/components/lost/LostScreen.tsx";

/* The 404 (docs/design-locks.md, "404, error and empty states"). It used to send every wrong
 * link to sign-in without a word; now it says the room is not there and lights the way out. */
export const metadata: Metadata = {
  title: "Room not found",
  description: "This page doesn’t exist, or the link is old. Every way back into EyeBot is here.",
};

export default function NotFound() {
  return <LostScreen />;
}
