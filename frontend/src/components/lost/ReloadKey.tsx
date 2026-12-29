"use client";
/* RELOAD. The door (or the whole corridor) lights first, for a third of a second, then the page
 * really reloads: that is what clears an expired cookie, a stale cache and a chunk an update has
 * replaced. With reduced motion it reloads at once. */
import { useRef } from "react";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";

const LIGHTS_MS = 350;

export function ReloadKey({ tone = "gold", onLights }: { tone?: "gold" | "blue"; onLights?: () => void }) {
  const pressed = useRef(false);
  const reload = () => {
    if (pressed.current) return;
    pressed.current = true;
    if (!motionOk()) { window.location.reload(); return; }
    onLights?.();
    window.setTimeout(() => window.location.reload(), LIGHTS_MS);
  };
  return <GameKey tone={tone} size={tone === "gold" ? "lg" : "md"} data-testid="lost-reload" onClick={reload}>Reload</GameKey>;
}
