"use client";
/* Iris at the board. On a laptop she stands on a stack of books on the chalk ledge; on a phone
 * she perches on top of the frame and looks down at the lesson (tutor.css decides which).
 *
 * She is `iris.png` and two of her existing poses, untouched: never redrawn. A reaction is a
 * swap between those files plus movement of the whole image. Her bubble is the screen's one
 * live status: it says whose turn it is, in words, so a screen reader hears it too. */
import { useEffect } from "react";
import type { IrisLine } from "./board.ts";

export type TutorMood = "idle" | "wave" | "groove";

const POSE: Record<TutorMood, string> = {
  idle: "/brand/iris.png",
  wave: "/brand/poses/wave.webp",
  groove: "/brand/poses/groove.webp",
};

function Bubble({ line, name }: { line: IrisLine; name: string }) {
  if (line === "good") return <p className="tu-say" key="good">Good question!</p>;
  if (line === "more") return <p className="tu-say" key="more">Ask me more!</p>;
  if (line === "turn") return <p className="tu-say" key="turn">Your turn, <em>{name}</em>!</p>;
  if (line === "think") {
    return (
      <p className="tu-say tu-say--think" key="think">
        <span className="gm-sr">EyeBot is thinking</span>
        <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      </p>
    );
  }
  return null;
}

export function TutorIris({ mood, line, name }: { mood: TutorMood; line: IrisLine; name: string }) {
  // Only the pose on show is in the page; the others are fetched ahead so a swap never blinks.
  useEffect(() => {
    for (const src of Object.values(POSE)) new Image().src = src;
  }, []);

  return (
    <div className="tu-iris" data-mood={mood} data-testid="tutor-iris">
      <div className="tu-iris__say" role="status" data-testid="tutor-say" data-line={line ?? "none"}>
        <Bubble line={line} name={name} />
      </div>
      <div className="tu-iris__body">
        <img className="tu-iris__pose" src={POSE[mood]} alt="Iris, the EyeBot tutor" width={300} height={300} />
      </div>
      <span className="tu-books" aria-hidden="true"><i /><i /></span>
    </div>
  );
}
