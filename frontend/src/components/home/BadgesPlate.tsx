"use client";
/* Badges: the Lumens vault, behind one tile. Same twenty tiers, same unlock rule (lifetime
 * Lumens, `coins_earned`), same medallion art as before; the tile shows the latest three, a
 * bar to the next one, and a key that opens the full shelf in a sheet. */
import { useState, type CSSProperties } from "react";
import { LUMEN_BADGES } from "@/aurora/components/home/lumenBadges";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";

const fmt = (n: number) => n.toLocaleString("en-SG");

export function BadgesPlate({ lumens, failed }: { lumens: number | undefined; failed: boolean }) {
  const [open, setOpen] = useState(false);
  const known = lumens !== undefined;
  const got = known ? LUMEN_BADGES.filter((b) => lumens >= b.at) : [];
  const next = known ? LUMEN_BADGES.find((b) => lumens < b.at) : undefined;
  const shown = got.slice(-3);

  const prev = got.length ? got[got.length - 1].at : 0;

  return (
    <section className="gm-panel hl-plate hl-badges" data-testid="lumen-ladder" aria-labelledby="hl-badges-h">
      <div className="hl-plate__top">
        <h2 className="hl-plate__h" id="hl-badges-h">Badges</h2>
        {known ? (
          <span className="hl-plate__count" data-testid="badges-count">
            <span aria-hidden="true">{got.length}/{LUMEN_BADGES.length}</span>
            <span className="gm-sr">{got.length} of {LUMEN_BADGES.length} collected</span>
          </span>
        ) : null}
      </div>
      {known ? (
        <>
          <div className="hl-badges__row">
            <span className="hl-badges__medals" aria-hidden="true">
              {shown.map((b) => <img key={b.at} src={b.image} alt="" width={48} height={48} />)}
              {next ? <img src={next.image} alt="" width={48} height={48} data-locked="true" /> : null}
            </span>
            <GameKey
              tone="cream"
              data-testid="badges-open"
              aria-label="View all badges"
              onClick={() => setOpen(true)}
            >
              View
            </GameKey>
          </div>
          {next ? (
            <>
              <span
                className="gm-bar gm-bar--light gm-bar--gold"
                role="progressbar"
                aria-valuemin={prev}
                aria-valuemax={next.at}
                aria-valuenow={lumens}
                aria-label={`${fmt(lumens)} of ${fmt(next.at)} Lumens to ${next.name}`}
              >
                <span className="gm-bar__fill" aria-hidden="true" style={{ "--gm-fill": (lumens - prev) / (next.at - prev) } as CSSProperties} />
              </span>
              <p className="hl-plate__note">{fmt(next.at - lumens)} Lumens to {next.name}</p>
            </>
          ) : (
            <p className="hl-plate__note">Every badge collected.</p>
          )}
        </>
      ) : (
        <p className="hl-plate__note" role={failed ? "alert" : undefined}>
          {failed ? apiErrorMessage("Couldn’t load your badges") : "Loading your badges"}
        </p>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Badges" variant="sheet">
        {open && known ? <p className="hl-plate__note" data-testid="badge-help">Every Lumen you earn counts towards the next badge. Once it’s yours, you keep it.</p> : null}
        {open && known ? (
          <ol className="hl-shelf" data-testid="badge-shelf">
            {LUMEN_BADGES.map((b) => {
              const state = lumens >= b.at ? "collected" : b === next ? "next" : "locked";
              return (
                <li className="hl-badge" data-testid="badge" data-state={state} data-rarity={b.rarity} key={b.at}>
                  <img src={b.image} alt="" width={72} height={72} loading="lazy" />
                  <b>{b.name}</b>
                  <small>{state === "collected" ? b.tagline : `${fmt(b.at)} Lumens`}</small>
                  <span className="gm-sr">{state === "collected" ? "Collected" : state === "next" ? "Next to unlock" : "Locked"}</span>
                </li>
              );
            })}
          </ol>
        ) : null}
      </Sheet>
    </section>
  );
}
