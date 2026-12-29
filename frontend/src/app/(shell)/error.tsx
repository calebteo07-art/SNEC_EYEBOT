"use client";
/* A student screen that crashed. The boundary sits inside the shell, so on a screen that has
 * moved to the game shell the HUD and the tabs stay up; any other screen gives the crash its
 * whole page. */
import { usePathname } from "next/navigation";
import { gameScreen } from "@/components/game/screens.ts";
import { PowerCut } from "@/components/lost/PowerCut.tsx";

export default function ShellError({ error }: { error: Error & { digest?: string } }) {
  return <PowerCut error={error} inShell={!!gameScreen(usePathname())} />;
}
