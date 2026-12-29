import { QueryClient, defaultShouldDehydrateQuery, type Query } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { idbStorage } from "./idb";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      gcTime: 24 * 60 * 60_000,
      retry: (failureCount) =>
        typeof navigator !== "undefined" && navigator.onLine ? failureCount < 2 : false,
      networkMode: "offlineFirst",
    },
    mutations: {
      networkMode: "offlineFirst",
    },
  },
});

/* Bump whenever a PERSISTED query's response shape changes. The persister discards
 * the entire stored cache when this differs from what's on disk, so data written by
 * an older app version can never be rehydrated into — and crash — newer UI. Without
 * it, a pre-MCQ flashcards deck ({front,back}, no `options`) cached under the same
 * ["flashcards", …] key was rehydrated and painted by the new MCQ card, whose
 * options.map() white-screened the page (prod incident 2026-06-27). */
const PERSIST_SCHEMA_VERSION = "12";  // bumped: ["admin", …] left the disk, so every stored copy of it is thrown away on the next load

/** Which queries are safe to write to the offline cache. The flashcards study DECK
 *  (["flashcards", …]) is deliberately excluded: it's ephemeral per-session content,
 *  persisting it stales the SM-2 / no-repeat rotation offline, and it's exactly the
 *  shape-drifting data that white-screened the study page. Topics, progress, cases,
 *  etc. stay persisted (useful and stable offline).
 *
 *  ["home"] is excluded for the same reason: it is DAY-SCOPED. Rehydrating yesterday's
 *  cache paints yesterday's three quest titles and a chest that reads unclaimed, for
 *  one frame before the refetch lands. Correct-looking and wrong is the worst kind.
 *  No PERSIST_SCHEMA_VERSION bump: a key that is never persisted cannot be rehydrated,
 *  and no existing persisted shape changed.
 *
 *  ["league-result"] is the Monday ceremony, and the server alone decides whether it shows:
 *  a rehydrated copy could open a ceremony already burned on another device. It also carries
 *  last week's field (classmates' names and faces), which has no business on disk. No bump
 *  either: no persisted shape changed, and a copy stored before this rule is read back at most
 *  once, then the mount's own refetch (staleTime 0) replaces it and the next write drops it.
 *
 *  ["admin", …] is other people's records: the roster, who needs help, one student's file, the
 *  audit log. A trainer who closed the browser without signing out left all of it on that computer
 *  for a day, readable by whoever sat down next.
 *
 *  ["flashcard-forecast"] is a reading of memory against the clock: yesterday's copy is
 *  yesterday's memory. */
const NEVER_ON_DISK = new Set<unknown>(["flashcards", "home", "league-result", "admin", "flashcard-forecast"]);
export function shouldPersistQueryKey(queryKey: readonly unknown[]): boolean {
  return !NEVER_ON_DISK.has(queryKey[0]);
}

/* Persistence is browser-only — this module is also evaluated during server
 * prerendering of the client provider tree. */
if (typeof window !== "undefined") {
  const persister = createAsyncStoragePersister({
    storage: idbStorage,
    key: "EYEBOT_QUERY_CACHE",
  });

  const [, persistPromise] = persistQueryClient({
    queryClient,
    persister,
    maxAge: 24 * 60 * 60_000,
    buster: PERSIST_SCHEMA_VERSION,
    dehydrateOptions: {
      // Keep the default "only successful queries" rule, then drop the deck.
      shouldDehydrateQuery: (query: Query) =>
        defaultShouldDehydrateQuery(query) && shouldPersistQueryKey(query.queryKey),
    },
  });
  // Suppress unhandled rejection — IDB unavailable (private browsing, quota exceeded) is non-fatal
  persistPromise.catch(() => {});
}
