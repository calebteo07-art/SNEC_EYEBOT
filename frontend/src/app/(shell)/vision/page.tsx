"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const Vision = dynamic(
  () => import("@/components/vision/VisionScreen.tsx").then((m) => m.VisionScreen),
  { ssr: false },
);

export default function Page() {
  return (
    <CheckInGuard>
      <Vision />
    </CheckInGuard>
  );
}
