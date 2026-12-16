"use client";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";

const Folder = dynamic(() => import("@/components/staffroom/Folder").then((m) => m.Folder), { ssr: false });

export default function Page() {
  const params = useParams<{ id: string }>();
  const raw = typeof params?.id === "string" ? params.id : "";
  // A lone "%" makes decodeURIComponent throw; read it as typed rather than crash the page.
  let id = raw;
  try { id = decodeURIComponent(raw); } catch { /* keep raw */ }
  return <Folder studentId={id} />;
}
