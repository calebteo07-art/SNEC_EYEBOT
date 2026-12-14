"use client";
import { useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  Badge, Button, Card, Chip, EmptyState, ErrorState, Input, OtpField, ProgressBar, ProgressRing,
  Sheet, SparkGlyph, TabPanel, Tabs, toast, useIdlePause,
} from "@/components/craft";
import { isSoundOn, setSoundOn, subscribeSound } from "@/lib/sound.ts";
import { cue } from "@/lib/feedback.ts";
import "./specimen.css";

const RAMPS: Array<[string, Array<string | number>]> = [
  ["brand", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950, 1000]],
  ["ink", [0, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]],
  ["success", [50, 100, 500, 600, 700, 900]],
  ["warning", [50, 100, 500, 600, 700, 900]],
  ["danger", [50, 100, 500, 600, 700, 900]],
  ["lumen", [50, 100, 500, 600, 700, 900]],
  ["paper", ["", "-sunk", "-line"]],
];

const swatch = (token: string) => ({ "--sw": `var(--ct-${token})` }) as CSSProperties;

function Swatches() {
  return (
    <div className="sp-ramps">
      {RAMPS.map(([name, steps]) => (
        <div key={name} className="sp-ramp">
          <h3 className="sp-ramp__name">{name}</h3>
          <ul className="sp-ramp__row" role="list">
            {steps.map((s) => {
              const token = name === "paper" ? `paper${s}` : `${name}-${s}`;
              return (
                <li key={token} className="sp-sw" style={swatch(token)}>
                  <span className="sp-sw__chip" aria-hidden="true" />
                  <code>{name === "paper" ? `paper${s}` : s}</code>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SoundToggle() {
  const on = useSyncExternalStore(subscribeSound, isSoundOn, () => false);
  return (
    <Chip pressed={on} onClick={() => { setSoundOn(!on); if (!on) cue("correct"); }}>
      {on ? "Sound and vibration on" : "Sound and vibration off"}
    </Chip>
  );
}

export function CraftSpecimen() {
  const iris = useRef<HTMLImageElement>(null);
  useIdlePause(iris);
  const [tab, setTab] = useState("today");
  const [deck, setDeck] = useState<string[]>(["Glaucoma"]);
  const [modal, setModal] = useState(false);
  const [sheet, setSheet] = useState(false);
  const toggle = (d: string) => setDeck((v) => (v.includes(d) ? v.filter((x) => x !== d) : [...v, d]));

  return (
    <main className="sp">
      <header className="sp-hero">
        <img ref={iris} className="sp-hero__iris ct-breathe" src="/brand/iris.png" alt="Iris, the EyeBot mascot" width={160} height={160} />
        <div className="sp-hero__copy">
          <p className="sp-kicker">EyeBot design system</p>
          <h1 className="sp-h1">One toy box for every screen</h1>
          <p className="sp-lede">
            The Crafted toy foundation: one blue taken from Iris’s own eye, three typefaces, and the components every
            screen is rebuilt from. Tap anything; nothing here sends data.
          </p>
          <div className="sp-row"><SoundToggle /></div>
        </div>
      </header>

      <section className="sp-section" aria-labelledby="sp-colour">
        <h2 className="sp-h2" id="sp-colour">Colour</h2>
        <p className="sp-note">Brand hue 248 in OKLCH, sampled from iris.png. Ink greys share the hue; paper is the warm canvas.</p>
        <Swatches />
      </section>

      <section className="sp-section" aria-labelledby="sp-type">
        <h2 className="sp-h2" id="sp-type">Type</h2>
        <div className="sp-grid">
          <Card title="Fredoka for game moments" headingLevel={3}>
            <p className="sp-display">6-day streak!</p>
            <p className="sp-display sp-display--sm">Glaucoma basics, level 3</p>
          </Card>
          <Card title="Atkinson Hyperlegible for learning" headingLevel={3}>
            <p className="sp-question">A 62-year-old reports a sudden, painless loss of vision in his right eye this morning. What do you check first?</p>
            <blockquote className="sp-quote ct-quote ct-quote--opens">“Confirm the patient’s ID first, then measure visual acuity in each eye.”</blockquote>
          </Card>
          <Card title="Atkinson Mono for numbers" headingLevel={3}>
            <dl className="sp-mono">
              <div><dt>Timer</dt><dd className="sp-mono__big">08:00</dd></div>
              <div><dt>One-time code</dt><dd>406 090</dd></div>
              <div><dt>Temporary password</dt><dd>Q0o-8Bl1-O0x</dd></div>
              <div><dt>Case</dt><dd>C010</dd></div>
            </dl>
          </Card>
        </div>
      </section>

      <section className="sp-section" aria-labelledby="sp-controls">
        <h2 className="sp-h2" id="sp-controls">Controls</h2>
        <div className="sp-grid">
          <Card title="Buttons" headingLevel={3}>
            <div className="sp-row">
              <Button size="lg">Start deck</Button>
              <Button variant="secondary">Review mistakes</Button>
            </div>
            <div className="sp-row">
              <Button variant="ghost">Skip for now</Button>
              <Button variant="danger" size="sm">Delete account</Button>
              <Button disabled size="sm">Locked</Button>
            </div>
          </Card>
          <Card title="Chips and badges" headingLevel={3}>
            <div className="sp-row">
              {["Glaucoma", "Cataract", "Visual acuity", "Patient safety"].map((d) => (
                <Chip key={d} pressed={deck.includes(d)} onClick={() => toggle(d)}>{d}</Chip>
              ))}
            </div>
            <div className="sp-row">
              <Badge tone="success">Correct</Badge>
              <Badge tone="danger">Missed</Badge>
              <Badge tone="warning">Under 2 min</Badge>
              <Badge tone="lumen" count>+120</Badge>
              <Badge>New</Badge>
            </div>
          </Card>
          <Card title="Tabs and progress" headingLevel={3}>
            <Tabs
              label="Quest view"
              idBase="sp-tabs"
              value={tab}
              onChange={setTab}
              items={[{ id: "today", label: "Today" }, { id: "week", label: "This week" }, { id: "all", label: "All time" }]}
            />
            <TabPanel idBase="sp-tabs" id="today" value={tab}>
              <div className="sp-stack">
                <ProgressBar label="Today’s quests" value={2} max={3} valueText="2 of 3" />
                <ProgressBar label="Level 4" value={340} max={500} valueText="340 / 500" tone="lumen" />
              </div>
            </TabPanel>
            <TabPanel idBase="sp-tabs" id="week" value={tab}>
              <div className="sp-row"><ProgressRing label="Weekly goal" value={5} max={7} valueText="5/7" /></div>
            </TabPanel>
            <TabPanel idBase="sp-tabs" id="all" value={tab}>
              <ProgressBar label="Decks mastered" value={9} max={26} valueText="9 of 26" tone="success" />
            </TabPanel>
          </Card>
          <Card title="Fields" headingLevel={3}>
            <div className="sp-stack">
              <Input label="Email" type="email" hint="Your SNEC email address." placeholder="name@snec.com.sg" />
              <Input label="Password" type="password" error="That password is too short. Use at least 12 characters." defaultValue="eye" />
              <OtpField label="One-time code" hint="Six digits, sent to your email." />
            </div>
          </Card>
        </div>
      </section>

      <section className="sp-section" aria-labelledby="sp-overlays">
        <h2 className="sp-h2" id="sp-overlays">Overlays</h2>
        <div className="sp-row">
          <Button variant="secondary" onClick={() => setModal(true)}>Open a modal</Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>Open a sheet</Button>
          <Button variant="secondary" onClick={() => toast("Deck saved", { tone: "success", body: "Glaucoma basics is in your queue." })}>Show a toast</Button>
        </div>
        <Sheet
          open={modal}
          onClose={() => setModal(false)}
          title="Leave this station?"
          actions={<><Button variant="ghost" onClick={() => setModal(false)}>Stay</Button><Button variant="danger" onClick={() => setModal(false)}>Leave and lose progress</Button></>}
        >
          <p className="sp-body">You have answered 4 of 9 steps. Leaving now ends the attempt and it counts as unfinished.</p>
        </Sheet>
        <Sheet variant="sheet" open={sheet} onClose={() => setSheet(false)} title="Pick a deck" actions={<Button onClick={() => setSheet(false)}>Start</Button>}>
          <p className="sp-body">On a phone this docks to the bottom of the screen, where your thumb is.</p>
        </Sheet>
      </section>

      <section className="sp-section" aria-labelledby="sp-states">
        <h2 className="sp-h2" id="sp-states">Empty and error states</h2>
        <div className="sp-grid sp-grid--2">
          <Card>
            <EmptyState title="No decks yet" art="/brand/iris.png" action={<Button variant="secondary">Browse decks</Button>}>
              Pick a topic and Iris will build your first deck.
            </EmptyState>
          </Card>
          <Card>
            <ErrorState title="We couldn’t load your quests" action={<Button variant="secondary">Try again</Button>}>
              Your connection dropped. Your streak is safe; try again when you’re back online.
            </ErrorState>
          </Card>
        </div>
      </section>

      <section className="sp-section sp-dark" data-surface="dark" aria-labelledby="sp-dark">
        <h2 className="sp-h2" id="sp-dark">Dark showpiece</h2>
        <p className="sp-note">Check-in, the OSCE station, flashcards and rewards use the deep end of the same blue.</p>
        <div className="sp-reward">
          <p className="sp-reward__hype">LET’S GO! 6-day streak</p>
          <p className="sp-reward__lumens"><SparkGlyph className="sp-reward__spark" /> +120 <span>Lumens</span></p>
          <ProgressBar label="Level 4" value={460} max={500} valueText="460 / 500" tone="lumen" />
          <div className="sp-row">
            <Button size="lg" onClick={() => cue("reward")}>Claim reward</Button>
            <Button variant="ghost">Later</Button>
          </div>
        </div>
      </section>
    </main>
  );
}
