"use client";
/* Draws the Lumens flight: coins burst from the thing that paid and arc into the HUD counter
 * ([data-lumen-target]), which bumps as each one lands. Web Animations on transform and
 * opacity only, so the compositor carries it. Under reduced motion nothing flies: the counter
 * still changes and the claim is still announced in words. */
import { useEffect, useRef } from "react";
import { cue } from "@/lib/feedback.ts";
import { coinCount, subscribeFlight, type Flight } from "./flight.ts";
import { motionOk } from "./motion.ts";

const COIN = "/brand/home/lumen-coin.webp";

export function LumenFlight() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fly = ({ x, y, amount }: Flight) => {
      const host = layer.current;
      const target = document.querySelector<HTMLElement>("[data-lumen-target]");
      if (!host || !target || !motionOk()) return;
      const to = target.getBoundingClientRect();
      const tx = to.left + to.width / 2;
      const ty = to.top + to.height / 2;
      const n = coinCount(amount);
      for (let i = 0; i < n; i++) {
        const coin = document.createElement("img");
        coin.src = COIN;
        coin.alt = "";
        host.appendChild(coin);
        // Burst outwards first (a fan above the source), then home in on the counter.
        const angle = Math.PI * (1.15 + (0.7 * i) / Math.max(1, n - 1));
        const reach = 46 + (i % 3) * 18;
        const bx = x + Math.cos(angle) * reach;
        const by = y + Math.sin(angle) * reach;
        const at = (px: number, py: number, s: number) => `translate(${px}px, ${py}px) scale(${s})`;
        const anim = coin.animate(
          [
            { transform: at(x, y, 0.3), opacity: 0, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
            { transform: at(bx, by, 1.1), opacity: 1, offset: 0.3, easing: "cubic-bezier(0.6, 0, 0.8, 0.4)" },
            { transform: at(tx, ty, 0.7), opacity: 1, offset: 0.94 },
            { transform: at(tx, ty, 0.3), opacity: 0 },
          ],
          { duration: 780, delay: i * 55, fill: "backwards" },
        );
        anim.onfinish = () => {
          coin.remove();
          target.animate(
            [{ transform: "scale(1)" }, { transform: "scale(1.32)" }, { transform: "scale(1)" }],
            { duration: 220, easing: "ease-out" },
          );
          if (i === 0) cue("coin");
        };
      }
    };
    return subscribeFlight(fly);
  }, []);

  return <div ref={layer} className="gm-fly" aria-hidden="true" />;
}
