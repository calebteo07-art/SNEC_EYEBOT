"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const WaitingRoom = dynamic(
  () => import("@/components/waiting/WaitingRoom").then((m) => m.WaitingRoom),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <WaitingRoom />
    </CheckInGuard>
  );
}
