"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const League = dynamic(
  () => import("@/components/league/LeagueScreen.tsx").then((m) => m.LeagueScreen),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <League />
    </CheckInGuard>
  );
}
