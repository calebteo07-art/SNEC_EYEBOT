"use client";
/* RewardProvider — app-wide reward queue. Runs the derived watcher (level/streak/Lumens)
   and exposes enqueue() for moment-based achievements. Shows one banner at a time. The
   watcher lives in an inner component mounted ONLY when authenticated, so /api/progress
   is never fetched on the login route. */
import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useAuth } from "@/screens/AuthContext";
import type { Reward } from "./types";
import { RewardBanner } from "./RewardBanner";
import { useRewardWatcher } from "./useRewards";
import { nextReward, queueReward } from "./rewardQueue.ts";

interface Ctx {
  enqueue: (r: Reward) => void;
  /** Keep every reward waiting until the returned release is called (calling it twice is safe). */
  hold: () => () => void;
}
const RewardCtx = createContext<Ctx>({ enqueue: () => {}, hold: () => () => {} });
export function useReward() { return useContext(RewardCtx); }

/** Mounted only when authed — isolates the useProgress-driven watcher hook. */
function RewardWatcher({ enqueue }: { enqueue: (r: Reward) => void }) {
  useRewardWatcher(enqueue);
  return null;
}

export function RewardProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [queue, setQueue] = useState<Reward[]>([]);
  const [current, setCurrent] = useState<Reward | null>(null);
  /* The hold count is a REF, with a state tick only to re-run the effect on release. A screen
     takes a hold and enqueues in the same handler; were the count state, the effect below
     could run with the new queue and the old count, and open the reward it was told to hold. */
  const holds = useRef(0);
  const [released, setReleased] = useState(0);

  const enqueue = useCallback((r: Reward) => {
    setQueue((q) => queueReward(q, r));
  }, []);
  const hold = useCallback(() => {
    holds.current += 1;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      holds.current -= 1;
      setReleased((n) => n + 1);
    };
  }, []);
  const dismiss = useCallback(() => setCurrent(null), []);

  useEffect(() => {
    const next = nextReward(queue, current, holds.current);
    if (!next) return;
    setCurrent(next);
    setQueue((q) => q.slice(1));
  }, [current, queue, released]);

  return (
    <RewardCtx.Provider value={{ enqueue, hold }}>
      {user && <RewardWatcher enqueue={enqueue} />}
      {children}
      {current && <RewardBanner key={current.id} reward={current} onDone={dismiss} />}
    </RewardCtx.Provider>
  );
}
