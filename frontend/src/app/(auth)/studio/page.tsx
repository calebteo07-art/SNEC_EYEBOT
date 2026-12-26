"use client";

import dynamic from "next/dynamic";

/* A dark first paint (the bay's own colour) so the chunk-load gap never flashes the light body
   between the tour and the Studio. Full-screen, outside the game shell (my call): on first login
   the Studio is a step of the gate, and editing keeps the same layout. */
const BayFloor = () => (
  <div aria-hidden className="ps-first-paint" />
);

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false, loading: BayFloor },
);
const EyeconStudio = dynamic(
  () => import("@/components/studio/EyeconStudio").then((m) => m.EyeconStudio),
  { ssr: false, loading: BayFloor },
);

export default function StudioPage() {
  return (
    <CheckInGuard>
      <EyeconStudio />
    </CheckInGuard>
  );
}
