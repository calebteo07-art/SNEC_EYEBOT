"use client";
import dynamic from "next/dynamic";

const Topics = dynamic(() => import("@/components/staffroom/Topics").then((m) => m.Topics), { ssr: false });

export default function Page() {
  return <Topics />;
}
