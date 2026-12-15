"use client";
/* The handover that ends a consult: Findings and Next steps, each dictated or typed, then
 * SUBMIT (docs/design-locks.md, "Patients, the voice consult"). The words and the framing
 * are the typed station's: a handover within the student's role, never a diagnosis.
 * Presentational: the engine owns the text, the one-shot dictation and the submit latch. */
import { GameKey } from "@/components/game/GameKey.tsx";
import { Glyph } from "./glyphs.tsx";

type Field = "findings" | "recommendation";

export interface HandoverProps {
  findings: string;
  recommendation: string;
  onFindings: (v: string) => void;
  onRecommendation: (v: string) => void;
  dictating: Field | null;
  canDictate: boolean;
  onDictate: (f: Field) => void;
  /** Critical steps still outstanding: a count, never which ones. */
  criticalLeft: number;
  /** Why the microphone is not helping, when it is not. */
  micNote: string;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
  onBack: () => void;
}

const FIELDS: { id: Field; label: string; hint: string }[] = [
  { id: "findings", label: "Findings", hint: "What you found and recognised: key history, test results, any red flags." },
  { id: "recommendation", label: "Next steps", hint: "Routine, or escalate: to whom, how urgently, and what you tell the patient." },
];

export function Handover(p: HandoverProps) {
  const value = { findings: p.findings, recommendation: p.recommendation };
  const set = { findings: p.onFindings, recommendation: p.onRecommendation };
  const ready = p.findings.trim() !== "" && p.recommendation.trim() !== "";
  return (
    <div className="pt-doc" data-testid="handover">
      <section className="gm-panel pt-card" aria-labelledby="pt-handover-title">
        <h1 className="gm-ribbon pt-card__ribbon" id="pt-handover-title">Handover</h1>
        <p className="pt-card__lead">
          Hand over what you found and what should happen next, within your role. You do not diagnose
          or prescribe; that is the doctor&rsquo;s. If nothing is urgent, say so: &ldquo;routine, patient
          follows appointment time&rdquo; is a complete answer.
        </p>
        {p.criticalLeft > 0 ? (
          <p className="pt-warn" data-testid="critical-left">
            <Glyph name="miss" />
            <span>{p.criticalLeft} critical step{p.criticalLeft === 1 ? "" : "s"} not done yet. You can still go back to the patient.</span>
          </p>
        ) : null}

        {FIELDS.map((f) => {
          const on = p.dictating === f.id;
          return (
            <div className="pt-field" key={f.id} data-dictating={on}>
              <label htmlFor={`pt-${f.id}`}>{f.label}</label>
              <div className="pt-field__row">
                <textarea
                  id={`pt-${f.id}`}
                  data-testid={`handover-${f.id}`}
                  value={value[f.id]}
                  onChange={(e) => set[f.id](e.target.value)}
                  placeholder={f.hint}
                  rows={3}
                  maxLength={2000}
                />
                {p.canDictate ? (
                  <GameKey
                    className="pt-field__mic"
                    aria-label={on ? `Stop dictating ${f.label.toLowerCase()}` : `Dictate ${f.label.toLowerCase()}`}
                    aria-pressed={on}
                    data-testid={`dictate-${f.id}`}
                    disabled={p.submitting}
                    onClick={() => p.onDictate(f.id)}
                  >
                    <Glyph name="mic" />
                  </GameKey>
                ) : null}
              </div>
              {on ? <p className="pt-field__on" role="status">Listening. Say it, then pause.</p> : null}
            </div>
          );
        })}

        {p.micNote ? <p className="pt-card__note">{p.micNote}</p> : null}
        {p.error ? <p className="pt-warn" role="alert" data-testid="submit-error"><Glyph name="miss" /><span>{p.error}</span></p> : null}

        <div className="pt-card__keys">
          <GameKey tone="cream" data-testid="handover-back" disabled={p.submitting} onClick={p.onBack}>
            <Glyph name="back" />
            Patient
          </GameKey>
          <GameKey
            tone="gold"
            size="lg"
            pulse={ready && !p.submitting}
            busy={p.submitting}
            disabled={!ready || p.submitting}
            data-testid="submit-key"
            onClick={p.onSubmit}
          >
            <Glyph name="send" />
            {p.submitting ? "Grading" : "Submit"}
          </GameKey>
        </div>
      </section>
    </div>
  );
}
