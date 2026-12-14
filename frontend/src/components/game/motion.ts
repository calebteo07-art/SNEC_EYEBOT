/* Both reduced-motion signals in one place: the OS setting and the app's own switch, which
 * AppShell mirrors to html[data-motion]. Scripted motion (the Lumens flight, confetti, count-
 * ups) asks this; CSS loops are gated the same way in game.css. */
export function motionOk(): boolean {
  if (typeof window === "undefined") return false;
  return (
    document.documentElement.dataset.motion !== "reduce" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches !== true
  );
}

/** Token colours for scripted effects (confetti), so no colour literal lives outside the token file. */
export function tokenColours(names: string[]): string[] {
  const cs = getComputedStyle(document.documentElement);
  return names.map((n) => cs.getPropertyValue(n).trim()).filter(Boolean);
}
