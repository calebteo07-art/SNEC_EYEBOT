"use client";
/* The chest opening: the dark showpiece. The sealed chest shakes, swaps to the open one with
 * a burst of light, and names the drop. The showpiece is the shared `.gm-show`; a native <dialog>, so the focus trap, Esc and the
 * inert page behind come from the platform.
 *
 * Presentation only: it knows nothing about claiming. Chest mounts it from the claim's
 * success callback, so this component existing IS the proof the server granted something,
 * and `label` is the grant itself. Under reduced motion the base styles are the final state
 * (chest open, drop named), so nothing shakes or bursts. */
import { useEffect, useRef } from "react";
import { confetti } from "@/fx/confetti";
import { cue } from "@/lib/feedback.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk, tokenColours } from "@/components/game/motion.ts";

/** What each prize does, said at the moment it is won (chest.py and streak.py are the rules). */
const DOES: Record<string, string> = {
  xp2x: "It’s running now: every Lumen you earn counts double.",
  xp2x_long: "It’s running now: every Lumen you earn counts double.",
  freeze: "Miss one weekday, and it keeps your streak alive.",
};

export function ChestCeremony({ prize, label, onClose }: { prize: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    cue("reward");
    if (!motionOk()) return;
    const t = setTimeout(() => {
      confetti({
        particleCount: 110, spread: 80, startVelocity: 42, origin: { y: 0.4 },
        colors: tokenColours(["--ct-lumen-500", "--ct-lumen-100", "--ct-brand-400", "--ct-white"]),
      });
    }, 760);
    return () => clearTimeout(t);
  }, []);

  return (
    <dialog
      ref={ref}
      className="gm-show hl-cer"
      data-surface="dark"
      data-testid="chest-ceremony"
      aria-labelledby="hl-cer-h"
      onClose={onClose}
    >
      <div className="gm-show__art" aria-hidden="true">
        <span className="gm-show__rays" />
        <img className="hl-cer__closed" src="/brand/home/chest-closed.webp" alt="" width={220} height={220} />
        <img className="hl-cer__open" src="/brand/home/chest-open.webp" alt="" width={220} height={220} />
      </div>
      <div className="gm-show__copy">
        <p className="gm-show__eyebrow">Today’s chest</p>
        <h2 className="gm-show__h" id="hl-cer-h">{label}</h2>
        <p className="gm-show__note">{DOES[prize] ?? "Added to your account."} A new chest is sealed for you tomorrow.</p>
      </div>
      <GameKey tone="gold" size="lg" data-testid="chest-ceremony-go" onClick={() => ref.current?.close()}>
        Nice!
      </GameKey>
    </dialog>
  );
}
