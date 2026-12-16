"use client";
/* Admin-only. The bar hides the tab for a trainer; this re-guards the typed URL, and the
   server re-enforces require_admin on every read and write behind it. Three layers on
   purpose: the bar is presentation, this is routing, require_admin is the real gate. */
import dynamic from "next/dynamic";
import { Navigate } from "@/lib/nav";
import { useAuth } from "@/screens/AuthContext";

const Accounts = dynamic(() => import("@/components/staffroom/Accounts").then((m) => m.Accounts), { ssr: false });

export default function Page() {
  const { user } = useAuth();
  // Wait for `user` rather than bouncing on undefined: AdminGuard above has already
  // resolved auth, so an undefined user here means the profile read is still settling.
  if (user && user.role !== "admin") return <Navigate to="/admin" replace />;
  if (!user) return null;
  return <Accounts />;
}
