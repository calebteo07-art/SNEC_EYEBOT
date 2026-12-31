"use client";

import dynamic from "next/dynamic";

/* The guest game. No CheckInGuard: a guest has no password, tour or check-in to get through. */
const Visit = dynamic(() => import("@/aurora/visit/Visit").then((m) => m.Visit), { ssr: false });

export default function Page() {
  return <Visit />;
}
