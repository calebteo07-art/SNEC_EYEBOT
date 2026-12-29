"use client";
/* The stage: Iris in her room, with what she has to say and the two things on the floor
 * beside her (the Daily chest, the League shield).
 *
 * Iris is `iris.png` and her three existing poses, untouched: never redrawn, recoloured or
 * vectorised. A reaction is a swap between those files plus movement of the whole image:
 * she waves when you arrive, cheers when a claim lands and grooves once every quest is in. */
import { useEffect, useRef, type ReactNode } from "react";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import type { Greeting } from "@/aurora/lib/greeting";
import { motionOk } from "@/components/game/motion.ts";

export type Mood = "idle" | "wave" | "cheer" | "groove";

const POSE: Record<Mood, string> = {
  idle: "/brand/iris.png",
  wave: "/brand/poses/wave.webp",
  cheer: "/brand/poses/groove.webp",
  groove: "/brand/poses/groove.webp",
};

/** The greeting's one emphasised word, picked out in the brand blue. */
function Title({ greeting }: { greeting: Greeting }) {
  const at = greeting.emphasis ? greeting.title.indexOf(greeting.emphasis) : -1;
  if (at === -1) return <>{greeting.title}</>;
  return (
    <>
      {greeting.title.slice(0, at)}
      <em>{greeting.emphasis}</em>
      {greeting.title.slice(at + greeting.emphasis.length)}
    </>
  );
}

export function Stage({ greeting, mood, left, right }: { greeting: Greeting; mood: Mood; left: ReactNode; right: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useIdlePause(root); // scrolled off a phone screen, the room stops moving

  // Only the pose on show is in the page; the others are fetched ahead so a swap never blinks.
  useEffect(() => {
    for (const src of Object.values(POSE)) new Image().src = src;
  }, []);

  // A change of mood lands with a pop. Scripted, so it is skipped under reduced motion.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!motionOk()) return;
    body.current?.animate(
      [{ transform: "scale(0.9)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }],
      { duration: 420, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  }, [mood]);

  return (
    <section ref={root} className="hl-stage" aria-label="Iris’s room">
      <div className="hl-bubble" data-testid="greeting">
        <p className="hl-bubble__eyebrow">{greeting.eyebrow}</p>
        <p className="hl-bubble__title"><Title greeting={greeting} /></p>
        <p className="hl-bubble__sub">{greeting.sub}</p>
      </div>
      <div className="hl-floor">
        {left}
        <div className="hl-iris" data-mood={mood} data-testid="iris">
          <span className="hl-iris__shadow" aria-hidden="true" />
          <div ref={body} className="hl-iris__pop">
            <div className="hl-iris__body">
              <img className="hl-iris__pose" src={POSE[mood]} alt="Iris, the EyeBot mascot" width={300} height={300} />
            </div>
          </div>
        </div>
        {right}
      </div>
    </section>
  );
}
