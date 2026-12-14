"use client";
/* Free play: the three ways to play without a quest, as illustrated cards (the existing
 * feature art). It closes the quest board, so every action on Home starts in one place.
 * When the board has no primary key left (every quest claimed, or the quests failed to
 * load), the first card carries the screen's one gold key. */
import Link from "next/link";
import { cue } from "@/lib/feedback.ts";

const MODES = [
  { href: "/flashcards", title: "Flashcards", blurb: "Quick-fire decks", art: "/brand/features/flash.webp" },
  { href: "/cases", title: "Patients", blurb: "Practise OSCE stations", art: "/brand/features/vp.webp" },
  { href: "/chat", title: "Tutor", blurb: "Ask and learn", art: "/brand/features/tutor.webp" },
];

export function FreePlay({ primary }: { primary: boolean }) {
  return (
    <section className="hl-play" data-testid="free-play" aria-labelledby="hl-play-h">
      <h2 className="gm-ribbon hl-play__h" id="hl-play-h">Free play</h2>
      <ul className="hl-modes">
        {MODES.map((m, i) => (
          <li key={m.href}>
            <Link href={m.href} className="hl-mode" data-testid={`mode-${m.href.slice(1)}`} onClick={() => cue("tap")}>
              <img className="hl-mode__art" src={m.art} alt="" width={316} height={212} />
              {primary && i === 0 ? (
                <span className="gm-key gm-key--gold gm-key--pulse hl-mode__play" data-testid="free-play-primary">
                  <span className="gm-key__face">Play</span>
                </span>
              ) : null}
              <span className="hl-mode__plate">
                <b>{m.title}</b>
                <small>{m.blurb}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
