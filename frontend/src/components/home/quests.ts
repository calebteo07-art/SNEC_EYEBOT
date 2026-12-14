/* The pure half of Home's quest board (docs/design-locks.md, Home lock 2026-12-14). Kept free
 * of React and the DOM so the logic harness (tests/home_quests_logic.mjs) drives it in Node. */

export interface QuestLike {
  complete: boolean;
  claimed: boolean;
  /** What the quest counts: "flashcards" | "topic:<key>" | "osce" | "tutor" | "xp". Additive
   *  on GET /api/home, so an older response simply has none. */
  metric?: string;
}

const ART = "/brand/home/";

/** Where a quest is played, and the object that stands for it. A quest with no place (an XP
 *  quest is earned anywhere) or a metric this build has never heard of gets NO key: a missing
 *  key is honest, a wrong one sends a student to the wrong screen. */
export function questPlace(metric: string | undefined): { href: string | null; art: string } {
  if (metric === "flashcards" || metric?.startsWith("topic:")) return { href: "/flashcards", art: `${ART}icon-deck.webp` };
  if (metric === "osce") return { href: "/cases", art: `${ART}icon-scope.webp` };
  if (metric === "tutor") return { href: "/chat", art: `${ART}icon-tutor.webp` };
  return { href: null, art: `${ART}icon-bolt.webp` };
}

/** The index of the ONE primary key on the board: the first claimable quest, else the first
 *  unfinished quest that has somewhere to go. Null means the board has none and Free play
 *  carries the primary instead. */
export function primaryQuest(quests: QuestLike[] | null | undefined): number | null {
  if (!quests) return null;
  const claimable = quests.findIndex((q) => q.complete && !q.claimed);
  if (claimable !== -1) return claimable;
  const startable = quests.findIndex((q) => !q.complete && questPlace(q.metric).href !== null);
  return startable === -1 ? null : startable;
}

/** What a claim response actually paid. Zero for a refusal or a repeat, so the coin flight,
 *  the cheer and the sound can only follow a real grant. */
export function grantedLumens(
  res: { ok: boolean; already_claimed: boolean; reward_xp?: number },
  questReward: number,
): number {
  if (!res.ok || res.already_claimed) return 0;
  return res.reward_xp ?? questReward;
}
