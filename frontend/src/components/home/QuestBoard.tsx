"use client";
/* Today's quests: the hero of Home, and where every action starts.
 *
 * Each row is a rendered object for the kind of play, a chunky bar, what it pays, and ONE key:
 * CLAIM when it is done, GO when it has somewhere to be played, nothing when it is earned
 * anywhere (an XP quest). Exactly one key on the board is the gold primary (quests.ts).
 *
 * Kept rules (docs/design-locks.md, Home lock), each with a test:
 *  - unknown is not empty: `quests === null` is a failed read and says so. It never renders
 *    "0 of 3";
 *  - CLAIM exists only for `complete && !claimed`, and one claim is in flight at a time (a
 *    ref, not `claim.isPending`: that is last render's value, and two taps fit in one frame);
 *  - the coin flight, the cheer and the sound fire from the claim's SUCCESS, and only when
 *    the server granted something (grantedLumens): a repeat claim fires none of it. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatCountdown, sgtMsToMidnight, type QuestRow } from "@/aurora/lib/hud";
import { useClaimQuest } from "@/hooks/useHome";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { cue } from "@/lib/feedback.ts";
import { CheckGlyph } from "@/components/craft/glyphs.tsx";
import { DoorSlip } from "@/components/lost/DoorCard.tsx";
import { NOTES } from "@/components/lost/lostModel.ts";
import { toast } from "@/components/craft/Toast.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { useOffline } from "@/components/lost/SignalLost.tsx";
import { flyLumens } from "@/components/game/flight.ts";
import { grantedLumens, primaryQuest, questPlace } from "./quests.ts";

function Star({ lit }: { lit: boolean }) {
  return (
    <svg className="hl-star" data-lit={lit} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.1l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" />
    </svg>
  );
}

export function QuestBoard({
  quests, loading, onClaimed,
}: {
  /** undefined while loading, null when the read failed. */
  quests: QuestRow[] | null;
  loading?: boolean;
  onClaimed: () => void;
}) {
  const claim = useClaimQuest();
  const offline = useOffline(); // a claim needs the signal, so its key stops glowing; a tap is still tried
  const [said, setSaid] = useState("");
  const primary = primaryQuest(quests);
  const claimed = quests?.filter((q) => q.claimed).length ?? 0;
  const allDone = Boolean(quests?.length) && claimed === quests?.length;

  // "New quests in 7h 12m". A clock, so it runs under reduced motion; never Date.now() in render.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const inFlight = useRef(false);
  const doClaim = (q: QuestRow, from: HTMLElement) => {
    if (inFlight.current) return;
    inFlight.current = true;
    claim.mutate(q.kind, {
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: (res) => {
        const paid = grantedLumens(res, q.reward_xp);
        if (paid === 0) return; // a repeat or a refusal: the board reconciles, nothing celebrates
        const r = from.getBoundingClientRect();
        flyLumens({ x: r.left + r.width / 2, y: r.top + r.height / 2, amount: paid });
        cue("reward");
        setSaid(`Claimed ${paid} Lumens for: ${q.title}`);
        onClaimed();
      },
      onError: () => toast(apiErrorMessage("Couldn’t claim that quest"), { tone: "danger" }),
    });
  };

  return (
    <section className="gm-panel hl-board" data-testid="quest-board" data-done={allDone} aria-labelledby="hl-quests-h">
      <header className="hl-board__head">
        <h2 className={allDone ? "gm-ribbon gm-ribbon--gold" : "gm-ribbon"} id="hl-quests-h">
          {allDone ? "All done!" : "Today’s quests"}
        </h2>
        {quests?.length ? (
          <span className="hl-stars" role="img" data-testid="quest-stars" aria-label={`${claimed} of ${quests.length} quests claimed`}>
            {quests.map((q) => <Star key={q.kind} lit={q.claimed} />)}
          </span>
        ) : null}
      </header>

      {quests?.length ? (
        <>
          <ol className="hl-quests">
            {quests.map((q, i) => {
              const state = q.claimed ? "claimed" : q.complete ? "ready" : "open";
              const place = questPlace(q.metric);
              const wait = offline && state === "ready";
              const tone = wait ? "cream" : i === primary ? "gold" : "blue";
              const fill = q.target > 0 ? Math.max(0, Math.min(1, q.progress / q.target)) : 0;
              return (
                <li className="hl-quest" data-state={state} data-wait={wait || undefined} data-testid={`quest-row-${i}`} key={q.kind}>
                  <span className="hl-quest__ico" aria-hidden="true">
                    <img src={place.art} alt="" width={56} height={56} />
                  </span>
                  <div className="hl-quest__body">
                    <p className="hl-quest__title">{q.title}</p>
                    <div className="hl-quest__meter">
                      <span
                        className={state === "open" ? "gm-bar gm-bar--light" : "gm-bar gm-bar--light gm-bar--green"}
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={q.target}
                        aria-valuenow={q.progress}
                        aria-label={`${q.progress} of ${q.target} done`}
                      >
                        <span className="gm-bar__fill" aria-hidden="true" style={{ "--gm-fill": fill } as CSSProperties} />
                      </span>
                      <span className="hl-quest__n" aria-hidden="true">{q.progress}/{q.target}</span>
                    </div>
                  </div>
                  <div className="hl-quest__act">
                    <span className="gm-coin">
                      <img src="/brand/home/lumen-coin.webp" alt="" width={24} height={24} />
                      +{q.reward_xp}
                      <span className="gm-sr">{state === "claimed" ? " Lumens claimed" : " Lumens"}</span>
                    </span>
                    {state === "ready" ? (
                      <GameKey
                        tone={tone}
                        pulse={i === primary && !wait}
                        disabled={claim.isPending}
                        busy={claim.isPending && claim.variables === q.kind}
                        data-testid={`quest-claim-${i}`}
                        aria-label={`Claim ${q.reward_xp} Lumens for: ${q.title}`}
                        onClick={(e) => doClaim(q, e.currentTarget)}
                      >
                        Claim
                      </GameKey>
                    ) : state === "claimed" ? (
                      <span className="hl-quest__done"><CheckGlyph /> Done</span>
                    ) : place.href ? (
                      <GameKey
                        href={place.href}
                        tone={tone}
                        pulse={i === primary}
                        data-testid={`quest-go-${i}`}
                        aria-label={`Go: ${q.title}`}
                      >
                        Go
                      </GameKey>
                    ) : (
                      <span className="hl-quest__hint">Anything counts!</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="hl-board__reset" data-testid="quest-reset">
            {allDone ? "Every quest claimed. " : "Finish one, then claim its Lumens here. "}New quests in <b>{now === null ? "…" : formatCountdown(sgtMsToMidnight(now))}</b>
          </p>
        </>
      ) : loading ? (
        <ol className="hl-quests" aria-busy="true" aria-label="Loading today’s quests">
          <li className="hl-quest hl-quest--ghost" /><li className="hl-quest hl-quest--ghost" /><li className="hl-quest hl-quest--ghost" />
        </ol>
      ) : (
        <DoorSlip note={NOTES.questsFailed} as="h3" reload="blue" data-testid="quests-failed" />
      )}
      <p className="gm-sr" role="status">{said}</p>
    </section>
  );
}
