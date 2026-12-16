"use client";
import dynamic from "next/dynamic";

const Today = dynamic(() => import("@/components/staffroom/Today").then((m) => m.Today), { ssr: false });

export default function Page() {
  return <Today />;
}
