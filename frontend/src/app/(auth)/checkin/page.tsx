"use client";

import dynamic from "next/dynamic";

/* Sky first paint (the Iris Line station's own colour) so the chunk-load gap never flashes
   the near-white body or the old dark floor during the login → check-in swap. */
const SkyFloor = () => (
  <div aria-hidden className="ci-first-paint" />
);

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false, loading: SkyFloor },
);
const CheckInGate = dynamic(
  () => import("@/components/checkin/CheckInGate").then((m) => m.CheckInGate),
  { ssr: false, loading: SkyFloor },
);

export default function CheckInPage() {
  return (
    <CheckInGuard>
      <CheckInGate />
    </CheckInGuard>
  );
}
