"use client";
/* States, true to the room (docs/design-locks.md, "The staff room"). A failed first read is
   that object saying it couldn't load, with Retry: never a 0, never an empty state. A failed
   refresh after a good read keeps the data and says so in the page header. */
import type { UseQueryResult } from "@tanstack/react-query";
import { Icon } from "./icons";
import { sgStamp } from "./format";

/** The object in place of its contents when its first read failed. */
export function Failed({ what, onRetry, className }: { what: string; onRetry: () => void; className?: string }) {
  return (
    <div className={`sr-failed${className ? ` ${className}` : ""}`} role="alert" data-testid="sr-failed">
      <Icon name="alert" />
      <span>Couldn&apos;t load {what}.</span>
      <button type="button" className="sr-btn sr-btn--sm" onClick={onRetry}>Retry</button>
    </div>
  );
}

type AnyQuery = Pick<UseQueryResult<unknown>, "data" | "isError" | "isSuccess" | "dataUpdatedAt" | "refetch">;

/**
 * "updated 09:41" once every query has data, or "Couldn't refresh since 09:41 · Retry" while
 * any of them holds data its last refetch failed to renew. The time is the oldest data on the
 * page, because that is how stale the page is. Nothing while a first read is outstanding.
 */
export function Freshness({ queries }: { queries: AnyQuery[] }) {
  const loaded = queries.filter((q) => q.data !== undefined);
  if (loaded.length === 0) return null;
  const stale = loaded.filter((q) => q.isError);
  const since = sgStamp(Math.min(...loaded.map((q) => q.dataUpdatedAt)));
  if (stale.length > 0) {
    return (
      <span className="sr-fresh sr-fresh--stale" role="status" data-testid="sr-stale">
        Couldn&apos;t refresh since <span className="sr-num">{since}</span>
        <span aria-hidden="true"> · </span>
        <button type="button" className="sr-linkbtn" onClick={() => stale.forEach((q) => q.refetch())}>Retry</button>
      </span>
    );
  }
  return <span className="sr-fresh" data-testid="sr-fresh">updated <span className="sr-num">{since}</span></span>;
}
