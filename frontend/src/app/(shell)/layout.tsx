"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandSplash } from "@/aurora/components/BrandSplash";
import { GameSplash } from "@/components/game/GameSplash.tsx";
import { GAME_SCREENS } from "@/components/game/screens.ts";

/* The AURORA shell (Atlas Rail + command palette + drifting mesh) persists
 * across all authenticated routes — App Router layouts don't remount on child
 * navigations. While the shell chunk loads on first paint, show the branded
 * Eyecon splash (logo→raster brief). */
/* A route that has moved to the game shell loads on the game's own dark screen, so the
 * first frame already belongs to it; every other route keeps the light brand splash. */
function ShellSplash() {
  const pathname = usePathname();
  return GAME_SCREENS[pathname] ? <GameSplash /> : <BrandSplash />;
}

const AppShell = dynamic(
  () => import("@/aurora/AppShell").then((m) => m.AppShell),
  { ssr: false, loading: () => <ShellSplash /> },
);

export default function ShellLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
