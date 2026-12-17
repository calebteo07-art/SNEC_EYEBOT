import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { AvatarConfig } from "@/aurora/avatar/axes.generated";

/** GET /api/avatar returns the saved Eyecon config (or the default) and the
 *  server-authoritative parts catalog. The Eyecon avatar is composited
 *  client-side from this config — there is no server-rendered portrait. */
export interface AvatarResponse {
  config: AvatarConfig;
  axes: Record<string, string[]>;
  /** True once the student has saved any config — false only for a never-customized
   *  student. Drives the first-run "Create your Eyecon" onboarding gate (ricoe §7). */
  customized?: boolean;
}

/** The student's saved Eyecon. Persisted by TanStack (small + stable) so the home
 *  greeting can paint Eyecon offline. */
export function useAvatar(enabled = true) {
  return useQuery<AvatarResponse>({
    queryKey: ["avatar"],
    queryFn: async () => {
      const res = await fetch("/api/avatar", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load avatar");
      return res.json();
    },
    enabled,
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
  });
}

/** Persist a Eyecon config. The server validates it fail-closed against the parts
 *  registry (422 on a bad id) before writing; on success we refresh the cached
 *  avatar so every surface repaints. Identity comes from the JWT, never the body.
 *  `holdGate` is the Studio's: the new look goes into the cache at once, but `customized`
 *  (what the onboarding gate reads) waits for `commitAvatar`, so a first login's save beat
 *  plays out on /studio instead of the gate whisking the student to /checkin mid-beat. */
export function useSaveAvatar({ holdGate = false } = {}) {
  const qc = useQueryClient();
  return useMutation<{ config: AvatarConfig }, Error, AvatarConfig>({
    mutationFn: async (config) => {
      const res = await fetch("/api/avatar", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error("Failed to save avatar");
      return res.json();
    },
    onSuccess: (res, sent) => {
      if (!holdGate) return qc.invalidateQueries({ queryKey: ["avatar"] });
      qc.setQueryData<AvatarResponse>(["avatar"], (old) => old && { ...old, config: res?.config ?? sent });
    },
  });
}

/** The Studio's hand-off: mark the student customized, then refresh from the server. Call it
 *  before navigating, so the gate on the next page already knows. */
export function commitAvatar(qc: QueryClient) {
  qc.setQueryData<AvatarResponse>(["avatar"], (old) => old && { ...old, customized: true });
  void qc.invalidateQueries({ queryKey: ["avatar"] });
}
