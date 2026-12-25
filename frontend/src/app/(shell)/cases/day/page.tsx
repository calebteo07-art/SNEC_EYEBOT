"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const DayScreen = dynamic(
  () => import("@/components/clinic/DayScreen.tsx").then((m) => m.DayScreen),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <DayScreen />
    </CheckInGuard>
  );
}
