"use client";
/* The board during a conversation. The tutor writes on the slate in chalk (no bubble); a reply
 * that only asks back is circled in yellow under THINK FIRST; a reply that thinks aloud and
 * then answers keeps that first line beside a bulb, uncircled; the student's questions are
 * sticky notes slapped on, each with the Lumens it earned. This is the only part of the
 * screen that scrolls. */
import { forwardRef } from "react";
import { parseReply } from "@/aurora/lib/parseReply";
import type { PreparedImage } from "@/aurora/lib/tutorImages";
import { GameKey } from "@/components/game/GameKey.tsx";
import { CUT_NOTE } from "./board.ts";
import { BulbIcon, TurnArrow } from "./glyphs.tsx";

/* `fresh` marks a message written during this visit. Only those arrive with a slap or a
 * stroke of chalk: a reopened conversation is simply there, it does not replay itself. */
/* `ending` is set only when the reply did not finish: "cut" is half of one, "failed" is the app
 * saying it got none. */
export interface TutorReply { type: "ai"; id: string; content: string; ending?: "cut" | "failed"; fresh?: boolean }
/* `images` are live previews and exist only while this thread is on screen. `imageCount` is
 * the part that is saved: attachments are never stored, so a reopened conversation says how
 * many there were. `paid` is what the question really earned, so the coin chip and the tally
 * come from a grant and never from a render. */
export interface TutorQuestion { type: "user"; id: string; text: string; images?: PreparedImage[]; imageCount?: number; paid?: number; fresh?: boolean }
export type TutorMessage = TutorReply | TutorQuestion;

const Portrait = () => (
  /* Always the default Iris, never the student's own Eyecon. */
  <span className="tu-ava"><img src="/brand/iris.png" alt="" width={44} height={44} /></span>
);

const Caret = () => <span className="tu-caret" aria-hidden="true" />;

function Question({ m }: { m: TutorQuestion }) {
  const n = m.imageCount ?? 0;
  return (
    <div className="tu-msg tu-msg--me" data-mid={m.id} data-fresh={m.fresh || undefined} data-testid="tutor-question">
      {m.paid ? (
        <span className="tu-pay" data-testid="tutor-pay">
          <img src="/brand/home/lumen-coin.webp" alt="" width={24} height={24} />+{m.paid}
          <span className="gm-sr"> Lumens</span>
        </span>
      ) : null}
      <div className="tu-sticky">
        {n > 0 && m.images?.length ? (
          <span className="tu-sticky__shots">
            {m.images.map((img) => <img key={img.id} src={img.preview} alt={img.name || "Attached image"} />)}
          </span>
        ) : null}
        {n > 0 && !m.images?.length ? (
          <span className="tu-sticky__gone">{n} image{n > 1 ? "s" : ""} attached — not saved</span>
        ) : null}
        {m.text}
      </div>
    </div>
  );
}

function Reply({ m, streaming }: { m: TutorReply; streaming: boolean }) {
  const { think, answer } = parseReply(m.content);
  const showThink = think !== null;
  const showAnswer = answer !== "" || !showThink;
  /* The ring means "your turn", so it is drawn only once the tutor has stopped writing and a
     question back is all it wrote. While the line is still being written, nobody knows yet
     whether an answer follows it. */
  const nudge = showThink && !showAnswer && !streaming && !m.ending;
  const paras = answer.split(/\n{2,}/);
  return (
    <div className="tu-msg" data-mid={m.id} data-fresh={m.fresh || undefined} data-testid="tutor-reply">
      <Portrait />
      <div className="tu-reply">
        {showThink ? (
          <div className="tu-think" data-nudge={nudge || undefined} data-testid={nudge ? "tutor-think" : "tutor-lead"}>
            {nudge ? <span className="tu-tag"><BulbIcon />Think first</span> : <BulbIcon />}
            <p>{think}{streaming && !showAnswer ? <Caret /> : null}</p>
          </div>
        ) : null}
        {showAnswer ? (
          <div className="tu-chalk">
            {paras.map((p, i) => (
              <p key={i}>{p}{streaming && i === paras.length - 1 ? <Caret /> : null}</p>
            ))}
          </div>
        ) : null}
        {m.ending === "cut" ? <p className="tu-cut" data-testid="tutor-cut">{CUT_NOTE}</p> : null}
      </div>
    </div>
  );
}

export const Lesson = forwardRef<HTMLDivElement, {
  messages: TutorMessage[];
  streamingId: string | null;
  /** The question is sent and no word of the reply has arrived yet. */
  waiting: boolean;
  /** The newest message is a nudge: the student goes next. */
  yourTurn: boolean;
  /** Set when the newest reply did not finish and its question can be sent again. */
  onAgain?: () => void;
}>(function Lesson({ messages, streamingId, waiting, yourTurn, onAgain }, ref) {
  return (
    /* Not live: a reply grows here a few words at a time, and a live log reads all of it out
       again at each one. TutorScreen says the finished reply once (spokenReply). */
    <div ref={ref} className="tu-body" role="log" aria-live="off" aria-label="Conversation" tabIndex={0} data-testid="tutor-lesson">
      <div className="tu-thread">
        {messages.map((m) =>
          m.type === "user" ? <Question key={m.id} m={m} /> : <Reply key={m.id} m={m} streaming={streamingId === m.id} />,
        )}
        {waiting ? (
          /* Iris's bubble says "thinking" for a screen reader; these dots are for the eye. */
          <div className="tu-msg" data-fresh aria-hidden="true" data-testid="tutor-waiting">
            <Portrait />
            <span className="tu-typing"><i /><i /><i /></span>
          </div>
        ) : null}
        {onAgain ? (
          <div className="tu-again"><GameKey tone="cream" onClick={onAgain} data-testid="tutor-again">Try again</GameKey></div>
        ) : null}
        {yourTurn ? (
          /* Iris's bubble says whose turn it is in words; this is the same thing drawn. */
          <p className="tu-turn tu-chalked" aria-hidden="true" data-testid="tutor-turn"><TurnArrow />Your turn!</p>
        ) : null}
      </div>
    </div>
  );
});
