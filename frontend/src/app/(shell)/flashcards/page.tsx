"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const Flashcards = dynamic(
  () => import("@/components/flashcards/FlashcardsScreen.tsx").then((m) => m.FlashcardsScreen),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <Flashcards />
    </CheckInGuard>
  );
}