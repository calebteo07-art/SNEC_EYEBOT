"use client";
/* The consult's screen (docs/design-locks.md, "Patients, the voice consult" and its type-mode
 * amendment): the card before, the consult room, the handover and the debrief, one at a time,
 * in the room, talked or typed.
 *
 * It decides nothing. The engine (useConsult) owns what happened; the pure rules
 * (consult.ts, and the station's own aurora/lib modules) say what that means; this file only
 * turns the two into the props each view draws. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { displayName } from "@/aurora/lib/displayName";
import { FORFEIT_LUMENS } from "@/aurora/lib/forfeitGuard";
import { scoreBuckets } from "@/aurora/lib/scoreBuckets";
import { buildSessionHtml, type SessionExportData } from "@/aurora/lib/sessionExport";
import { performedOnly } from "@/aurora/lib/stationGate";
import { isRevealed, stepDisplay } from "@/aurora/lib/stationMask";
import { formatClock, paceRead } from "@/aurora/lib/stationTimer";
import { tierLabel } from "@/aurora/lib/tiers";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { Rods } from "@/components/lost/Corridor.tsx";
import { DoorCard } from "@/components/lost/DoorCard.tsx";
import { NOTES } from "@/components/lost/lostModel.ts";
import { useAuth } from "@/screens/AuthContext";
import { Before } from "./Before.tsx";
import type { PhaseRows } from "./Clipboard.tsx";
import { ConsultRoom, type IrisMood } from "./ConsultRoom.tsx";
import { avatarOf, exportText, faultLine, floorLine, floorOf, micKey, plateOf, saidRows, scriptRows } from "./consult.ts";
import { Debrief } from "./Debrief.tsx";
import { Handover } from "./Handover.tsx";
import { useConsult } from "./useConsult.ts";

export function TalkScreen() {
  const caseId = useParams().caseId as string;
  const c = useConsult(caseId);
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);

  // Iris hops when a step ticks, then settles.
  const [mood, setMood] = useState<IrisMood>("idle");
  const cheered = useRef(c.cheer);
  useEffect(() => {
    if (c.cheer === cheered.current) return;
    cheered.current = c.cheer;
    setMood("cheer");
    const t = setTimeout(() => setMood("idle"), 1600);
    return () => clearTimeout(t);
  }, [c.cheer]);

  const station = c.station;
  const info = station?.case;
  const typed = c.mode === "type";
  const steps = useMemo(() => (station?.checklist.phases ?? []).flatMap((p) => p.steps), [station]);
  const said = useMemo(() => saidRows(c.messages, c.patientName), [c.messages, c.patientName]);
  const script = useMemo(() => (typed ? scriptRows(c.messages, c.patientName) : []), [typed, c.messages, c.patientName]);
  const done = performedOnly(c.ticked, c.skipped).length;

  const leave = (
    <Sheet
      open={c.leaveConfirm}
      onClose={c.cancelLeave}
      title="Leave the consult?"
      actions={
        <>
          <GameKey tone="danger" data-testid="leave-confirm" onClick={c.confirmLeave}>Leave, lose {FORFEIT_LUMENS}</GameKey>
          <GameKey tone="gold" data-testid="leave-cancel" onClick={c.cancelLeave}>Stay</GameKey>
        </>
      }
    >
      <p className="pt-leave" data-testid="leave-sheet">
        You have not handed over yet. Leaving now forfeits <b>{FORFEIT_LUMENS} Lumens</b> and the consult counts as not done.
      </p>
    </Sheet>
  );

  if (c.loadError) {
    return (
      <div className="pt-doc" data-testid="consult-error">
        <div className="lc-hang">
          <Rods />
          {c.loadError === "api" ? (
            <DoorCard note={NOTES.consultFailed} as="h1" data-testid="consult-failed">
              <GameKey href="/cases">Back to patients</GameKey>
            </DoorCard>
          ) : (
            <DoorCard note={c.loadError === "locked" ? NOTES.consultLocked : NOTES.consultMissing} as="h1" data-testid={`consult-${c.loadError}`}>
              <GameKey tone="gold" size="lg" href="/cases">Back to patients</GameKey>
            </DoorCard>
          )}
        </div>
      </div>
    );
  }

  if (!station || !info) {
    return (
      <div className="pt-doc" data-testid="consult-loading" aria-busy="true">
        <section className="gm-panel pt-card">
          <p className="gm-ribbon pt-card__ribbon">{typed ? "Typed consult" : "Voice consult"}</p>
          <p className="pt-card__lead" role="status">Getting the room ready…</p>
        </section>
      </div>
    );
  }

  if (c.phase === "before") {
    return (
      <>
        <Before
          mode={c.mode}
          name={info.patient.name}
          age={info.patient.age}
          complaint={info.patient.presenting_complaint}
          procedure={station.checklist.procedure_name}
          minutes={info.estimated_minutes}
          look={c.look}
          resumed={c.wasResumed}
          canListen={c.canListen}
          canSpeak={c.canSpeak}
          onStart={c.start}
          onTalk={typed && c.canListen ? () => c.switchMode("talk") : undefined}
          onBack={() => c.requestLeave("/cases")}
        />
        {leave}
      </>
    );
  }

  if (c.phase === "graded" && c.result) {
    const result = c.result;
    const save = () => {
      if (saved) return;
      const checklist = station.checklist.phases.flatMap((p) => p.steps.map((s) => ({
        phase: p.name, action: s.action, critical: s.critical,
        done: c.ticked.has(s.step_number) && !c.skipped.has(s.step_number), skipped: c.skipped.has(s.step_number),
      })));
      const data: SessionExportData = {
        meta: {
          caseId, caseTitle: info.title, patientName: info.patient.name, patientAge: info.patient.age,
          topic: info.topic, difficulty: tierLabel(info.difficulty),
          studentName: displayName(user?.fullName, "Student"), dateStr: new Date().toLocaleString(),
        },
        pace: paceRead(c.clock.elapsedMs, info.estimated_minutes, checklist.filter((s) => s.done).length, checklist.length),
        score: {
          score100: result.score_100, verdict: result.verdict, safe: result.safe,
          missedCritical: result.missed_critical, buckets: scoreBuckets(result),
        },
        summary: {
          highlights: c.coaching?.highlights ?? [], didWrong: c.coaching?.did_wrong ?? [],
          missed: c.coaching?.missed ?? [], focus: c.coaching?.focus ?? "",
        },
        checklist,
        patientTranscript: c.messages.filter((m) => m.channel === "patient")
          .map((m) => ({ who: m.role === "user" ? "Student" : info.patient.name, text: m.content })),
        actionTranscript: saidRows(c.messages.filter((m) => m.channel === "eyebot"), info.patient.name)
          .map((r) => ({ who: r.name, text: exportText(r) })),
      };
      const url = URL.createObjectURL(new Blob([buildSessionHtml(data)], { type: "text/html;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `EyeBot-OSCE-${caseId}-${new Date().toISOString().slice(0, 10)}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setSaved(true);
    };
    return (
      <Debrief
        result={result}
        coaching={c.coaching}
        topic={info.topic}
        lumens={c.lumens}
        lumensSaved={c.lumensSaved}
        saved={saved}
        onSave={save}
        deck={c.deck}
        onAgain={() => window.location.reload()} // the attempt is graded and cleared, so this starts a new one
        onMore={() => c.requestLeave("/cases")}
        onHome={() => c.requestLeave("/homepage")}
      />
    );
  }

  if (c.phase === "handover") {
    const criticalLeft = steps.filter((s) => s.critical && (!c.ticked.has(s.step_number) || c.skipped.has(s.step_number))).length;
    return (
      <>
        <Handover
          findings={c.findings}
          recommendation={c.recommendation}
          onFindings={c.setFindings}
          onRecommendation={c.setRecommendation}
          dictating={c.dictating}
          canDictate={c.canListen && !typed}
          onDictate={c.dictate}
          criticalLeft={criticalLeft}
          micNote={c.fault && c.canListen && !typed ? faultLine(c.fault).replace("type to the patient", "type your handover") : ""}
          submitting={c.submitting}
          error={c.submitError}
          onSubmit={() => void c.submit()}
          onBack={c.backToPatient}
        />
        {leave}
      </>
    );
  }

  // ── In the consult. ──
  const name = c.patientName;
  const floor = floorOf(c.phase, c.target, c.handsOnly);
  const faulted = !!c.fault;
  const typing = c.typing || faulted;
  const key = micKey({
    phase: c.phase, canListen: c.canListen, micOn: c.micOn, listening: c.listening,
    handsOnly: c.handsOnly, target: c.target, fault: faulted,
  });
  const lastYou = [...c.messages].reverse().find((m) => m.channel === "patient" && m.role === "user")?.content ?? "";
  const toIris = c.target === "examiner";

  const phases: PhaseRows[] = station.checklist.phases.map((p) => ({
    name: p.name,
    steps: p.steps.map((s) => {
      const state = stepDisplay(s.step_number, c.ticked, c.skipped, c.gateStep);
      const open = isRevealed(state);
      return {
        n: s.step_number,
        text: open ? s.action : "", // a masked step's words never reach the page
        state,
        critical: open && s.critical,
        note: c.grades[s.step_number] ?? "",
        mask: Math.min(1, s.action.length / 90),
      };
    }),
  }));

  // The skip valve's warning, in the typed station's own words.
  const skipNote = "Iris looks for this step in your work first. If it still isn't there, it is recorded as not completed and you move on.";
  const hands = c.procedure
    ? {
        say: c.procedure.label,
        sub: typed ? "Type how you do it, step by step. Iris is reading." : "Say how you do it, step by step. Iris is listening.",
        keys: [{ id: "__back", label: "Not now", primary: false }],
        skip: c.canSkip,
      }
    : c.handKeys.length
      ? {
          say: c.handsOnly ? "Your hands!" : "This step has a key too.",
          sub: c.dualHint || (c.handsOnly ? "Press the step when you have done it." : ""),
          keys: c.handKeys.map((a) => ({ id: a.key, label: a.label, primary: c.handsOnly })),
          skip: c.canSkip,
        }
      : c.canSkip
        ? { say: "Stuck on this step?", sub: typed ? skipNote : "Iris will check what you have said once more before moving on.", keys: [], skip: true }
        : null;

  const timeUp = c.clock.tone === "over" ? "Time is up. Finish and hand over when you are ready: nothing is lost." : "";
  // Typed, the notes stay above the field: a prompt no message carries, the two-part hint,
  // time up. The skip valve's warning is the stuck strip's own line; beside a step's key the
  // skip key's words stand alone, as they do out loud.
  const note = typed
    ? (c.card?.note ? c.card.line : "")
      || (c.dualHint && !hands?.sub ? c.dualHint : "")
      || timeUp
    : c.dualHint && !hands?.sub ? c.dualHint : timeUp;

  return (
    <>
      <ConsultRoom
        mode={c.mode}
        patientName={name}
        title={`${name}, ${info.patient.age}`}
        procedure={station.checklist.procedure_name}
        look={c.look}
        phase={c.phase}
        floor={floor}
        avatar={avatarOf(floor, c.emotion, c.hearing)}
        listening={c.listening}
        hearing={c.hearing}
        clock={formatClock(c.clock.elapsedMs)}
        clockGuide={info.estimated_minutes > 0 ? `of ${info.estimated_minutes} min` : ""}
        over={c.clock.tone === "over"}
        plate={plateOf({ floor, name, spoken: c.spoken, interim: c.interim, lastYou, card: c.card, listening: c.listening, typing })}
        floorText={floorLine(floor, name, c.listening, c.mode)}
        mic={{
          label: key.label,
          glyph: c.listening || c.phase !== "yours" ? "mic" : "mic-off",
          busy: key.busy,
          disabled: key.action === "none" && !key.busy,
          primary: c.canListen && !faulted && !(c.handsOnly && !toIris),
        }}
        typing={typing}
        typeOnly={!c.canListen || faulted}
        typeHint={typed ? (toIris ? "Tell Iris how" : "Type what you say") : toIris ? "Type how you do it" : c.dualHint || `Type to ${name}`}
        sendable={c.phase === "yours" && !(c.handsOnly && !toIris)}
        sendPrimary={!c.canListen || faulted}
        note={note}
        hands={hands}
        phases={phases}
        done={done}
        total={steps.length}
        said={said}
        irisMood={mood}
        onMic={c.pressMic}
        onTyping={c.toggleTyping}
        onSend={(text) => c.send(text, "typed")}
        onEnd={c.end}
        onLeave={() => c.requestLeave("/cases")}
        onHand={(id) => {
          if (id === "__back") { c.cancelProcedure(); return; }
          const a = c.handKeys.find((k) => k.key === id);
          if (a) c.performAction(a);
        }}
        onSkip={() => void c.skipStep()}
        skipLabel={typed ? (c.skipping ? "Checking your work…" : "Unable to complete this checklist item") : "I can’t do this step"}
        skipBusy={c.skipping}
        script={script}
        replying={c.phase === "thinking" || c.phase === "speaking"}
        marking={c.marking}
        typeTo={toIris ? "To Iris" : `To ${name}`}
        canTalk={c.canListen}
        canSwitch={c.phase === "yours"}
        onTalk={() => c.switchMode("talk")}
      />
      {leave}
    </>
  );
}
