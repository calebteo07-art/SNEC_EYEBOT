"use client";
/* Admin-only: the same three-layer guard as /admin/accounts. */
import dynamic from "next/dynamic";
import { Navigate } from "@/lib/nav";
import { useAuth } from "@/screens/AuthContext";

const Audit = dynamic(() => import("@/components/staffroom/Audit").then((m) => m.Audit), { ssr: false });

export default function Page() {
  const { user } = useAuth();
  if (user && user.role !== "admin") return <Navigate to="/admin" replace />;
  if (!user) return null;
  return <Audit />;
}
