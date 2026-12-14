"use client";
/* The content-pool switch, for trainers and admins only. It flips the caller's OWN
 * student_profiles.role between the OA·PSA and OT pools (PATCH /api/profile/role), then
 * invalidates every pool-dependent query so flashcards, cases, the League and progress
 * re-read the new discipline. Optimistic, and rolled back if the write fails. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/screens/AuthContext";
import { activePool, POOL_INVALIDATE_KEYS, POOL_SEGMENTS, type Pool } from "@/aurora/components/home/poolToggle";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { toast } from "@/components/craft/Toast.tsx";

export function PoolSwitch() {
  const { user, setStudentRole } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const current = activePool(user?.studentRole ?? "");

  const select = async (next: Pool) => {
    if (busy || next === current) return;
    const prev = current;
    setBusy(true);
    setStudentRole(next);
    try {
      const res = await fetch("/api/profile/role", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role: next }),
      });
      if (!res.ok) throw new Error("role update failed");
      POOL_INVALIDATE_KEYS.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
    } catch {
      setStudentRole(prev);
      toast(apiErrorMessage("Could not switch content pool"), { tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="gm-seg"
      role="group"
      aria-label="Content pool"
      data-testid="pool-switch"
      title="Flashcards, patients, the check-in and the League all follow the pool you pick."
    >
      {POOL_SEGMENTS.map((s) => (
        <button
          key={s.value}
          type="button"
          aria-pressed={current === s.value}
          disabled={busy}
          onClick={() => select(s.value)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
