import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { OwnReward } from "@/lib/rewards";

export interface FlashcardItem {
  card_id: string;
  stem: string;
  options: string[];
  correct: number[];
  qtype: "single" | "multi";
  kind: "theory" | "practical";
  explanation: string;
  requires_explanation: boolean;
  topic_tag: string;
  difficulty: string;
  repetitions: number;
  easiness: number;
  interval_days: number;
  /** Which rung of the topic's 5-deck ladder this came from (0 = Mixed/review).
   *  The server decides it; the client only echoes it back on /complete. */
  deck_level: number;
}

export interface ReasonCheckPayload {
  question: string;        // the stem
  student_answer: string;  // typed reasoning
  correct_answer: string;  // the explanation (model answer)
}
export interface ReasonCheckResponse { score: number; feedback: string; mock_mode: boolean; }

export interface CompleteCardResult {
  card_id?: string; correct: boolean;
  /** REQUIRED, not optional. POST /api/flashcards/complete keeps only results with a
   *  truthy topic_tag (tools/api/routers/student.py:468) -- for BOTH the
   *  flashcard_attempts insert and the per-topic retention write. Omitting it returned
   *  200 and silently discarded every attempt, which is why the table held 0 rows in
   *  production. Required so a regression is a `npm run typecheck` failure, not a
   *  runtime one nobody sees. */
  topic_tag: string;
  /** Points banked for this card (analytics only) -- the `score` column on
   *  flashcard_attempts, migration 010. */
  score: number;
}
export interface CompletePayload extends OwnReward {
  results: CompleteCardResult[];
  xp_delta: number;
  /** The ladder rung just played. The server clears it at 6 out of 10. Without both the
   *  round has no rung to clear, which is right for the review mix and for a drill. */
  topic_key?: string;
  level?: number;
}
export interface CompleteResponse {
  xp: number;
  level: number;
  /** This round earned its deck's star, and the star is stored. */
  cleared?: boolean;
}

export interface FlashcardSetInfo {
  set_key: string;
  topic_key: string;
  label: string;
  difficulty: string;
  total: number;
  /** Rungs cleared on this topic's ladder, and how many there are (the "3/5"). */
  decks_completed: number;
  deck_count: number;
}

/** The selectable sets (topics x difficulties) for the student's role. */
export function useFlashcardTopics() {
  return useQuery<FlashcardSetInfo[]>({
    queryKey: ["flashcard-topics"],
    queryFn: async () => {
      const res = await fetch("/api/flashcards/topics", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load flashcard topics");
      const data = await res.json();
      return data.sets ?? [];
    },
    staleTime: 10 * 60_000,
  });
}

/** How well I would recall what I have reviewed: the caller's own memory forecast. The
 *  response is read through `forecastView` (components/flashcards/forecast.ts), which trusts
 *  none of its shape. Not retried: the stage works without it, and a failed read simply shows
 *  no forecast. */
export function useFlashcardForecast() {
  return useQuery<unknown>({
    queryKey: ["flashcard-forecast"],
    queryFn: async () => {
      const res = await fetch("/api/flashcards/forecast", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load the forecast");
      return res.json();
    },
    retry: false,
    // Never an old reading: a forecast kept from an earlier visit is that visit's memory.
    gcTime: 0,
  });
}

/** How many cards I have answered before are due today. `undefined` until it is known. */
export function useReviewDue() {
  return useQuery<number>({
    queryKey: ["flashcards", "due"],
    queryFn: async () => {
      const res = await fetch("/api/flashcards/due", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load the review count");
      return (await res.json()).due;
    },
    staleTime: 60_000,
  });
}

/** Load a study deck. Pass a setKey (a topic_key) to study that topic — one rung of
 *  its 5-deck difficulty ladder — or null for the mixed/review no-repeat rotation
 *  across the whole role pool. `n` is the fixed deck length (default 10).
 *  `level` picks an explicit rung (the replay picker); omit it and the server serves
 *  the next uncleared one.
 *
 *  Query OPTIONS, for `queryClient.fetchQuery`: the stage fetches a deck when START is
 *  pressed, not when a component mounts. Never fresh from cache: a deck is played once, and
 *  the next START on the same topic must ask the server, which by then has the next rung to
 *  serve. (Two STARTs at the same moment still share one request.) */
export function flashcardsQuery(setKey: string | null, n = 10, level: number | null = null) {
  return {
    queryKey: ["flashcards", setKey ?? "mixed", n, level ?? "next"],
    queryFn: async (): Promise<FlashcardItem[]> => {
      const params = new URLSearchParams({ n: String(n) });
      if (setKey) params.set("set_key", setKey);
      if (level) params.set("level", String(level));
      const res = await fetch(`/api/flashcards/generate?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load flashcards");
      return res.json();
    },
    staleTime: 0,
  };
}

/** Grade ONE typed reasoning answer. Called in the background (not awaited on reveal). */
export function useReasonCheck() {
  return useMutation<ReasonCheckResponse, Error, ReasonCheckPayload>({
    mutationFn: async (payload) => {
      const res = await fetch("/api/flashcards/check", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Check failed");
      return res.json();
    },
  });
}

/** Batched end-of-deck persistence: SM-2 schedule + XP, one call. */
export function useFlashcardComplete() {
  const qc = useQueryClient();
  return useMutation<CompleteResponse, Error, CompletePayload>({
    mutationFn: async (payload) => {
      const res = await fetch("/api/flashcards/complete", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Complete failed");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flashcards"] });
      qc.invalidateQueries({ queryKey: ["progress"] });
      // The rung just cleared moves the topic's x/5 counter — without this the
      // picker keeps showing the pre-deck count until the 10-minute staleTime.
      qc.invalidateQueries({ queryKey: ["flashcard-topics"] });
      // Every card just played has a new memory.
      qc.invalidateQueries({ queryKey: ["flashcard-forecast"] });
    },
  });
}
