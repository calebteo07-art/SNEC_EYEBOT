"use client";

import dynamic from "next/dynamic";
/* Here and not in the layout, which also wraps the consult room. The patients' own file is the
   layout's, so it comes first: the waiting room re-poses their figure. */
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
