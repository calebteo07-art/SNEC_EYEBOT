"use client";
/* The Tutor: Iris's classroom (docs/design-locks.md, "Tutor (/chat), Iris's classroom", locked
 * 2026-12-15). One chalkboard fills the screen and the board IS the conversation: the tutor
 * writes on it in chalk, the student's questions are sticky notes, the starters are index
 * cards under magnets, and the composer is the chalk tray with the one gold ASK key.
 *
 * What the screen does is unchanged from the Tutor it replaces: the same POST /api/chat
 * stream, the same +5 Lumens a question, the same saved conversations, the same single
 * /api/end-session when a conversation ends. Four rules are new and each is held by a test:
 * two presses in one frame send one request; a reward earned by asking waits for the reply;
 * NEW CHAT ends a conversation exactly as leaving does; coins fly only for a real grant. */
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { addChatXp, XP_REWARDS } from "@/lib/legacy/gamification";
import { useGamificationSync } from "@/hooks/useGamification";
import {
  loadSessions, saveSessions, upsertSession, recentSessions,
  deriveTopic, derivePreview, type StoredSession, type StoredMessage,
} from "@/aurora/lib/tutorSessions";
import { endSessionPayload } from "@/aurora/lib/tutorSessionEnd";
import { OPENERS, SUBS, nextIndex, pickTutorGreeting } from "@/aurora/lib/tutorGreeting";
import { useAuth } from "@/screens/AuthContext";
import { useReward } from "@/aurora/rewards/RewardProvider";
import { grantAchievements } from "@/aurora/rewards/achieve";
import { firstNameOf } from "@/aurora/lib/displayName";
import { apiErrorMessage, refusalReason } from "@/aurora/lib/apiError";
import {
  MAX_IMAGES, imageOnlyText, prepareImage, rejectionMessage, triageFiles,
  type PreparedImage,
} from "@/aurora/lib/tutorImages";
import { cx } from "@/components/craft/cx.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { flyLumens } from "@/components/game/flight.ts";
import { motionOk } from "@/components/game/motion.ts";
import { canAskAgain, irisLine, isNudge, spokenReply, tallyGroups } from "./board.ts";
import { EraserIcon, EyeDoodle } from "./glyphs.tsx";
import { Greeting } from "./Greeting.tsx";
import { Lesson, type TutorMessage, type TutorQuestion, type TutorReply } from "./Lesson.tsx";
import { readReply } from "./stream.ts";
import { TutorIris, type TutorMood } from "./TutorIris.tsx";
import { Tray } from "./Tray.tsx";

const COIN = "/brand/home/lumen-coin.webp";
/* How long the eraser takes to cross the board, Iris holds her cheer, and she waves hello. */
const WIPE_MS = 520;
const CHEER_MS = 1100;
const WAVE_MS = 2600;

// The thread is saved before this is shown, so a reload keeps the conversation.
const FALLBACK_CONTENT = apiErrorMessage("I'm having trouble reaching the service right now");

const toStored = (m: TutorMessage): StoredMessage =>
  m.type === "ai"
    ? { type: "ai", id: m.id, text: m.content, ending: m.ending }
    : { type: "user", id: m.id, text: m.text, imageCount: m.imageCount, paid: m.paid };
const fromStored = (m: StoredMessage): TutorMessage =>
  m.type === "ai"
    ? { type: "ai", id: m.id, content: m.text, ending: m.ending }
    : { type: "user", id: m.id, text: m.text, imageCount: m.imageCount, paid: m.paid };

/** A fresh opener and tease that never repeat the last pair shown (kept in localStorage). */
function rollGreeting(): { o: number; s: number } {
  let last: { o: number; s: number } = { o: -1, s: -1 };
  try {
    const raw = localStorage.getItem("eyebot_tutor_greet");
    if (raw) last = JSON.parse(raw);
  } catch { /* ignore */ }
  const next = {
    o: nextIndex(OPENERS.length, last?.o ?? -1, Math.random()),
    s: nextIndex(SUBS.length, last?.s ?? -1, Math.random()),
  };
  try { localStorage.setItem("eyebot_tutor_greet", JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/** The gutter during a conversation: one chalk stroke a question, and what they earned. */
function Score({ asked, earned }: { asked: number; earned: number }) {
  return (
    <div className="tu-score" data-testid="tutor-tally" data-count={asked}>
      <p className="tu-score__h">This chat</p>
      <div className="tu-tally">
        {tallyGroups(asked).map((g, i) => (
          <span key={i} className="tu-tally__five" data-full={g.full || undefined}>
            {Array.from({ length: g.strokes }, (_, k) => <b key={k} />)}
          </span>
        ))}
      </div>
      {earned > 0 ? <p className="tu-score__lum"><img src={COIN} alt="" width={28} height={28} />+{earned}</p> : null}
    </div>
  );
}

export function TutorScreen() {
  const { user } = useAuth();
  const { enqueue, hold } = useReward();
  const { mutate: syncGamification } = useGamificationSync();
  const firstName = firstNameOf(user?.fullName);
  const userId = user?.studentId || user?.email || "_";

  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [phase, setPhase] = useState<"landing" | "chat">("landing");
  const [input, setInput] = useState("");
  const [shots, setShots] = useState<PreparedImage[]>([]);
  const [notice, setNotice] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [refusedId, setRefusedId] = useState<string | null>(null); // a note from the app, not Iris's reply
  const [recent, setRecent] = useState<StoredSession[]>([]);
  const [seeds, setSeeds] = useState({ o: 0, s: 0 });
  const [visit, setVisit] = useState(0); // each fresh board (arriving, NEW CHAT) greets again
  const [waving, setWaving] = useState(true);
  const [cheering, setCheering] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [dragging, setDragging] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const lessonRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  /* The thread lives in a ref as well as in state, written together by commit(). Everything
     that DECIDES (what to send, what to save, what to log when the conversation ends) reads
     the ref, so it can never act on a thread one render out of date. */
  const messagesRef = useRef<TutorMessage[]>([]);
  const commit = (next: TutorMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  };
  const sidRef = useRef<string | null>(null);

  /* Latches, not state: state is one frame late, and two presses can land in one frame. */
  const busyRef = useRef(false);
  const wipingRef = useRef(false);
  const releaseRef = useRef<(() => void) | null>(null);
  const cheerTimer = useRef(0);
  const wipeTimer = useRef(0);
  const pendingFlight = useRef<{ id: string; amount: number } | null>(null);
  const jumpRef = useRef(false);
  const focusFieldRef = useRef(false);

  // This student's last three conversations, for the notes on the board.
  const loadRecent = () => {
    if (typeof window === "undefined") return;
    setRecent(recentSessions(loadSessions(userId, window.localStorage), 3));
  };
  useEffect(loadRecent, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save the whole thread under `sid`, newest first.
  const persistThread = (thread: TutorMessage[], sid: string) => {
    if (typeof window === "undefined") return;
    const stored = thread.map(toStored);
    const now = Date.now();
    const existing = loadSessions(userId, window.localStorage);
    const prior = existing.find((s) => s.id === sid);
    const session: StoredSession = {
      id: sid,
      startedAt: prior?.startedAt ?? now,
      updatedAt: now,
      topic: deriveTopic(stored),
      preview: derivePreview(stored),
      messages: stored,
    };
    saveSessions(userId, upsertSession(existing, session), window.localStorage);
  };

  /* POST /api/end-session is the only thing that writes a chat_sessions row and feeds the
     streak, so a conversation is logged when it ends: on leaving /chat, on NEW CHAT, and on
     opening a different saved conversation. `endSentRef` is the fire-once guard and
     `resumeBaselineRef` is how long a reopened thread already was, so reading an old
     conversation and leaving logs nothing (endSessionPayload holds both rules and is tested
     on its own). Best-effort: it must never block leaving or show the student an error, and
     `keepalive` lets the browser finish sending it while the page unloads. */
  const endSentRef = useRef(false);
  const resumeBaselineRef = useRef(0);
  const endTutorSession = () => {
    const payload = endSessionPayload(messagesRef.current.map(toStored), endSentRef.current, resumeBaselineRef.current);
    if (!payload) return;
    endSentRef.current = true;
    fetch("/api/end-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => { /* best-effort */ });
  };

  /* Leaving the screen ends the conversation. `[]` deps: the cleanup is set up once and reads
     the refs when it actually runs, so a strict-mode double mount (which happens before
     anything is typed) logs nothing, and a real leave logs exactly once. A reward hold never
     outlives the screen, and no timer fires into a screen that is gone. */
  useEffect(() => {
    return () => {
      window.clearTimeout(cheerTimer.current);
      window.clearTimeout(wipeTimer.current);
      releaseRef.current?.();
      endTutorSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A fresh board greets: a new opener (never the one shown last), and Iris waves. A layout
     effect, so the greeting is the right one on the first frame it is painted. */
  useLayoutEffect(() => {
    setSeeds(rollGreeting());
  }, [visit]);
  useEffect(() => {
    setWaving(true);
    const t = window.setTimeout(() => setWaving(false), WAVE_MS);
    return () => window.clearTimeout(t);
  }, [visit]);

  // "Explain this" on a flashcard arrives as a question already in the field.
  useEffect(() => {
    try {
      const seed = sessionStorage.getItem("eyebot_tutor_seed");
      if (seed) {
        sessionStorage.removeItem("eyebot_tutor_seed");
        setInput(`Please explain this and the key concepts behind it: ${seed}`);
      }
    } catch { /* ignore */ }
  }, []);

  /* Keep the newest line on the board. Only the lesson scrolls, never the page. A reopened
     conversation opens at its end instead of scrolling the whole way there. The end of a
     stream counts: that is when a nudge is circled and "Your turn!" is drawn under it. */
  useEffect(() => {
    const box = lessonRef.current;
    if (!box) return;
    const smooth = motionOk() && !jumpRef.current;
    jumpRef.current = false;
    box.scrollTo({ top: box.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, [messages, waiting, streamingId, phase]);

  /* The coins for a question leave its sticky note and land in the HUD. Fired here, after the
     note is on the board, from a grant recorded by send(): once, and never from a render. */
  useEffect(() => {
    const flight = pendingFlight.current;
    if (!flight) return;
    pendingFlight.current = null;
    const from = rootRef.current?.querySelector(`[data-mid="${flight.id}"] .tu-sticky`) ?? fieldRef.current;
    if (!from) return;
    const r = from.getBoundingClientRect();
    const box = lessonRef.current?.getBoundingClientRect();
    const y = r.top + r.height / 2;
    flyLumens({
      x: r.left + r.width / 2,
      y: box ? Math.min(Math.max(y, box.top + 24), box.bottom - 24) : y,
      amount: flight.amount,
    });
  }, [messages]);

  // After NEW CHAT or RESUME from the keyboard the pressed key is gone: the field takes focus.
  useEffect(() => {
    if (!focusFieldRef.current) return;
    focusFieldRef.current = false;
    fieldRef.current?.focus({ preventScroll: true });
  }, [phase]);
  const pressedByKeyboard = () => document.activeElement?.matches(":focus-visible") ?? false;

  /* Attach: refuse what can't be sent and SAY why, then downscale the rest. Slot accounting
     is a REF, not `shots.length`: prepareImage decodes and re-encodes the file (100ms+ for a
     phone photo) and nothing sets state before it, so a second paste inside that window would
     read the same count, both would think all three slots were free, and the surplus image
     would be dropped with nothing to explain it. Reserving synchronously lets the second call
     see the truth and say "up to 3". */
  const reservedRef = useRef(0);
  const [preparing, setPreparing] = useState(0);
  const addFiles = async (files: File[]) => {
    const { accepted, rejected } = triageFiles(reservedRef.current, files);
    reservedRef.current += accepted.length;
    let why = rejectionMessage(rejected);
    if (!accepted.length) { if (why) setNotice(why); return; }
    setPreparing((n) => n + 1); // before the first await: this is what gates ASK
    const prepared: PreparedImage[] = [];
    for (const file of accepted) {
      try { prepared.push(await prepareImage(file)); }
      catch { reservedRef.current = Math.max(0, reservedRef.current - 1); }
    }
    if (prepared.length < accepted.length) why = `${why} Some images could not be read.`.trim();
    // Never clear with an empty string: a concurrent call may have just written a real one.
    if (why) setNotice(why);
    if (prepared.length) setShots((prev) => [...prev, ...prepared].slice(0, MAX_IMAGES));
    setPreparing((n) => n - 1);
  };
  const removeImage = (id: string) => {
    setShots((prev) => prev.filter((i) => i.id !== id));
    reservedRef.current = Math.max(0, reservedRef.current - 1);
    setNotice("");
  };

  // A file dragged over the board can be dropped anywhere on it. Dragged text is left alone.
  const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    // Every child is a hit-test target, so a bare dragleave fires as the pointer crosses one.
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) void addFiles(files);
  };

  const cheer = () => {
    setCheering(true);
    window.clearTimeout(cheerTimer.current);
    cheerTimer.current = window.setTimeout(() => setCheering(false), CHEER_MS);
  };

  /* ASK. Pressed with nothing to send, it sends nothing and puts the caret in the field. */
  const send = async () => {
    const raw = input.trim();
    const attached = shots;
    if (!raw && attached.length === 0) {
      fieldRef.current?.focus();
      return;
    }
    // `preparing` is the window where an image is still being decoded: sending now would ask
    // about a picture that never rode along. Enter reaches here too, so the guard lives here.
    if (preparing > 0 || busyRef.current || wipingRef.current) return;
    busyRef.current = true;
    /* Rewards wait for the reply. Held BEFORE anything is enqueued, in the same handler, so
       the queue cannot open the "first question" reward over the answer being written. */
    const release = hold();
    releaseRef.current = release;

    // An attachment sent with no typed question still has to ask something. The server
    // substitutes the same default, so the board and the model see one question.
    const text = attached.length ? imageOnlyText(raw) : raw;
    const sid = sidRef.current ?? `sess-${Date.now()}`;
    sidRef.current = sid;
    // Chat Lumens have no daily cap. The grant is synced so the HUD and the daily goal,
    // which both read the server's total, count it.
    const granted = addChatXp(XP_REWARDS.chatMessage);
    const question: TutorQuestion = {
      type: "user", id: Date.now().toString(), text,
      images: attached.length ? attached : undefined,
      imageCount: attached.length || undefined,
      paid: granted > 0 ? granted : undefined,
      fresh: true,
    };
    const thread = [...messagesRef.current, question];
    commit(thread);
    setPhase("chat");
    setInput("");
    setShots([]);
    reservedRef.current = 0;
    setNotice("");
    setWaiting(true);
    // Saved at once, so the conversation is on the board next time even if they leave now.
    persistThread(thread, sid);
    if (granted > 0) {
      syncGamification({ xp_delta: granted, hearts_used: 0 });
      pendingFlight.current = { id: question.id, amount: granted };
    }
    cheer();
    grantAchievements(user?.studentId ?? "", ["first_chat"]).forEach(enqueue);
    await deliver(thread, question, sid, release);
  };

  /* TRY AGAIN, on a reply that did not finish. The same question goes back without the half
     reply, and it was already paid for, so nothing is earned twice. */
  const askAgain = () => {
    if (busyRef.current || wipingRef.current || !canAskAgain(messagesRef.current)) return;
    busyRef.current = true;
    const release = hold();
    releaseRef.current = release;
    const thread = messagesRef.current.slice(0, -1);
    const sid = sidRef.current ?? `sess-${Date.now()}`;
    sidRef.current = sid;
    // The pressed key is about to go: a keyboard moves on to the field.
    if (pressedByKeyboard()) fieldRef.current?.focus({ preventScroll: true });
    commit(thread);
    setNotice("");
    setWaiting(true);
    void deliver(thread, thread[thread.length - 1] as TutorQuestion, sid, release);
  };

  /* Send the thread, which ends with `question`, and write the reply under it. */
  const deliver = async (thread: TutorMessage[], question: TutorQuestion, sid: string, release: () => void) => {
    const attached = question.images ?? [];
    // Attachments ride the FINAL turn only: they ask about the message they arrived with, and
    // re-sending them every turn would re-bill them. The server enforces the same rule.
    const apiMessages = thread.map((m, i) =>
      m.type === "user"
        ? {
            role: "user",
            content: m.text,
            ...(i === thread.length - 1 && attached.length
              ? { images: attached.map(({ mime, data }) => ({ mime, data })) }
              : {}),
          }
        : { role: "assistant", content: m.content },
    );

    const replyId = `ai-${Date.now() + 1}`;
    // Write the reply as it stands. A board that no longer ends with this exchange is left alone.
    const write = (content: string, ending?: TutorReply["ending"]) => {
      const cur = messagesRef.current;
      const last = cur[cur.length - 1];
      if (last?.type === "ai" && last.id === replyId) commit([...cur.slice(0, -1), { ...last, content, ending }]);
      else if (last?.id === question.id) commit([...cur, { type: "ai", id: replyId, content, ending, fresh: true }]);
    };
    // The reply as it ends: on the board, and saved, so a reopened thread tells the same story.
    const finish = (content: string, ending?: TutorReply["ending"]) => {
      write(content, ending);
      persistThread([...thread, { type: "ai", id: replyId, content, ending }], sid);
    };
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ messages: apiMessages }),
      });
      const refused = await refusalReason(res);
      if (refused) {
        setRefusedId(replyId);
        finish(refused);
        return;
      }
      if (!res.ok || !res.body) throw new Error("Stream unavailable");

      write("");
      setWaiting(false);
      setStreamingId(replyId);

      const { text, ending } = await readReply(res.body, write);
      finish(text || FALLBACK_CONTENT, ending === "whole" ? undefined : ending);
    } catch {
      finish(FALLBACK_CONTENT, "failed");
    } finally {
      setWaiting(false);
      setStreamingId(null);
      busyRef.current = false;
      release();
    }
  };

  /* RESUME. Opening a different conversation ends whatever was live, then arms the guards for
     the reopened one with its own length as the baseline. */
  const resumeSession = (s: StoredSession) => {
    if (busyRef.current || wipingRef.current) return;
    endTutorSession();
    endSentRef.current = false;
    resumeBaselineRef.current = s.messages.length;
    focusFieldRef.current = pressedByKeyboard();
    jumpRef.current = true;
    sidRef.current = s.id;
    commit(s.messages.map(fromStored));
    setPhase("chat");
  };

  /* NEW CHAT. The conversation ends exactly as it would on leaving: logged once, already
     filed with the saved notes. Then the eraser crosses the board and the greeting comes
     back. The log goes out BEFORE the wipe and the guards are re-armed only after it, so
     pressing again mid-wipe, or leaving mid-wipe, cannot log the same conversation twice. */
  const newChat = () => {
    if (busyRef.current || wipingRef.current) return;
    wipingRef.current = true;
    endTutorSession();
    focusFieldRef.current = pressedByKeyboard();
    setWiping(true);
    wipeTimer.current = window.setTimeout(() => {
      commit([]);
      sidRef.current = null;
      endSentRef.current = false;
      resumeBaselineRef.current = 0;
      wipingRef.current = false;
      setWiping(false);
      setPhase("landing");
      loadRecent();
      setVisit((n) => n + 1);
    }, motionOk() ? WIPE_MS : 0);
  };

  // A starter goes into the field and stops there. On a laptop the caret follows it.
  const fillStarter = (text: string) => {
    setInput(text);
    if (window.matchMedia("(pointer: fine)").matches) fieldRef.current?.focus();
  };

  const busy = waiting || streamingId !== null;
  const last = messages[messages.length - 1];
  const lastReply = last?.type === "ai" && last.content && !last.ending && last.content !== FALLBACK_CONTENT && last.id !== refusedId ? last.content : null;
  const yourTurn = phase === "chat" && !busy && lastReply !== null && isNudge(lastReply);
  const line = irisLine({ phase, cheering, busy, lastReply });
  const mood: TutorMood = cheering ? "groove" : waving && phase === "landing" ? "wave" : "idle";
  const asked = messages.filter((m) => m.type === "user").length;
  const earned = messages.reduce((n, m) => n + (m.type === "user" ? m.paid ?? 0 : 0), 0);
  const ready = (input.trim().length > 0 || shots.length > 0) && !busy && preparing === 0 && !wiping;

  return (
    <div
      ref={rootRef}
      className={cx("tu", wiping && "is-wiping")}
      data-phase={phase}
      data-dragging={dragging || undefined}
      data-testid="tutor"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <TutorIris mood={mood} line={line} name={firstName} />
      <p className="gm-sr" aria-live="polite" data-testid="tutor-spoken">{spokenReply(last, busy)}</p>

      <div className="tu-tools">
        {phase === "landing" ? (
          <p className="tu-rate">
            <img src={COIN} alt="" width={24} height={24} />
            <span><b>+{XP_REWARDS.chatMessage}</b> a question</span>
          </p>
        ) : (
          <GameKey tone="cream" className="tu-wipe-key" disabled={busy || wiping} onClick={newChat} data-testid="tutor-new">
            <EraserIcon />New<span className="tu-new__rest"> chat</span>
          </GameKey>
        )}
      </div>

      <div className="tu-frame">
        <div className="tu-slate gm-dark">
          <h1 className="tu-sign"><span>Tutor</span></h1>
          <div className="tu-side" aria-hidden="true">
            {phase === "landing" ? <EyeDoodle /> : <Score asked={asked} earned={earned} />}
          </div>
          {phase === "landing" ? (
            <Greeting
              greeting={pickTutorGreeting(seeds.o, seeds.s)}
              firstName={firstName}
              sessions={recent}
              onStarter={fillStarter}
              onResume={resumeSession}
            />
          ) : (
            <Lesson ref={lessonRef} messages={messages} streamingId={streamingId} waiting={waiting} yourTurn={yourTurn} onAgain={!busy && !wiping && canAskAgain(messages) ? askAgain : undefined} />
          )}
          <div className="tu-dust" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
          <div className="tu-wipe" aria-hidden="true"><i /></div>
        </div>
        <Tray
          ref={fieldRef}
          value={input}
          onChange={setInput}
          onAsk={() => void send()}
          busy={busy}
          ready={ready}
          placeholder={yourTurn ? "Have a go…" : "Ask EyeBot anything…"}
          images={shots}
          onAddFiles={(f) => void addFiles(f)}
          onRemoveImage={removeImage}
          notice={preparing > 0 ? "Preparing your image…" : notice}
        />
      </div>
    </div>
  );
}
