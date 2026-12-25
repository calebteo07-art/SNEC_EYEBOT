"use client";

import dynamic from "next/dynamic";
/* The waiting room's stylesheets are imported here, not by the layout beside this file: that
   layout also wraps the consult room (/cases/<id>/talk), which draws none of waiting.css, and
   the practice day (/cases/day), which draws neither. The patients' figure comes first: the
   waiting room re-poses it. */
import "@/styles/patients.css";
import "@/styles/waiting.css";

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
