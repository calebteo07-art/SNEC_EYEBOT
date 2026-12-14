"use client";
/* The game shell: the scene, the tabs, the HUD and the screen, in that order front to back.
 * A screen gets this shell the day it migrates (AppShell decides, per route); screens that
 * have not migrated keep the Atlas Rail until their own phase, so nothing is re-laid-out by
 * accident. */
import { useRef, type ReactNode } from "react";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { GameNav } from "./GameNav.tsx";
import { Hud } from "./Hud.tsx";
import { LumenFlight } from "./LumenFlight.tsx";
import { Scene, type SceneName } from "./Scene.tsx";

export function GameShell({ scene, screen, children }: { scene: SceneName; screen: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useIdlePause(root); // a hidden tab pauses every loop in the shell
  return (
    <div ref={root} className="gm" data-screen={screen} data-testid="game-shell">
      <Scene name={scene} />
      <GameNav />
      <Hud />
      <main id="main" className="gm-main">{children}</main>
      <LumenFlight />
    </div>
  );
}
