import { Logo } from "@/aurora/Logo";

/* The loading screen of a migrated route: the EyeBot mark on the dark plate while the shell
 * arrives. It carries no text on purpose (its name is an aria-label), so it never asks for a
 * font, and it is the mono mark like every other loading screen, not the mascot. */
export function GameSplash() {
  return (
    <div className="gm-layer gm-splash" data-testid="game-splash" role="status" aria-label="Loading EyeBot">
      <span className="gm-splash__mark"><Logo size={72} tone="white" /></span>
    </div>
  );
}
