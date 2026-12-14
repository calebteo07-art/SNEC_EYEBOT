"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const HomeLobby = dynamic(
  () => import("@/components/home/HomeLobby.tsx").then((m) => m.HomeLobby),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <HomeLobby />
    </CheckInGuard>
  );
}
