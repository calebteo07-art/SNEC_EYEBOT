"use client";

import dynamic from "next/dynamic";

const CheckInGuard = dynamic(
  () => import("@/screens/CheckInGuard").then((m) => m.CheckInGuard),
  { ssr: false },
);
const TalkScreen = dynamic(
  () => import("@/components/patients/TalkScreen.tsx").then((m) => m.TalkScreen),
  { ssr: false },
);

/* No rotate gate here, unlike the typed station beside it: a consult is one column, and a
 * voice call is held upright (docs/design-locks.md, "Patients, the voice consult"). */
export default function Page() {
  return (
    <CheckInGuard>
      <TalkScreen />
    </CheckInGuard>
  );
}
