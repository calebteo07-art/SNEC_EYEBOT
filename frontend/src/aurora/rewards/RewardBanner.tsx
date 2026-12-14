"use client";
/* The reward ceremony: a level-up, a new Lumens badge or an achievement, from any screen.
 * It is the same dark showpiece as the chest opening (game.css, `.gm-show`): the art in an
 * inked window over a turning burst of light, the name of what was won, one gold key.
 * A native <dialog>, so the focus trap, Esc and the inert page behind come from the platform.
 * It closes itself after a few seconds; the key, Esc or a tap outside closes it sooner. */
import { useEffect, useRef } from "react";
import { confetti } from "@/fx/confetti";
import { cue } from "@/lib/feedback.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk, tokenColours } from "@/components/game/motion.ts";
import type { Reward } from "./types";

const LABEL: Record<Reward["kind"], string> = {
  "achievement": "Achievement unlocked",
  "lumen-badge": "New Lumens badge",
  "level-up": "Level up!",
};

export function RewardBanner({ reward, onDone }: { reward: Reward; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    cue("reward");
    if (motionOk()) {
      confetti({
        particleCount: 170, spread: 105, startVelocity: 48, origin: { y: 0.35 },
        colors: tokenColours(["--ct-lumen-500", "--ct-brand-400", "--ct-success-500", "--ct-danger-500", "--ct-white"]),
      });
    }
    const t = setTimeout(() => d?.close(), 4200);
    return () => clearTimeout(t);
  }, [reward.id]);

  return (
    <dialog
      ref={ref}
      className="gm-layer gm-show"
      data-surface="dark"
      data-kind={reward.kind}
      data-testid="reward-banner"
      aria-labelledby="gm-reward-h"
      onClose={onDone}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
    >
      <div className="gm-show__art" aria-hidden="true">
        <span className="gm-show__rays" />
        <span className="gm-show__window">
          <img src={reward.art} alt="" width={220} height={220} />
        </span>
        {reward.medal ? <img className="gm-show__medal" src={reward.medal} alt="" width={120} height={120} /> : null}
      </div>
      <div className="gm-show__copy">
        <p className="gm-show__eyebrow">{LABEL[reward.kind]}</p>
        <h2 className="gm-show__h" id="gm-reward-h">{reward.title}</h2>
        <p className="gm-show__note">{reward.subtitle}</p>
        {reward.lumens ? (
          <p className="gm-show__lumens">
            <img src="/brand/home/lumen-coin.webp" alt="" width={28} height={28} />
            +{reward.lumens.toLocaleString()} Lumens
          </p>
        ) : null}
      </div>
      <GameKey tone="gold" size="lg" onClick={() => ref.current?.close()}>Continue</GameKey>
    </dialog>
  );
}
