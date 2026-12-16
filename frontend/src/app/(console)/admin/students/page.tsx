"use client";
import dynamic from "next/dynamic";

const Students = dynamic(() => import("@/components/staffroom/Students").then((m) => m.Students), { ssr: false });

export default function Page() {
  return <Students />;
}
