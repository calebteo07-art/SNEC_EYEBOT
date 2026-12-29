# Design Locks

Settled UI design decisions. A **locked** feature is refined, not redesigned: state
which acceptance criterion you're changing, or consciously break the lock with a new
brief via `/design-lock`. This ledger exists because the June-2026 session audit found
the same features rebuilt from scratch repeatedly (flashcards: 4+ full redesigns in 18
days) for lack of a written spec to refine against.

## "Crafted toy" foundation (Phase 0) — LOCKED 2026-12-14
Supersedes **Global language (2026-06-13)** below (my call, 2026-12-14: pairing A,
warm paper canvas, palette as shown). Every other lock in this
file is reopened by the redesign, but each is replaced only by its own screen's brief, in
order: Home → Tutor → Flashcards → OSCE/Cases → Check-in → League → Studio/onboarding/login →
Staff console → 404/error/empty. Until a screen migrates, its old lock still governs it.

**Job.** Give every screen one shared vocabulary (tokens, type, components, motion, sound,
metadata) and an automated gate that fails any drift, so seven visual languages become one.
No screen is redesigned in this phase; the foundation lands beside the old layers.

**Direction.** Crafted toy: the precision of Brilliant, the cozy, tactile delight of Nintendo
(Switch menus, Animal Crossing). Light paper canvas, ONE confident brand blue sampled from
Iris's own eye, chunky press-down controls with a solid bottom edge (no blur glow), crisp flat
code-drawn illustration. Iris (`frontend/public/brand/iris.png`, raster, untouched) and real
photos are the only rich imagery. Dark showpieces (check-in, OSCE station, rewards,
flashcards) use the deep end of the same blue family. Metaphor: a well-made toy, not a dashboard.

**Screen notes captured at confirmation (for their own briefs, not built here).**
- Flashcards (Phase 3) become a **dark showpiece** and "more addicting, like a game". The
  dark surface tokens therefore ship in Phase 0, not later.
- Tutor (Phase 2) "feels very flat, lacks depth, too basic": its brief must add depth with
  layered surfaces, solid edges and tinted shadows (never glass, glow or gradient text).

**Colour** (OKLCH; hex in the specimen).
- Brand, hue 248°: sampled from 11,597 iris pixels of `iris.png` (chroma-weighted mean 246°,
  median 248°, median L 0.54 C 0.095). 12 steps 50…1000; chroma raised to a confident peak at
  500 (`oklch(.64 .172 248)` #0191ee) and gamut-clamped. **Primary fill = brand-600 #0177c5**
  (4.7:1 with white text); press edge = brand-800; brand-500 is for large type/UI only (3.3:1).
- Ink (neutrals), hue 248°, chroma 0.002–0.019: 12 steps 0…950. Body text ink-900, secondary
  ink-700 (7.7:1), quietest allowed text ink-600 (5.5:1).
- Semantic, 6 steps each: success 150°, warning 70°, danger 25°, plus **lumen** 85° (reward
  gold for Lumens/chest/League). Text on light uses the 700 step or darker; 500/600 fills
  carry ink or white per the measured ratio. Info = brand.
- Canvas: **warm paper #fdfaf6** (`oklch(.985 .006 75)`), a 3-step paper family (canvas,
  sunk, line) that is the one sanctioned neutral outside hue 248. Cards are white.
- Gradients interpolate `in oklch` with eased multi-stop scrims only. The Gemini
  blue→purple→rose gradient is retired as a system colour.

**Type.** Display + text + mono, self-hosted with `next/font/local` from OFL files committed to
the repo (no Google fetch at build). **Chosen: pairing A "Toy box"**: Fredoka (display: game
moments, titles, big numbers; 500–700), Atkinson Hyperlegible Next (text: questions, feedback,
UI; 400–700), Atkinson Hyperlegible Mono (codes, timers, counters). Rejected: B Fraunces +
Source Sans 3, C Gabarito + Lexend. Rule-7 finding: of the three monos, only **Atkinson Hyperlegible
Mono** renders a slashed zero from its self-hostable build; JetBrains Mono and IBM Plex Mono
show a dotted zero and ignore `slashed-zero`. One modular type scale (≤ 8 sizes), body 16 px,
floor 12 px, weight ≥ 400 below 16 px. Mono + `slashed-zero tabular-nums` for OTPs, temp
passwords, IDs, timers, scores and counters.

**Tokens** (one file, `frontend/src/styles/tokens.crafted.css`, every name `--ct-`-prefixed
because the legacy layers already own `--ink`, `--paper`, `--radius-*` and `--font-display`;
the prefix drops when they are deleted): colour ramps above; type scale; spacing 4·8·12·16·24·32·48·64 (8 steps); 3 content
max-widths (reading 60ch, which measures ≈ 75 characters a line in Atkinson; app 1120 px;
wide 1360 px) + one page gutter `clamp(16px,4vw,40px)`;
radii 8/14/20/full; a `[data-surface="dark"]` scope (brand-950/1000 grounds, ink-0 text) for
the showpieces; elevation = solid bottom edge (0/3/5 px, tinted to the surface hue) plus
at most one tinted soft shadow for overlays; motion durations 120/200/320/500 ms, ease-out
`cubic-bezier(.23,1,.32,1)`, one press spring; z-index 8 named layers (base, raised, sticky,
nav, overlay, modal, toast, gate).

**Components** (`frontend/src/components/craft/`): Button (primary press-down, secondary,
ghost, danger; one primary per view), Chip, Card, Modal/Sheet, Tabs, ProgressBar + ProgressRing,
Toast, Badge, Input + OtpField, EmptyState, ErrorState. Every one ships with the 2 px brand
focus ring (2 px offset, ≥ 3:1 on light and dark), `white-space: nowrap` labels with ellipsis +
`title`, reduced-motion behaviour, and a 44×44 target on `(pointer: coarse)`.

**Sound + haptics.** `lib/sound.ts`: off by default, opt-in persisted in localStorage, short
soft tap / correct / reward sounds synthesised with Web Audio (no audio files, no loops), never
the only carrier of meaning. `lib/haptics.ts`: `navigator.vibrate` where supported, silent no-op
elsewhere, gated on the same opt-in and on reduced motion.

**Metadata (rule 2).** `metadataBase`, per-route title + description, Open Graph + Twitter with
a designed 1200×630 share image (Iris + wordmark, code-drawn layout, no new generated art), PNG
icons 192/512 + maskable + apple-touch, rewritten `manifest.json` (name EyeBot, brand theme
colour, canvas background, no "EyeQ", no forced portrait), `themeColor` = canvas.

**Gate (section 7 of the mega prompt).** A new assert harness under `frontend/tests/` run by
`scripts/start-harness.sh` on phone (390×844, coarse), phone landscape, tablet and laptop
(1440×900): text < 12 px or thin small text, axe-core AA contrast, wrapped control labels,
horizontal overflow, missing focus indicator on a keyboard pass, tap targets < 24 px (44 coarse),
non-compositor running animations + rAF fps < 24 at 4× CPU throttle, fonts outside the three,
console errors, per-route title/description/OG. Plus a source lint (100vh/h-screen, raw
hex/rgba outside the token file, `outline: none` without `:focus-visible`) and the Impeccable
detector pinned to **3.6.1**, the last release whose detector is readable JS (4.x is a launcher
that downloads a compiled engine, which can't be read before use, and has the `--github` flag
3.6.1 lacks): `detect` only, no hook, no `init`/`document`, no optional puppeteer, no install
scripts. It scans the migrated source files in CI and, through its own browser build, every
gated route in the harness. Any rule that fights a section-2 decision is suppressed with a
one-line reason (none needed yet). In Phase 0 the gate runs against the **`/craft` specimen
route** and in CI; legacy screens join (`CRAFT_ROUTES`, `tests/_craft_sources.mjs`) as each one
migrates. `CRAFT_GATE_CANARY=1` plants one violation per check and passes only if every check
fails, the proof a green run still bites.

**Acceptance criteria (Phase 0).**
- Swatches and three pairings shown and confirmed; chosen fonts self-hosted, `zero` verified.
- One token file; spacing ≤ 8 steps, ≤ 3 max-widths, z-index ≤ 8 named layers; every brand
  text/fill pair used for text passes WCAG 2.2 AA.
- The 11 core components render on the specimen route with focus ring, nowrap labels and
  reduced motion; the gate is green on all four viewports there.
- Sound off by default and persisted; haptics no-op where unsupported.
- Metadata, share image, icons and manifest pass rule 2.
- Old token layers stay; `docs/notes/crafted-toy-deletion-list.md` tracks every legacy layer,
  font and component to delete as screens migrate.
- typecheck, build, pytest and CI green; before/after screenshots of the specimen and Home.

**Carried lessons.** Grid items need `min-width: 0`; `overflow: hidden` flex children squash;
`.cs-modal` children need `flex: none`; phone tiers gate on `pointer: coarse`, never width;
never `next start` under standalone; bump `PERSIST_SCHEMA_VERSION` on a persisted shape change.

**Out of scope.** Redesigning any screen (Home is Phase 1); Iris and her sprite tiles; the
login eye photo, flashcard topic photos and OSCE patient faces; backend contracts; the Open
House film; any Gemini call.

### AMENDMENT 2026-12-14: "Full arcade" and the `competition` branch — LOCKED 2026-12-14
My calls during the Home brief. *"I want the whole app to be addicting and overstimulating like a
game"*, then, on seeing a flat blue arcade mock, *"too boring, looks like AI slop: I want a
masterpiece like a world-class game"*. Answers given: **full arcade everywhere** (learning
screens included), **game sounds on by default**, and four hooks: a **combo counter**,
**Lumens flying to a HUD**, **Iris reactions** and a **level-up ceremony**. This reopens three
Phase 0 decisions by name: "disciplined" personality, "loud wins, clear learning", and sound
off by default.

- **Two apps from one repo.** `main` and its Render service stay the app as it was before the
  redesign, for SP I&I. Every redesign phase from Home onward ships to the long-lived
  **`competition`** branch, which gets its own Render service on the same Supabase. Fixes the
  old app also needs still go to `main`.
- **Direction: Crafted toy → a world-class game.** Each student screen is a place: an
  illustrated 3D scene (generated, each batch listed and approved first) with the game sitting
  inside it. Objects you can tap are rendered 3D art or toy keys (one-hue gradient face, top
  gloss, 3 px ink outline, deep solid lip). Titles and numbers are Fredoka with an ink stroke.
  Colour still comes only from the token families; gold means Lumens and the one primary key.
  The staff console stays calm (unchanged).
- **Voice:** hype everywhere on student screens. Clinical *content* (questions, patient lines,
  feedback text) is still written plainly, because it must be learned correctly.
- **Sound: on by default.** The first sound follows the first tap (browser rule); the account
  menu turns it off and the choice persists. Haptics follow the same switch.
- **Hooks.** The HUD (profile + level, Lumens, streak) and the Lumens flight are shell
  components that join each screen as it migrates (Home first). Iris reacts with `iris.png`
  and her existing poses only. The app-wide reward banner already fires once per level, badge
  and achievement; it is redrawn in the new material in Phase 1. The **combo counter** is built
  with Flashcards (Phase 3) and the OSCE station (Phase 4).
- **Lifted from the banned list:** illustrated scene backgrounds, always-moving idle motion on
  every student screen, eased one-hue gradients and gloss on keys and bars, one colour per game
  kind.
- **Floors that stay, still enforced by the gate:** WCAG 2.2 AA text contrast (text sits on
  solid plates, never straight on a scene); text ≥ 12 px; ≥ 24 fps at 4× CPU throttle with every
  loop running, compositor-only; nothing flashes more than 3 times a second (WCAG 2.3.1,
  seizure safety); the OS reduced-motion setting stops loops (rewards still announce in words
  and sound); the focus ring; one primary key per view; no gradient text, glass blur, emoji
  icons or the retired Gemini gradient; Iris untouched.

## Global language — LOCKED 2026-06-13
Light "AURORA" system: Gemini-gradient accents on light surfaces, Google Sans,
the **mono EyeBot logo** (one black/white eye glyph — see the Mono-logo lock),
auto-collapsing Atlas Rail (72px → 248px on hover, pinnable).
Student app motion is CSS-only (`motion.css` + Reveal/RouteReveal) — no GSAP fx
wrappers (MotionProvider is not mounted).

## Mono EyeBot logo — LOCKED 2026-07-11
**Direction**: the EyeBot **brand logo mark** is ONE glyph, drawn once (`aurora/Logo.tsx`),
painted with `currentColor` and rendered strictly **monochrome — solid black on light
surfaces, solid white on dark** ("black or white depending on scenario", Caleb 2026-07-11).
The glyph is a **rounded eye outline + iris ring + pupil** (refined from the legacy 4-point
"Spark-Eye" sparkle — criterion changed: *glyph interior*). At ≤20px the ring collapses to a
solid iris disc for legibility (favicon/rail). The **favicon** (`public/icon.svg`) flips
black↔white via `@media (prefers-color-scheme: dark)`. The wordmark "EyeBot" is live mono
text in the app font (not a gradient). This is the mark on: rails (`Wordmark`), favicon,
login (`EyeLogo` → shared `<Logo>`), the CoBrand mark, and `BrandSplash`.
- **Out of scope (stays as-is)**: the Iris/Selena **mascot character** (Home greeting,
  dancing-Iris video, reply-bubble, Selena Studio, leaderboard headshots), the photoreal
  "Living Eye" login hero (`login-eye.png`), and the **SNEC** institutional logo.
- **Acceptance criteria when refining**: one source glyph (no second copy of the eye path
  anywhere); every surface solid black-on-light / white-on-dark, no colour on the mark;
  favicon flips with OS theme; mascot + Living-Eye hero + SNEC unchanged; WCAG-legible at
  every size; `aurora` harness + `frontend/tests/logo_mark_assert.mjs` green.
- Spec: `docs/superpowers/specs/2026-07-11-mono-eyebot-logo-design.md`.

## Login — LOCKED 2026-06-13
Kept verbatim from the original app (explicit user preference). Do not restyle.
**Amended 2026-07-11**: the login's eye glyph (`EyeLogo`) is the shared **mono `<Logo>`
mark** (refreshed with the rest of the app) — still mono ink on the light card, no colour
or brand chrome added, so "verbatim/minimal" holds. The photoreal Living-Eye hero is unchanged.

## First-login tour and password card, "Bring it into focus" — LOCKED 2026-12-29
Approved by me on 2026-12-29 as drawn on one contact sheet ("Yes, build it"). It replaces the
twelve-card first-run tour and gives the password card the app's own look. Sign-in itself is
unchanged (**Login — LOCKED 2026-06-13**).

**Job.** In about seven taps, a new student has used Patients, Flashcards and the Tutor once each
and has something real to start. They learn by doing it, never by reading a card.

**Why this shape (my answers).** The old tour was twelve cards to read before doing anything, and
its only key was Next. It still had the old gradient key and emoji titles. I wanted at most four
stops, each one something the student does, staged as boldly as Player Select and led by Iris.
A second staging, Iris running a lift between floors, lost: nothing about it said eyes.

**Direction: Iris's lens machine.** An optometrist's lens machine hangs in the Studio's painted
bay. Iris's own eye fills the small window. Each stop appears in the big one. Four lenses on the
wheel show where you are, and an earlier one takes you back. Toy material throughout: hard bands,
an ink outline, a solid lip, no glow. All of it is drawn in code except `iris.png`, the bay, the
three Home icons and the deck's own pinhole photo. Nothing was generated.

**The four stops.** Every word is in `components/tour/lines.ts` and nowhere else.
1. **Patients.** The eye chart is a blur. DROP IN THE PINHOLE makes it sharp. Teaches: here you
   ask and test.
2. **Flashcards.** One real card, word for word from the distance vision deck, about what just
   happened. Teaches: a card gives its reason at once. A wrong answer is met kindly ("Not quite,
   and that's fine"): it shows the student's answer, the right one and the same reason, and it
   costs nothing. The right answer is never the first one, because the first one opens with the
   focus ring on it. The photo loads with the tour, so the card never opens on an empty frame.
3. **Tutor.** The student picks one of two questions and Iris asks one back. Teaches: the tutor
   makes you work it out. Fixed text, never an AI call.
4. **Your turn.** The gold key starts something real, the cream key is PLAY A DECK FIRST.
   - Assistants and service associates call in Mdm Fatimah (`case_psa_007_snellen_va_pinhole`),
     technicians Mr Koh (`case_ot_015_pinhole_test_interpretation`). Both are Foundational, which is never locked.
   - Trainers and admins open the staff room.
   - **Iris never names the method here.** Knowing when to reach for the pinhole is a marked point
     in both cases, so she says "She's not seeing well. What can you find out?"

**The order stays: password → tour → Studio → check-in.** So the pick at stop 4 is kept, and the
screen says so ("She'll wait. First your look, then today's question."). It opens after check-in.

**What must hold.**
- **Shown once.** It is marked seen the moment it starts, so a reload never repeats it, and it
  never starts behind the password card. Skip and Esc end it for good.
- **The kept pick** opens once, for that student only, on the first Home after check-in. It
  survives a reload. Signing out or switching account removes it. If the patient is locked, missing
  or not in their list, it is dropped without a word and Home shows. If the list can't be read, Home
  shows and the pick waits for the next load.
- **It opens the briefing, never the consult**, by a full page load, because the microphone is
  only allowed to a page that loaded as the consult. Nobody can be charged for leaving a briefing.
- **Replay the tour** is in the account sheet. A replay never opens the Studio or check-in, its
  last screen drops the "She'll wait" line, and the pick opens at once.
- **Skip is on every screen**, and every key is on the screen, uncovered and at least 44 px.

**Layouts.** One sheet of 1440 by 900 that scales to any laptop, down to 1280 by 593 (a 720p
laptop's real window); a stack for upright phones, down to 320 wide; a phone on its side puts the
window left and the keys right. Zoomed to 400% it becomes the phone stack and scrolls, with
Iris's words and the first key on screen before any scrolling. Where the card has no room for its
photo it is as tall as its words, so the round window never cuts its corners.

**Motion.** Transform and opacity only. The blur is a still copy that cross-fades with the sharp
one: it is never animated. The wheel turns a notch between stops. With reduced motion the
screen simply changes.

**Keyboard and screen reader.** A native modal dialog, so focus stays inside. Each stop is
announced with its number, its name and Iris's line, and focus moves to the first key. Esc skips.
The machine, the chart and the drawing are hidden from screen readers, and the words carry the
meaning. The chalk drawing is described in one sentence.

**The password card.** Same steps, same words, same rules. A cream plate with the title on a
ribbon, 44 px show-password keys and one gold key, in front of the bay's round door. The forced card
can't be closed by Esc, not even for a moment. The change from the account sheet can. On a phone on
its side the new password and its repeat stand side by side, so the key is on screen.

**Nothing useful is lost.** What the old cards explained is now one line where it is met: the
chest when it opens (what the 2x boost or the streak freeze does), today's quests, and the badges.

**Deleted.** The card overlay, the anchor engine, their styles and their three tests.

**Tests.** `tour_logic.mjs` (stops per role, the start rule, the kept pick) and
`tour_assert.mjs` (the real build: every stop, wrong answer, skip, Esc, replay, once only, the pick
after check-in, dropped picks, roles, keyboard, every key at every size).

**Out of scope.** Sign-in, the Studio, check-in, `main`.

## Eyecon Studio (`/studio`), "Player Select" — LOCKED 2026-12-17
Proposed on 2026-12-16, revised on 2026-12-17, and approved by me for the build on 2026-12-17.

How it got here:
- My answers in four question rounds first became a pastel "wardrobe and mirror" mock, which I
  rejected as basic and boring ("I want something futuristic and like a game").
- Of three game concepts I chose **B, an arcade character-select screen**. I struck its sunburst
  and halftone as tacky and gave it **the lab finish of concept A**: a toy spaceship's fitting
  bay.
- An independent critique tested the mock at real browser viewports, and every finding is
  settled below.
- Two calls were mine on 2026-12-17: a painted backdrop for the bay, and a blue P1 cursor.

This lock refines the Eyecon parts of **First-run Selena onboarding — LOCKED 2026-07-06** and
its **REFINE 2026-07-14 "Eyecon Studio" arcade restyle** where named below, on the Phase 0
foundation and **Full arcade (2026-12-14)**. The sign-in screen is untouched. *(The first-run tour
was too, until "Bring it into focus" replaced it on 2026-12-29.)*
- Mock: `.tmp/door/mock/c-select2.html`, one `?view=` per state.
- Concepts: `.tmp/door/shots/concepts-studio.png` and `concepts-studio-b2.png`.
- Critique: `.tmp/door/research/critique-select.md`.
- Names and Iris's lines: `.tmp/door/iris-lines.md`.

**Job.** Make the Eyecon yours: pick one of the 83 preset looks and see it on yourself, big,
before you wear it. The Eyecon is the student's face everywhere else (the top bar, the account
menu, the League rows), so this one choice carries weight.

**Why this shape (my answers).** Most students come once, on first login (password → tour →
**Studio** → check-in), so the first visit has to be the great one: quick, and fun to browse.
What should feel rewarding is seeing the pick big, and browsing and finding the funny looks. The
old Studio was a form, and the wardrobe was a room; this is a game's select screen.

**One look at a time.** The Eyecon is one whole-look tile (`avatar_config.portrait`). Looks never
mix: the layered paper-doll was dropped in July 2026 because its layers misregistered. The four
groups only sort the 83 looks, and the Studio says so at every size:
- **The rule line.** "One look at a time" sits under the header. On a phone and sideways it
  replaces the "83 LOOKS" readout.
- **The swap line.** Iris says "Bye, *old look*! One look at a time." exactly once per visit: on
  the first pick in a group other than the group of the look on the stage before it.
  - When editing, the worn look counts as that look.
  - On first login the starter look never counts, so a first login's first pick never says it.

**The one primary action: wear it.**
- **The gold key.** One gold key, THAT'S THE ONE, reads like a select screen's READY confirm: a
  P1 chip and two chevrons. At 360 px wide and below, the chip and chevrons drop and the words
  stay.
- **Nothing to save.** This means no tap yet on first login, or, when editing, the pick equals
  the worn look.
  - The gold key is then `aria-disabled="true"`, stays focusable, and is drawn as an empty dashed
    gold slot (the shell draws no disabled key, so the Studio does).
  - Pressing it changes the key itself for 2 s: the border turns solid and the label reads PICK A
    LOOK FIRST. The open group's Random slot gets a static highlight ring, and Iris says "Tap a
    look first, or roll the dice."
- **Saving.** The gold key sits pressed down reading SAVING…, the dice is disabled, and the
  roster is inert.
- **Save failed.** While the error shows, the gold key reads TRY AGAIN.
- **Two kinds of random.**
  - The **Surprise me** key (cream, with a drawn dice) rolls across all 83.
  - Every group's roster opens with a "?" **Random** slot that rolls within that group.

**Direction: a character-select screen in a toy spaceship's fitting bay.** It uses the genre's
conventions, never any one game's look. Toy material throughout: one-hue gradient faces, top
gloss, a 3 px ink outline and a deep solid lip. Light is drawn as hard-edged shapes, never a blur
glow or glass blur. **No sunburst, halftone or speed stripes** (my call: tacky).
- **The bay.**
  - **The painted layer.** A painted backdrop (see **Art**): the bay wall in the deep blues, with
    seams and rivets, the round aperture bay door behind the look, the ceiling lamp, and the
    deck. `bay-wide` hangs behind the split and the upright stage band; `bay-tall` behind a phone
    on its side. It is hung so its door stands behind the look, covers the stage with margin at
    every size (no edge ever shows), and sits under a flat 28% `brand-1000` veil so the look and
    the banner stay crisp. The roster keeps its code-drawn wall. The deck is painted flat, never
    a 3D-transformed layer.
  - **On top.** A lit band that splits the stage from the roster on a diagonal. The code-drawn
    light cone stays only on a phone on its side, where it falls straight from the painted lamp;
    beside `bay-wide`'s lamp it read as a second light, so I dropped it there (2026-12-17).
- **The stage** (the left of the screen on a laptop, the top on an upright phone).
  - The looked-at tile stands large on a stacked-ring turntable with a contact shadow.
  - On every pick the look scans in: a bright bar sweeps down, revealing the new tile behind it.
  - A giant skewed name banner in Fredoka with an ink stroke carries a P1 flag and a state chip:
    - first login before a tap: "YOUR EYECON" with the chip PICK A LOOK and no look name;
    - an unsaved pick: TRYING ON (blue) · *name*;
    - the saved look: WEARING (green) · *name*.
  - A small chip names the group (OUTFITS).
  - When editing, a small WEARING plate with a thumbnail of the saved look sits at the stage's
    top, at every size, so the saved look and the pick are both always findable.
- **Iris.** `brand/iris.png` sits in the stage's corner; her line is in a comic speech bubble on
  a solid plate (I kept the bubble). `brand/poses/cheer.webp` replaces her on save. She is never
  redrawn, recoloured or rotated; she moves by translation only.
- **The roster.** A chamfered console in toy material holds:
  - the page's one `<h1>`, "Choose your look", with the rule line; on a laptop, also a mono
    "83 LOOKS" readout;
  - four group tabs as skewed key caps, each with a drawn glyph, the name and the count:
    **Outfits** (19), **Hats** (23 toppers), **Extras** (15 accessories) and **Faces** (26, in
    two trays, "Eyes & lashes · 14" and "Mouths · 12");
  - a grid of the open group's slots, with the Random slot first.

  Each slot is a recessed screen above a name tag, and is **framed on what that group changes**:
  - Hats on the top of the head;
  - Outfits on the body, never cropped;
  - Eyes on the eye;
  - Mouths on the mouth;
  - Extras on the item.

  The groups are the tile library's own categories, so Moustache, Plaster, Earmuffs and
  Headphones live in Extras. Re-sorting them would need a second mapping to keep in step with
  `PORTRAIT_TILES`, and with one look at a time the groups only sort.
- **Marks.**
  - **The pick:** the P1 cursor, a chunky cut-corner frame in bright blue and white with an ink
    outline and a P1 tag.
  - **The worn look:** a WEARING badge (`success-700` fill) and a green tick.
  - **Keyboard focus:** a second ring outside the cursor (`brand-200` with an ink edge, following
    the chamfer), so a picked-and-focused slot always looks different from a picked one.
  - **Tabs:** the tab holding the worn look wears a green tick. Each tab's accessible name is its
    visible text plus its marks, built from content, never an `aria-label` ("Hats 23 looks, trying
    on Crown, wearing Lab coat"), so what is seen is what is said (WCAG 2.5.3).
  - **Name tags** never change.
- **Colour means one thing each.** Blue is your pick: the P1 cursor, its tag and TRYING ON (my
  call: red means a wrong answer on Check-in and Flashcards). Green is wearing; gold is the one
  primary key. Red appears only in the roll's flicker and afterimages. The groups get no colours
  of their own. Every colour is a token or a mix of tokens.
- **The word.** The saved state is WEARING everywhere: the chip, the badge, the tab names and the
  item names. Never WORN.

**State table.** Each row is a `?view=` of the mock.
| State | Stage | Banner | Gold key | Iris says |
|---|---|---|---|---|
| First login, before a tap (`first`) | `DEFAULT_HERO` | YOUR EYECON · PICK A LOOK | aria-disabled | "Pick a look. You can change it later!" |
| Gold key pressed, nothing to save (`needpick`) | unchanged | unchanged | PICK A LOOK FIRST for 2 s | "Tap a look first, or roll the dice." |
| Trying on, pick ≠ worn (`picked`, `hats`, `extras`, `faces`) | the pick, scanned in | TRYING ON · *name* | enabled | the look's line |
| First cross-group pick of a visit (`swap`) | the pick | TRYING ON · *name* | enabled | "Bye, *old look*! One look at a time." |
| Rolling (`surprise`, `editroll`) | a striped silhouette of the incoming look | ROLLING · ??? | its prior state | a typing bubble |
| Roll landed | the rolled look | TRYING ON · *name* | enabled | the look's line |
| Editing, on open (`editopen`) | the worn look | WEARING · *name* | aria-disabled | "Back for a new look? Let's see." |
| Editing, trying on (`edit`) | the pick; the WEARING plate shows the worn look | TRYING ON · *name* | enabled | the look's line |
| Editing, pick = worn (`editsame`) | the worn look | WEARING · *name* | aria-disabled | the look's line |
| Worn look is not a tile; opens on Outfits (`composite`) | the default or axis composite via `<Eyecon>` | WEARING · Your current look | per the rows above | as above |
| Loading (`loading`) | an empty turntable | — | aria-disabled | — ("Loading looks…" in the console) |
| Saving (`saving`) | the pick | unchanged | SAVING…, pressed | unchanged |
| Saved (`saved`) | LOCKED IN beat, Iris cheers | a LOCKED IN stamp in place of the chips · *name* | LOCKED IN | "That's the one! Looking good." |
| Save failed (`error`, `editerror`) | the pick | TRYING ON · *name* | TRY AGAIN | "Hmm, that didn't save. Try again?" |

Editing opens on the worn look's group; first login opens on Outfits. Where the roster scrolls
inside its console (laptop, sideways), it opens with the pick, else the worn look, in view. Where
the page scrolls (upright phone), it opens at the top with the stage in view. BACK discards an
unsaved try-on without asking: most students edit rarely, and a confirm would be a second form.

**Copy.**
- Every look has a display name (`NAMES` in `studioLines.ts`); the tile id stays the save key.
- Face looks carry their noun ("Heart eye", "Open mouth", "Butterfly lashes").
- No name or line describes a human eye shape or ties an eye shape to character. So
  `eyeShape/round` is "Bubble eye", `almond` "Classic eye" and `upturned` "Pink tuft" (what the
  art shows).
- Singapore English: Plaster, Waist pouch, Moustache, Knight armour, Bubble tea.
- Names are data and may wrap (`data-ct-answer`); control labels never wrap or clip.

**Iris's lines (my call: one for every look).**
- 83 reactions, one per look, checked against the art on a contact sheet. They live in
  `.tmp/door/iris-lines.md`, moving to `studioLines.ts`. Six shared lines come from the state
  table.
- No line shares a content word with its look's name (the banner already shows it).
- No two lines share their first three words.
- None jokes about skipping study or being late for class.
- Each is ≤ 42 characters and takes at most two rows in every bubble.
- I may veto or rewrite any.
- Within each group the looks run in a curated order, the most delightful first (`ORDER` in the
  same file).

**The roll.** The dice or a Random slot picks a random look, never the pick, the worn look or the
last three rolled.
1. The dice opens the look's group first.
2. The stage blacks out to a striped silhouette of the incoming look under a "???" banner, and
   the roster readout counts ROLLING.
3. The P1 cursor hops through about 12 slots in about 1.1 s, slowing, with crisp red afterimage
   frames.
4. The cursor lands; the look scans in and Iris says its line.

Any tap skips to the result. After the dice, focus stays on the dice; after a Random slot, focus
moves to the landed slot. On first login a roll counts as the tap.

Flash safety: the cursor moves; it does not flash. It hops at most 10 times a second, its
afterimages fade with no brightness pulses, and the moving area stays far under WCAG 2.3.1's
small-area threshold.

**Accessibility.**
- **Live region.** One polite live region, `#say`, carries what Iris says and is debounced
  (~400 ms), so only the settled line is read.
  - After a roll it reads "Surprise! Trying on *name*, in *group*. *line*".
  - The bubble, the bar strip, the roll's silhouette and the afterimages are `aria-hidden`.
- **Tabs.** Tabs follow the APG tabs pattern: roving tabindex, arrow keys, Home/End, and
  `aria-controls` to one tabpanel.
- **Groups.** Each group, and each Faces tray, is a labelled `radiogroup`. `aria-checked` goes on
  the pick, else the worn look, else nothing. Arrow keys move through the grid in two
  dimensions: Left/Right one slot, Up/Down one row, Home/End to the group's ends.
- **Names.**
  - Items are named "*name*", "*name*, trying on" or "*name*, wearing now".
  - Random slots are named "Random outfit", "Random hat", "Random extra" and "Random face".
  - The stage image is named "Your Eyecon: *name*".
- **The gold key's description** is a static hint: "Wear this look and continue" on first login,
  "Wear this look" when editing.
- **Focus.** It is always visible (see **Marks**). After any key action (the gold key, the dice, a
  save, a failed save) focus stays on a control, never on `<body>`.
- **Save error.** A `role="alert"` message with an alert icon. It is inserted once, stays stable
  until the next save, and sits:
  - on a laptop, in the console between the grid and the keys;
  - on an upright phone or tablet, as a strip inside the fixed bottom bar, directly above the
    keys;
  - sideways, in the bottom bar, replacing Iris's line there.
- **Contrast and size.** AA contrast for all text, on solid plates. Focus rings are `brand-300`
  on the dark bay (≥ 3:1). Nothing is under 12 px; touch targets are ≥ 44 px on coarse pointers.

**Layout.** Sized for real browser viewports (after the taskbar, browser bars and OS scaling),
not screen sizes.
- **Laptop.**
  - The stage takes the left ~45%; the roster console takes the right, with the keys and the
    error under the grid. Nothing scrolls but the inside of the console.
  - Columns per group fill the console: at about 1440 px, Outfits 5, Hats 6 and Extras 4. Every
    last row holds at least half a row, and no console is left largely empty.
  - Rows that scroll inside the console always let a partial row peek, with a bottom fade and a
    chevron while there is more.
  - From 1700 px wide the stage grows with the window.
  - Below 1280 px wide the tabs stay on one row.
  - Below 700 px of height a compact tier shrinks the hero, Iris and the banner and uses a 56 px
    gold key.
  - Below about 520 px of height the page scrolls rather than clip.
- **Phone, upright** (and tablets held upright).
  - The page scrolls. The stage comes first at `clamp(220px, 34dvh, 330px)`: the look, the
    banner, and Iris's bubble beside her. Then one compact band with the `<h1>`, the rule line and
    the four tabs, then the grid.
  - Three slots to a row for Outfits, Hats and Extras; four for Faces. Trays are balanced: where
    a group would leave a lone slot, the Random slot spans two columns.
  - Once the stage is off screen:
    - the tabs stick under the top edge;
    - the fixed bottom bar adds a mini portrait of the pick and a strip with a small Iris and her
      line, so her reactions are never missed.
  - The bar holds the dice and the gold key. Safe-area insets on every edge; heights in `dvh`.
- **Phone on its side.**
  - The stage is at the left with its banner (and, when editing, a compact WEARING thumbnail).
  - The console at the right has the tabs as a vertical rail on its left edge, a small inline
    `<h1>`, no readout, and four slots to a row.
  - The bottom bar carries the arrow-only Back key (named "Back"), Iris's line (or the error), the
    dice and the gold key.
  - Safe-area insets left, right and bottom.
- **Narrow phones** (360 and 320 px wide): nothing is cut off, overlapped or clipped. No
  control's right edge passes the viewport.

**Not in the game shell (my call).** Full-screen both times. On first login the Studio is a step
of the gate, so a tab rail would be doors that bounce back; editing uses the same layout, so the
stage keeps its room on a phone and there is one design to test. It moves beside Check-in as
`app/(auth)/studio/` (the URL stays `/studio`), with its own top bar at every size:
- On first login, the EyeBot chip, which is not a link: saving is still the only way on (my call
  in round three). The cost I accept: while avatar saves fail, a new student can't get past the
  Studio.
- When editing, a BACK key to Home.
- The Studio's own sound key. The account menu, where the switch lives, can't be reached on first
  login. It is the same `eyebot_sound` setting.

**Sound** (code-made, like the rest of the app's cues; off with the sound switch):
- a short select blip on a pick, throttled so arrowing through a row doesn't chatter;
- a switch tick on a tab change;
- roll ticks that slow with the cursor;
- the existing reward chime on save.

**The save beat.** It happens on a successful save, inside the existing 1000 ms hand-off:
1. The banner stamps LOCKED IN.
2. The turntable's rings light one after another.
3. The look hops once.
4. Iris switches to her cheer pose.
5. The aperture door's blades close over the stage.

Under reduced motion it is one static frame: LOCKED IN, the cheer, the door closed.

**Loading and images.**
- **Slot images.** Slots show 256 px derivatives of the tiles, made once by a script that only
  resizes the 512 px originals (never redrawn, never regenerated), in
  `public/avatar/tiles-256/`. The stage shows the 512 px tile.
- **Load order.** The open group's slot images load eagerly; the other groups load after idle
  (`requestIdleCallback`, with a timeout). A tab switch to a group that hasn't loaded fetches it
  at high priority.
- **Budget.** Image bytes before the first interaction stay under 1 MB: the backdrop for the
  current orientation, one group's 256 px set, `iris.png` and the stage tile.
- **No layout shift.** Every `<img>` has its width and height; the stage waits for `img.decode()`
  before it scans a look in, and a newer pick cancels a stale decode; `cheer.webp` is preloaded
  after the first pick. Layout shift is 0.
- **While loading.** The console reads "Loading looks…" and the turntable is empty. The roster
  shows once the open group's visible slot images have decoded. Any slot not yet decoded shows an
  empty screen, then its image fades in; no empty slot is ever the finished state.
- **Load error:** today's `ApiErrorNotice`.

**Kept (unchanged).**
- The 83 preset tiles in `public/avatar/tiles/`: never regenerated, never redrawn.
- `avatar_config.portrait = "<category>/<id>"` and its fail-closed check against `PORTRAIT_TILES`.
- The `<Eyecon>` render paths: portrait tile, default look, axis composite.
- `DEFAULT_HERO` on the stage until the first tap; keeping it does not count as a pick; `canSave`.
- The save call and the 1000 ms hand-off: first login goes to `/checkin`, editing to `/homepage`.
- The first-login Studio gate (`?welcome=1`, Save as its only exit) and its fail-open
  `resolveCustomized`.
- The `eyebot_always_studio` dev override; Edit Eyecon from the account menu.
- No Lumens, no unlocks: all 83 free (my call).

**Changes by name.**
- **REFINE 2026-07-14, "one merged section, no category headers":** replaced by four groups, one
  on screen at a time. The single grid made 83 tiles one long scroll.
- **REFINE 2026-07-14, the Bricolage "Eyecon Studio" wordmark, the "Choose your fighter" rally line
  and the sticky preview column:** replaced by the stage, its name banner and the console's
  "Choose your look".
- **Manrope pin:** removed; the page uses the foundation fonts (unblocks dropping Manrope).
- **The "Eyecon saved!" pop-up card:** replaced by the save beat.
- **Emoji in keys (🎲, ✓):** replaced by drawn glyphs.
- **The save error:** now a persistent alert placed as in **Accessibility**, "Couldn't save your
  Eyecon. Check your connection, then try again.", with the gold key reading TRY AGAIN.

**Motion** (compositor-only except the scan-in's reveal; every loop stops under reduced motion):
- **A pick:** the P1 cursor springs to the pick. The stage scans the look in: the bar and the
  reveal, ≤ 500 ms. A new pick during a scan-in retargets it.
- **A pick's cost:** it changes only the stage and the two affected slots, never re-rendering the
  roster.
- **The roll** and **the save beat:** as above.
- **Idle** (Full arcade allows it): exactly two loops. The turntable's outer ring turns, and the
  gold key's shine runs. (The code-drawn door's turning arcs went with the code-drawn door.)
  The look itself never bobs. Nothing flashes more than 3 times a second.

**Art.**
- **The painted backdrop.** Batch `studio-bay-1` (approved and generated 2026-12-17, one call each): two images, `bay-wide` (16:9, laptop) and
  `bay-tall` (9:16, phone), by `tools/brand/generate_studio_art.py` on `gemini-3.1-flash-image`
  with `iris.png` as the style anchor, as Home's lobby was made. It is generated only after I
  approve the listed prompts (`--estimate`). It holds no text and no characters, and leaves the
  stage's floor and the console's side calm.
- **Code-drawn:** everything else, including the turntable, console, slots, banner, cursor and
  glyphs.
- **Existing rasters:** the tiles, `iris.png` and `poses/cheer.webp`.

**Files.**
- A new `components/studio/` (the screen, its parts and `studioLines.ts`) and `styles/studio.css`.
- The backdrops in `public/brand/studio/`.
- The 256 px slot set in `public/avatar/tiles-256/`, made by a resize script in `tools/`.
- The route moves to `app/(auth)/studio/`.
- `aurora/screens/EyeconStudio.tsx`, `aurora/studio.css` and the Manrope font are deleted, and
  the deletion list is ticked.
- `useSaveAvatar({ holdGate: true })` and `commitAvatar`: the new look goes into the cache on
  save, but `customized` (what the onboarding gate reads) flips at the hand-off, so a first
  login's save beat plays on /studio instead of the gate leaving mid-beat.
- The new files join `CRAFT_SOURCES`.

**Acceptance criteria.**
1. **Viewports.** At 1920×960, 1536×730, 1440×790, 1366×625, 1280×580, 1024×768, 820×1180,
   390×844, 390×664, 360×640, 320×640, 844×390, 667×375 and 667×320:
   - no control's box passes the viewport edge;
   - no control label wraps or clips;
   - nothing overlaps anything else;
   - the gold key and its lip are fully on screen at scroll 0;
   - every last row holds at least half a row.
2. **Phones.**
   - At scroll 0, at 390×664 and 360×640, one full row (slots and names) plus at least half of
     the second sits above the bar in every group. At 390×844 two full rows do.
   - Editing opens at scroll 0 with the stage and its WEARING chip or plate in view.
   - The sticky tabs, the mini portrait and Iris's bar line appear exactly when the stage is out
     of view.
   - The save error is inside the bar.
3. **`studio_assert.mjs` holds the screen; `eyecon_assert.mjs` keeps the gate around it.** The
   old harness's gate, tour-order, edit-anytime, Home, League and logout checks stay in
   `eyecon_assert.mjs`, with its Studio selectors moved to the new roster. The screen's own:
   - The groups hold exactly their tiles: 19, 23, 15 and 26 = 83, matching `PORTRAIT_TILES`.
   - A pick updates the stage, the banner and `#say`.
   - The gold key carries `aria-disabled="true"` while there is nothing to save, and pressing it
     shows PICK A LOOK FIRST and sets `#say` to the "Tap a look first" line.
   - The swap line fires exactly as specified (once per visit; never on a first login's first
     pick).
   - The dice picks a real tile from all 83, and a Random slot one from its own group. Neither
     picks the pick, the worn look or the last three.
   - Focus stays on the dice after a dice roll and moves to the landed slot after a Random roll.
     After every key action, `document.activeElement` is never `<body>`.
   - Save posts `<category>/<id>`; first login routes to `/checkin`, editing to `/homepage`.
   - A failed save shows the alert once, keeps it stable, and relabels the gold key TRY AGAIN.
4. **Words.** A logic test over `studioLines.ts` and `PORTRAIT_TILES` checks that:
   - every ref has a name and a line;
   - no line shares a content word with its look's name;
   - no line repeats, and no two lines share their first three words;
   - each line is ≤ 42 characters;
   - no opening word is used more than five times;
   - no name or line contains a banned term (eye-shape and ethnic terms such as "round eye",
     "almond eye", "slant"; "late for class").

   The harness renders every line (the 83, the six shared lines, and the swap line with the
   longest name) in the bubble at every size it checks, 320 px to 1920 px; each takes at most two
   rows and stays inside the burst's outline. The bubble's white is one shape with the burst: the
   line's own box, clipped to the drawn points (`PAPER` in `art.tsx`).
5. **Material.** The Studio's CSS has no raw colour literal, no `blur()`, no `backdrop-filter`,
   no blurred box-shadow or drop-shadow, no sunburst or halftone, and no 3D-transformed grid.
6. **The gate's repeat case.** After a save, reloading `/homepage` does not send the student back
   to the Studio; a failed avatar read does not either (fail-open).
7. **Existing tests.** `eyecon_studio_logic.mjs`, `eyecon_layers.mjs`, `display_name_assert.mjs`
   and `onboarding_order_test.mjs` still pass.
8. **Keyboard.**
   - Tabs and the grid work as in **Accessibility**.
   - On a keyboard pass, the focused slot's pixels differ from the same slot picked but not
     focused.
   - axe finds no violation, contrast is AA, and the craft gate passes.
9. **Images.**
   - Image bytes before the first interaction < 1 MB.
   - Every `<img>` has width and height.
   - Layout shift is 0 across a pick and a tab switch.
   - Once the roster shows, no visible slot holds an undecoded image.
   - After a tab switch on a throttled profile, no visible slot holds an undecoded image within
     1.5 s.
10. **Reduced motion.** No animation runs, a roll lands at once, the save beat is one static frame,
    and the hand-off still waits 1000 ms.
11. **Performance.** At 4× CPU throttle:
    - a pick produces no long task over 50 ms;
    - the scan-in and the roll hold ≥ 24 fps;
    - the idle loops hold ≥ 24 fps.

**Out of scope.** The sign-in screen, the first-run tour, the tile library and its generator, the
axis composite, the avatar API and every backend contract.

## Home (`/homepage`), "Game lobby" Phase 1 — LOCKED 2026-12-14
Supersedes **Home / Dashboard (LOCKED 2026-07-01, refined through 2026-08-06)**. The old lock's
770 lines live in git history (`97f2b5f:docs/design-locks.md`, lines 459–1228); its rules that
still hold are carried below. Built on the Phase 0 foundation as amended by **Full arcade
(2026-12-14)** above. Two mocks were shown first: a calm "crafted toy" Home, then a flat blue
arcade Home, which I rejected as "too boring, looks like AI slop: I want a masterpiece like a
world-class game". This brief is the third pass.

**Job.** A game lobby: in one glance, show a student today's quests and launch one. The lobby
pays out loudly (Lumens, level, streak, chest, League), and every reward is a little show.

**The one primary action: the quest board.** Today's three quests are the hero. Each quest row
carries its own launch (CLAIM or GO), and the board ends with a Free play row (Flashcards,
Patients, Tutor), so every action on Home starts from the quest board. Exactly ONE primary
(gold, bouncing) button on the screen: CLAIM on the first claimable quest, otherwise GO on the
first unfinished quest with a destination.

**Direction: Iris's room.** Home is a place, not a page. A generated 3D diorama of a cozy
eye-clinic lobby (slit lamp, phoropter, dot eye chart, round window) fills the screen, and the
game sits inside it:
- **The stage.** Iris (`iris.png` + her existing poses, untouched) stands in the room, big,
  with the greeting in a speech bubble. The Daily chest sits on the floor at her left and the
  League shield at her right: real 3D objects you tap, not tiles.
- **The quest board.** A thick-outlined cream board with a blue header ribbon, three star
  sockets that fill as quests finish, and rows built from a 3D icon, a chunky glossy progress
  bar, a coin reward chip and a pressable key.
- **Free play.** Three illustrated mode cards using the existing feature art
  (`brand/features/flash|vp|tutor.webp`).
- **Material.** Every pressable thing is a toy key: gradient face in one hue, gloss on the
  top half, a 3 px ink outline and a deep solid lip it presses onto. Titles and numbers are
  Fredoka with an ink stroke. Gold is reserved for Lumens and the one primary key.

**Layout.**
- **HUD** (the game bar; a shell component shown on migrated screens, so Home in this phase
  and each other screen in its own phase): profile button (the student's Eyecon in a ring with
  the level chip; opens the account menu), rank title + XP bar (the ONE level indicator),
  Lumens counter, streak counter (the ONE streak numeral; opens the streak sheet), a ×2 boost
  chip with its countdown while a boost runs, and a streak-at-risk countdown when today is not
  done. *(Refined 2026-12-17, two criteria, both shell-wide. **Layout, HUD:** at the top of a
  screen the HUD still stands bare on the scene; once the page scrolls, a flat band of the dark
  plate fades in behind it (opacity only), edged in ink with a zero-blur lip, so content never
  slides under bare pills. No blur, no glow, no gradient. **Motion:** the HUD's live flame and
  boost bolt bob four times when they appear (about 10 s), then rest; they had looped forever,
  the last loop left running on the League. Reduced motion: neither moves.)*
- **Laptop** (fine pointer): game tab rail | stage (Iris, chest, League shield) | **the
  console**: one docked dark panel holding the quest board, Free play, and under them the two
  quieter plates (this week's streak days, badges). *(Refined 2026-12-15, layout only: the
  brief first put the plates in a slim fourth column. Built, that column left the room's
  instruments poking out between loose tiles; one console reads as a game panel and gives
  Iris the whole left of the room.)*
- **Phone** (coarse, portrait): HUD; stage (chest · Iris · shield, bubble above) with the room
  as a band behind it; quest board; Free play; streak week and badges; game tab bar. Fold
  budget at 390×844: HUD, stage and all three quests with their buttons sit above the tab
  bar. Nothing scrolls sideways down to 320px (below 360px the profile is its portrait and
  level only).
- **Phone landscape** (coarse, short): the tab bar becomes a compact left rail; the room and
  the plates in the left column, the board and Free play in the right, so both end together.
  The room is narrow here, so Iris stands at the back with the chest and the shield in front
  of her, and the HUD keeps to one row (the streak clock says "left"; under 760px wide the
  profile is its portrait and level). This tier is chosen by pointer, orientation and height,
  never by width: a 667px or 740px phone on its side gets it too.
- **Tablet**: the phone column at a larger size.

**Motion (every loop compositor-only, ≥ 24 fps at 4× throttle, stopped under reduced motion,
paused off-screen and in a hidden tab).**
- Always on: Iris breathes and bobs; the sealed chest rattles every few seconds; the League
  shield floats; light motes drift across the room; the primary key bounces and a shine sweeps
  across it.
- On tap: every key presses down onto its lip with a spring and plays the tap sound.
- **Claim:** coins burst from the quest row and fly into the HUD Lumens counter, which ticks
  up; a star socket fills; Iris switches to her cheer pose; the reward sound plays.
- **All three claimed:** Iris grooves and the board's ribbon reads "ALL DONE!".
- **Chest:** a dark full-screen showpiece: the closed chest shakes, swaps to the open chest
  with a burst, and names the drop.
- **Level-up / badge / achievement:** the existing app-wide reward banner (once per level, from
  any screen) is redrawn in the same material: it and the chest opening share one dark
  showpiece (`.gm-show`).
- **Loading:** a migrated route loads on the game's own dark screen with the mono mark; routes
  still on the Atlas Rail keep the light brand splash.

**Sound.** On by default (the amendment); first sound after the first tap, as browsers
require; the account menu toggles it and the choice persists.

**Kept: mechanics and contracts (each already has a test; each keeps it).**
- An unknown is never a zero: a failed `/api/progress` or `/api/home` section renders an error
  state for that section only, never "0/3", "Level 1" or "no streak".
- The chest ceremony opens only from the claim's success callback, only on
  `ok && !already_claimed`; the drop is rendered only through `chestReveal()` (never
  `chest.label`, in text or any attribute).
- One claim in flight at a time; CLAIM exists only when `complete && !claimed`; the coin
  flight and cheer fire from the claim's success, never from render.
- Boost and streak-risk clocks keep ticking under reduced motion, never call `Date.now()`
  during render, and stay silent when `doneToday` is unknown.
- Post-session toast + confetti from the one-shot sessionStorage flag; the trainer/admin pool
  toggle; the account menu (Edit Eyecon, Change password, Log out); the greeting engine
  (`pickGreeting`, day-of-year rotation). *(The tour's Home stops went on 2026-12-29: see "Bring it
  into focus". Replay the tour joined the account menu.)*
- Every `/api/home` and `/api/progress` field and query key; the claim endpoints.

**Changes.**
- **Quest launches.** GO → `/flashcards` (deck quests), `/cases` (OSCE), `/chat` (tutor); the
  XP quest says "Anything counts!". Needs ONE additive field, `metric`, on each quest row of
  `GET /api/home` (nothing removed or renamed): the only backend change in this phase.
- **Carousel retired**; its three destinations are the Free play row.
- **One level indicator, one streak numeral** (both in the HUD).
- **Streak** = HUD counter + a "This week" row of seven days (done = check, today = flame,
  missed = empty with "missed" in its accessible label, rest days marked "rest"); the month
  calendar leaves Home.
- **Badges.** The Lumens vault (same 20 tiers, same unlock rule, same art) moves behind a
  Badges tile that opens a sheet.
- **Greeting.** Iris in her room replaces the Veo picnic card; Home stops loading
  `greeting-crew.mp4` (the file stays).
- **Shell.** Home gets the new game shell (tab rail / tab bar, HUD, scene). Screens that have
  not migrated keep their current shell until their own phase, so no unredesigned screen is
  re-laid-out by accident.
- **Deleted:** `home.css` (1,806 lines) and the Home components this replaces; the Home-only
  rules in `aurora.css`; the deletion list is updated.

**Generated art (batch `home-art-1`, approved 2026-12-14, `gemini-3.1-flash-image`, `iris.png`
as style reference only).** Prompts are pinned in `tools/brand/generate_home_art.py`; files in
`frontend/public/brand/home/`: `lobby-wide`, `icon-deck`, `icon-scope`, `icon-tutor`,
`icon-bolt`, `chest-closed` (redrawn once from `chest-open` so the two match), `chest-open`,
`lumen-coin`, `streak-flame`. The batch also drew a `lobby-tall` for phones; built, one room
on every screen read better (the phone shows the wide lobby as a band behind Iris), so the
tall one was never used and is not in the repo. Reused as is: `brand/tiers/*.webp` (League shields:
ember→bronze, volt→silver, solar→gold, nova→diamond, prism→platinum), `brand/lumen-badges/*`,
`brand/features/*`, `brand/reward-banners/*`, `brand/poses/*`.

**States covered.** Loading (static board shapes, no shimmer), progress unknown, quests
unknown, chest unknown, League unavailable, all quests claimed, first run (Level 1, no streak
yet), streak at risk, boost live, offline, reduced motion, sound off, keyboard order (HUD →
stage → quests → free play → plates).

**Acceptance criteria.**
1. Exactly one primary key on `/homepage` in every state; every quest with a destination has
   a working GO link; Flashcards, Patients and Tutor are reachable from the quest board.
2. One level readout and one streak numeral in the DOM at every viewport.
3. Phone 390×844 (coarse): HUD, stage and all three quests with their buttons are above the
   tab bar at first paint; no horizontal overflow down to 320 px. On its side (844×390, 740×360,
   667×375): one HUD row, the first quest's key on screen, and no word of a floor nameplate
   covered, the opened chest's long label included.
4. A claim, in the harness: one POST, coins reach the HUD counter, Iris shows the cheer pose;
   a repeat claim fires none of it. The chest ceremony opens once, only on a granted claim.
5. The craft gate is green on `/homepage` at phone, phone landscape, tablet and laptop, with
   every idle loop running (≥ 24 fps at 4× CPU throttle, compositor-only, nothing flashing more
   than 3 times a second), and Home's sources pass the source lint and Impeccable.
   *(The first Impeccable suppressions, as the foundation lock allows: `bounce-easing` on four
   lines of `game.css` / `home-lobby.css`, each waived in place with its reason. The rule
   matches the words "bounce" and "spring" in an `animation:` declaration; the four are the
   primary key's hop and three ceremony entrances on `--ct-ease-spring`, the foundation's one
   press spring. Line-scoped, so a new bounce anywhere else still fails.)*
6. Every kept rule above still has a passing test; the Home harnesses are rewritten for the
   new layout, not dropped; typecheck, build, pytest and CI green on `competition`.
   *(As built: `home_hud_assert` is the lobby's behaviour gate, `home_mobile_assert` its phone
   gate, and `/homepage` is in the craft gate. `home_carousel_assert` went with the carousel;
   the one rule of its that outlives it, "a mode card navigates on tap", is asserted in
   `aurora_assert` and `home_hud_assert`.)*

**Carried lessons.** Grid items need `min-width: 0`; `overflow: hidden` flex children squash;
measure used border widths (Chrome snaps 1.5 px to 1 px); text sits on solid plates so a
contrast probe has a colour to read; an empty selector sweep reads green, so each harness
asserts its scope is non-empty first.

**Out of scope.** A topic deep link into Flashcards (GO opens the deck picker; Phase 3); the
combo counter (Flashcards and the OSCE station, Phases 3–4); the other screens' content and
shell; the first-run tour's own look (built 2026-12-29); the check-in guard and first-login order; any
backend change beyond the additive `metric` field.

## Tutor (`/chat`), "Iris's classroom" Phase 2 — LOCKED 2026-12-15
Supersedes **Tutor Chat (LOCKED 2026-06-22, refined through 2026-08-12)**. The old lock's 58
lines live in git history (`bdf0f7a:docs/design-locks.md`, lines 659–716); its rules that still
hold are carried below. Built on the Phase 0 foundation as amended by **Full arcade
(2026-12-14)** above, and on the game shell Home shipped in Phase 1. The foundation lock holds
my read of the old Tutor: "feels very flat, lacks depth, too basic". The first mock for this
phase put the chat in Home's room beside Home's console, and I turned it down: "too similar
to homepage, I want something distinct yet very beautiful and a masterpiece". This brief is
the second pass: the Tutor gets its own room, its own colour and its own layout.

**Job.** Ask anything about eye care and be taught, not told: the tutor asks before it tells.
One glance says whose turn it is.

**The one primary action: ASK.** One gold key in the chalk tray, on screen in every state and
at every size. It hops while there is something to send. Pressed empty it sends nothing and
puts the cursor in the field. While a reply is on its way it is busy and cannot send twice.

**Direction: Iris's classroom.** Each mode is a room in Iris's clinic. Home is the lobby, warm
and sunlit, seen from a corner. The Tutor is the classroom, seen face on: one chalkboard as
wide as the wall, and **the board is the conversation**.
- **The board.** A slate-green chalkboard in a thick walnut frame with brass screws, a wooden
  chalk tray along its foot, sticks of chalk and a felt eraser on the ledge. The slate is not
  flat colour: eraser smudges, the sweep of the last wipe, a fine grain, darker corners.
- **The tutor writes in chalk.** A reply is white chalk straight on the slate, no bubble, with
  Iris's portrait beside it. A reply that only asks back (the nudge) is circled in yellow
  chalk under a "THINK FIRST" tag with a drawn bulb. While that nudge is the newest message a
  chalk arrow and "Your turn!" point down at the tray, and the field's placeholder reads
  "Have a go…".
- **The student sticks notes on it.** Each question is a yellow sticky note slapped onto the
  board, a little crooked, with a "+5" coin chip beside it.
- **Before a conversation.** The greeting is written across the board in big chalk, the name
  in yellow with a chalk squiggle under it. Under it, "Start with one of these": the five
  starter questions as index cards held by coloured magnets, each with a drawn glyph. Pressing
  one puts it in the field (it never sends by itself) and ASK starts hopping. Then "Pick up
  where you left off": up to three notes taped to the board (the question, the tutor's last
  line, how long ago), each with a RESUME key. With no saved conversation that block is not
  rendered at all.
- **Iris.** On a laptop she stands on a stack of books on the ledge, in front of the board,
  and throws a hard shadow onto it. On a phone she perches on top of the frame and looks down
  at the lesson. She reacts in a small speech bubble: "Good question!" when a question lands,
  three dots while a reply is on its way, "Your turn, {name}!" after a nudge. The tutor keeps
  the name it calls itself, EyeBot; Iris is its face.
- **The gutter** (laptop): a blue "TUTOR" sign hangs from the frame; under it a chalk doodle
  of an eye before a conversation, and during one a chalk tally (one stroke a question, struck
  through at five) with the Lumens this conversation has earned.
- **The tray is the composer.** Attach key, field, ASK, set into the wood.
- **Material.** The foundation's toy material on everything that can be picked up or pressed
  (ink outline, solid lip, gloss), chalk for everything written. Depth comes from four layers
  (wall, board, things pinned to it, things standing in front of it), and each front layer
  drops a solid, unblurred shadow on the one behind. No glass, no glow, no gradient text.
  Fredoka for the greeting, cards, keys and numbers; Atkinson Hyperlegible Next for every
  reply, note and the field, at 16 px or more; Atkinson Mono for anything code-like. Gold is
  for Lumens and ASK only.
- **Colour.** Slate green, walnut and chalk pastels, none of them new tokens: each is a mix of
  the foundation's (`success` with `ink` for the slate, `warning` with `ink` for the wood,
  tints of `lumen`, `danger`, `brand` and `success` for chalk, cards and magnets). Measured
  against the lightest patch of slate: reply text 7.9:1, quiet chalk 5.0:1, labels 4.8:1.

**Layout.** The screen never scrolls as a whole: the lesson scrolls inside the board, and what
passes under the ledge fades into the slate instead of being cut by it.
- **Laptop** (fine pointer): game tab rail | the board, wall to wall. Inside it a gutter on
  the left (sign, doodle or tally, Iris) and the lesson filling the rest. Pennants hang
  across the wall above.
- **Phone** (coarse, portrait): HUD; a strip of wall with the pennants and Iris perched on the
  frame; the board at full width; the tray; game tab bar. The five cards ride one row that
  scrolls sideways, so the saved notes are on the first screen too. In a conversation the
  strip gets shorter, Iris's bubble sits beside her and NEW CHAT hangs on the wall at the
  right, so nothing floats over the lesson.
- **Phone landscape** (coarse, short): compact left rail; the same board with a narrow gutter
  (sign, Iris and her bubble); no tally, doodles, books or tray ornaments. Chosen by pointer,
  orientation and height, never by width, so a 667 px or 740 px phone gets it too.
- **Tablet**: the phone layout at a larger size; the cards wrap instead of scrolling.

**Motion (every loop compositor-only, ≥ 24 fps at 4× throttle, stopped under reduced motion,
paused in a hidden tab).**
- Always on: Iris breathes; the sign sways on its strings; the pennants flutter; chalk dust
  drifts up off the board; each starter card jiggles in its turn; ASK hops while there is
  something to send; "Your turn!" bobs; dots bounce while a reply is on its way; a stick of
  chalk taps at the end of a line still being written (under 3 times a second).
- **Ask:** the sticky note slaps onto the board, coins fly from it into the HUD Lumens
  counter, which ticks up by 5; a stroke joins the tally; Iris hops in her groove pose and
  says "Good question!"; the coin sound plays.
- **Reply:** it is written onto the board as it streams; when it ends Iris settles and says
  whose turn it is.
- **NEW CHAT:** an eraser sweeps the board clean, then the greeting and the cards come back.
- Under reduced motion every state still changes (text, pose, tally, counter); nothing moves.

**Sound.** On by default (the amendment): the tap on keys and cards, the coin when Lumens
land. Nothing plays while a reply streams.

**Kept: mechanics and contracts.**
- `/api/chat` (request, SSE reply) is unchanged. The tutor prompt, the knowledge base and
  `tools/api/routers/chat.py` are not touched. No test or harness calls a model: each one
  mocks `/api/chat`.
- A reply is either a nudge or an answer (`parseReply`). The thread's first item is the
  student's; there is no seeded AI greeting.
- +5 Lumens a question (`XP_REWARDS.chatMessage`), granted when it is sent and synced as
  today. The coin flight, the chip and the tally stroke fire only when the +5 was really
  granted, never from render.
- The ever-fresh greeting (`tutorGreeting.ts`: opener and sub, no immediate repeat, last
  indices in `localStorage.eyebot_tutor_greet`), now chalked on the board, with the name in
  solid yellow chalk.
- The five starter questions, word for word, and what pressing one does (it fills the field).
- Reopenable conversations (`tutorSessions.ts`: the last three, restored whole and continued
  under the same id).
- Image attachments: up to three; paperclip, drag-and-drop and paste; a thumbnail strip with
  a remove key on each; one selection shared by the greeting board and the thread; ASK
  enables on text or an image; an image with no question sends `IMAGE_ONLY_PROMPT`; nothing
  is stored, and a reopened thread says "N images attached — not saved".
- A conversation's end is logged once (`/api/end-session`): on leaving and on switching
  conversation; a resumed one logs only what was added.
- A question handed over from another screen (`sessionStorage.eyebot_tutor_seed`) still
  arrives in the field, ready to send.
- A failed reply shows the existing fallback message, written on the board; the field keeps
  working.
- The portrait beside a reply is the default Iris, never a student's customised Eyecon.
- Decoration never outranks input. The old constellation earned that rule the hard way (it
  starved the composer for 30 s on a GPU-less runner); it now covers every idle loop here.

**Changes.**
- **Retired:** the constellation canvas (`ChatField`), the gradient name, Manrope, the
  electric-indigo accent, the glass header with the photo eye, and the landing's mascot
  video.
- **ASK is always there.** Send used to appear only after typing.
- **Starters open the board, on every device, and never sit inside a thread.** My 2026-07-17
  call took the shortcut questions off the phone thread; this keeps that and gives a phone a
  starting point instead of nothing.
- **New: NEW CHAT.** It ends the conversation exactly as leaving does (logged once), files it
  as a note, wipes the board and brings the greeting back.
- **New: the tally.** A count of this conversation's questions and Lumens, from what was
  really sent and granted.
- **No ceremony over an answer.** The first-question achievement used to open its banner on
  top of the first reply. A reward earned by asking (an achievement, a level-up) now waits
  until that reply has finished, then opens once.
- **The way out is the tab rail.** The 32 px back arrow goes; every target is 44 px or more
  on a coarse pointer.
- **The field shows focus.** The old composer removed its outline.
- **Shell.** `/chat` joins the game shell: tab rail or tab bar, HUD, and a new scene,
  `classroom`, the first one drawn in code.
- **Deleted:** the Tutor's rules in `aurora.css`, `ChatField`, `TutorLanding`, `FollowupChip`,
  and the Manrope files once nothing loads them; the deletion list is updated.

**Art.** No generated image and no model call: the wall, the board, the tray, the chalk, the
cards, the magnets, the books and every doodle and glyph are drawn in code (CSS and inline
SVG; two SVG filters give a clean stroke its chalk wobble and grain). The eye doodle is a
plain front view (lids, iris, pupil, a catchlight) with no labels. Reused as is:
`brand/iris.png`, `brand/poses/wave.webp`, `brand/poses/groove.webp` (Iris reacts with her
existing art only; no new pose is drawn), `brand/home/lumen-coin.webp`. The Tutor loads none
of Home's room art.

**States covered.** Arrival with and without saved conversations; a starter in the field;
sent and waiting; streaming; a nudge is newest (your turn); an answer is newest; a failed
reply; images attached, being prepared, and refused (too many, unreadable); a resumed thread
whose images were not saved; a question seeded from another screen; a long thread (the board
scrolls, the newest message in view); a tally past five; reduced motion; sound off; keyboard
order (rail → HUD → NEW CHAT → lesson → attach → field → ASK).

**As built (2026-12-15).** What the build settled that this brief left open or had wrong:
- **A lead is not a nudge.** A reply that thinks aloud and then answers keeps its opening
  line as quiet chalk beside a small bulb, uncircled. The yellow ring and THINK FIRST are
  only for a finished reply that only asks back, so the ring always means "your turn".
- **What a question pays.** "+5 a question" is a dashed chalk tag on a wiped patch in the
  board's top corner before a conversation. On a phone or tablet it hangs on the wall as a
  paper tag, where NEW CHAT will be, and under 360 px it is not shown. NEW CHAT takes its
  place once a conversation starts.
- **The greeting fills the board it has.** It is centred top to bottom when the board is not
  full. On a tall laptop with nothing saved it is written at the largest size with the
  corner doodle beside it; with saved notes it keeps the smaller hand so the notes fit above
  the ledge, and under 840 px of height a note drops its summary line.
- **A saved note gets room first.** The greeting is drawn from fourteen openers and sixteen
  second lines, and the longest of them pushed RESUME under the ledge. With a note to pick
  up, the greeting gives up its second line and corner doodle on a tablet and on a laptop
  under 840 px, and on a phone under 844 px it is written smaller with Iris lower. The
  first note and RESUME then clear the ledge with the longest opener and a ten-letter name
  at 390×844, 360×800, 820×1180, 1366×768 and 1440×900 (`tutor_mobile_assert` pins both
  longest openers). A 667 px phone and a 1024 px tablet are too short and scroll to it.
- **On its side** the starter cards are flat row cards in one row that scrolls sideways, as
  on the phone: five full cards do not fit in 390 px of height.
- **Keyboard order.** NEW CHAT comes before the lesson, not after it as first written: on a
  phone it hangs on the wall above the board, and one DOM order serves every size.
- **Chalk without a live filter.** Written chalk gets its grain from a tiled mask and the
  slate's grain is one background layer, both painted once. Only the two doodles use an SVG
  filter, and they never animate.
- **Two motion waivers**, line-scoped in `tutor.css` (`bounce-easing`): the sticky note's
  slap and a card's rattle under its magnet. A new bounce anywhere else still fails.
- **Entrances fill backwards.** The note's slap, Iris's bubble and the squiggle under the
  name end where the element already is, so none keeps a transform once settled
  (`fixed_overlay_assert`, which now waits for the screen before it samples).
- **The pennants swing ten times in one 36 s iteration**, not once in a 3.6 s one. React
  listens for `animationiteration` at the root, so every loop boundary wakes the main thread
  even for a composited animation: seventeen pennants cost 68 main-thread frames in 3 s of
  an idle board, 28 after. A new idle loop in this room gets a long iteration for the same
  reason, and `tutor_field_perf_assert` holds the field's latency to 5x of the still room.
- **Manrope is still loaded.** The Eyecon Studio pins it for its body text, so it goes in
  Phase 7. The typing-dot rules only the old Tutor used went with it; the OSCE station's
  text dots are untouched.

**Refined 2026-12-29, within the lock, my call.** Criterion 2 (whose turn) and the kept rule
"a failed reply shows the existing fallback message":
- **A reply that did not finish says so.** Half a reply keeps its words with "This reply was cut
  off." in pink chalk under them, never the THINK FIRST ring or "Your turn!". Under it, and under
  a failed reply, a cream TRY AGAIN key sends the same question again. It pays no second +5 and
  the new reply takes the old one's place. ASK stays the only gold key. A reopened thread keeps
  the note; TRY AGAIN is not offered there for a question whose picture was never saved.
- **A screen reader hears a reply once.** The lesson is no longer a live region (it was read out
  again at every few words). The finished reply is said once from a hidden line.

**Acceptance criteria.**
1. Exactly one primary key on `/chat` in every state, ASK, in the DOM and on screen before
   anything is typed. Pressed empty it sends nothing and focuses the field; with a question,
   two presses in one frame send one `/api/chat` request.
2. Whose turn: after a nudge the thread ends with a THINK FIRST ring and "Your turn!", the
   placeholder is "Have a go…" and Iris's bubble names the student; after an answer none of
   the three show.
3. Asking, in the harness with `/api/chat` mocked: the HUD Lumens counter rises by 5 and
   coins reach it; the tally gains one stroke; Iris shows her groove pose; the first-question
   reward is not on screen while the reply streams and opens once it ends; a second question
   opens no second reward.
4. NEW CHAT posts one `/api/end-session`, files the conversation as a note and returns to the
   greeting; pressing it again, or then leaving, posts nothing more. RESUME restores the
   whole thread.
5. Phone 390×844 (coarse): the greeting, the cards, the first saved note and the tray are
   above the tab bar at first paint; in a thread the tray and the newest message are on
   screen; no starter inside a thread on any device; no horizontal page overflow down to
   320 px. On its side (844×390, 740×360, 667×375): one HUD row, the field and ASK on screen,
   the lesson at least 300 px wide. Every target is at least 44×44 on a coarse pointer.
6. Its own place: `/chat` requests none of Home's room art, and every text and background
   pair on the board measures 4.5:1 or better. The craft gate is green on `/chat` at phone,
   phone landscape, tablet and laptop with every idle loop running (≥ 24 fps at 4× CPU
   throttle, compositor-only, nothing flashing more than 3 times a second), and the Tutor's
   sources pass the source lint and Impeccable. With the loops running at 16× throttle,
   typing in the field stays within budget of the same page with them stopped. Every kept
   rule above still has a passing test; the Tutor harnesses are rewritten for the new layout,
   not dropped; typecheck, build, pytest and CI green on `competition`.
   *(As built: `tutor_assert` is the classroom's behaviour gate (criteria 1 to 4, and this
   one's art and contrast checks), `tutor_mobile_assert` its phone gate (criterion 5),
   `tutor_field_perf_assert` the loops-running against loops-stopped comparison, and
   `tutor_board_logic` and `reward_queue_logic` hold the pure rules. `/chat` is in the craft
   gate twice, on its greeting and in a thread: the gate asks one question with `/api/chat`
   mocked, because nothing a student spends time with is in the DOM at load.)*

**Carried lessons.** Home's, plus: any text left in the body font pulls Inter onto a migrated
route; an `aria-label` that differs from the visible words fails axe, so hidden wording goes
in `.gm-sr`; a pending flag is not a latch, a ref is (the two-taps-in-one-frame bug); the
gate fails a button whose label wraps, so a card's two lines are authored, not left to the
browser; hiding a grid child re-flows its auto-placed siblings (the mock's lesson collapsed
into the gutter on a sideways phone), so every board child names its column; mix colours in
`oklab`, because `oklch` drags a near-grey partner's hue into the result.

**Out of scope.** The tutor prompt, the knowledge base and every backend route; new Iris
poses; rendered 3D props for the classroom (the code-drawn ones ship; a generated batch would
be its own listed, approved change); quest progress inside the Tutor (the "Ask the tutor"
quest counts each answered question since 2026-12-29, so a tracker here could now be true, but
it is its own change); the combo counter (Flashcards and the
OSCE station, Phases 3–4); voice input; a history beyond the last three conversations; how a
reply's text is formatted; the first-run tour's own look (built 2026-12-29). How the tray sits above
a phone's on-screen keyboard cannot be shown by a harness; I check that by hand on a phone.

## Patients, the voice consult (`/cases/[caseId]/talk`), "The consult room" — LOCKED 2026-12-15
New surface, the first of the Patients mode in the game. It does **not** supersede **Virtual
Patients / OSCE Station (2026-06-25)** below: that lock still governs the typed station
(`/cases/[caseId]`) and the patient list, which are redrawn in their own phase. Built on the
Phase 0 foundation as amended by **Full arcade (2026-12-14)** and on the game shell. What I
asked for: "the user can talk using their voice to a 2d character and they reply in real time
(a little delay is fine), something like a voice call with a friend, or you know the talking
tom game". My standing bar for a new mode: its own place, not a reskin of Home or the Tutor.

**Job.** Run the same OSCE station out loud: talk to the patient, hear them answer, do the
hands-on steps, hand over, and get the same checklist-scored debrief. One glance says who has
the floor.

**The one primary action: the microphone.** One gold key under the patient. It reads the
state in words: TAP TO TALK, LISTENING, CUT IN while the patient speaks, busy while they
think. Before the consult it is START; in the handover it is SUBMIT. When the checklist's
current step is hands-only, the gold key is that step's key and the mic waits (HANDS FIRST).
When the microphone cannot be used, SEND is the gold key and the mic reads TRY THE MIC, or
TYPE BELOW where the browser has no recogniser at all.

**Direction: the consult room.** Each mode is a room in Iris's clinic: Home is the sunlit
lobby seen from a corner, the Tutor is the green classroom seen face on. Patients is the exam
lane with the lights down, the way a real one is for a vision test: deep blue walls, one warm
lamp on the patient, a lit chart box on the wall. A dark showpiece, as the foundation
planned for the station.
- **The patient** sits in the exam chair facing you, drawn in code from the waist up in the
  toy material (ink outline, flat fills, one solid shadow). They are alive at rest (breath,
  blinks), lean in and watch you while you speak, look away while they think, and move their
  mouth while they speak, with a face that follows what they say (calm, worried, in pain,
  unsure, relieved). The lamp over the chair is bright while the floor is theirs and low
  while it is yours.
- **The chart box** on the wall is a tumbling-E chart: every optotype on a 5×5 grid (three
  bars, two gaps, each a fifth of the letter's height) and each row's height in the ratio of
  its line (6/60, 6/36, 6/24, 6/18, 6/12, 6/9, 6/6). It is the room's cool light.
- **Iris is the examiner.** She perches at the desk with the clipboard. A step ticking gets
  her hop, the tick sound and a stamp on the clipboard; a hands-on step gets "Your hands!".
  She uses `iris.png` and her existing poses only.
- **The caption plate** under the patient always shows the words: theirs as they are spoken,
  yours as the browser hears them. Captions cannot be turned off.
- **The clipboard** is the checklist, with the station's rules intact: done steps and the
  current one are readable, everything ahead is masked. Beside it on a laptop; behind a
  CHART key on a phone.
- **Colour.** Deep brand blue for the room, the lumen and warning families for the lamp and
  skin and wood, paper for the chart box. No new token: every colour is a mix of foundation
  tokens in `oklab`. Gold is the primary key and Lumens only.

**How a consult goes.**
1. **Before.** A card with the patient's name, age and complaint, the procedure, the pace
   guide, what leaving costs, and where the audio goes. START opens the microphone (the
   browser asks once) and starts the clock. It shows on every open; a consult a reload
   interrupted says so and START picks it up.
2. **Talking.** Your turn: the mic is open, your words appear as you say them, and a pause
   ends the turn. The patient thinks (the delay is shown as thinking, never as a frozen
   screen), then answers aloud a sentence at a time while the caption follows. Then the mic
   opens again by itself. The mic key mutes and unmutes; a keyboard key opens a field to type
   the same turn instead.
3. **Hands.** Two thirds of a checklist is hands-on (199 of 294 chips across the 21
   procedures). When the current step is one, its key appears beside Iris: a quick one ticks
   on the press and shows its result on a card; an assessed one opens the mic to Iris, and
   you say how you do it (or type it). It is graded by `/action` exactly as typed technique
   is, and the grade shows on the clipboard. A reading stays on the caption plate with
   Iris's word on the technique above it, because the next step usually needs the reading.
4. **Ending.** END CONSULT stops the voices and opens the handover: Findings and Next steps,
   each with a dictate key and a keyboard. SUBMIT grades it; BACK returns to the patient.
5. **Debrief.** The score counts up to the server's `/100`, with its verdict, the pass line,
   the safety line, the three buckets and the coach's lists; Lumens the server awarded fly
   to the HUD; the one-time report download is kept. **Amended 2026-12-29 (my call):** only a
   pass has the gold ribbon, "Consult complete", and More patients as its gold key. A fail is
   titled "Not passed yet", and marks over the line with a critical step missed "Critical step
   missed", both on the blue ribbon. The gold key is then Same patient again, a new attempt
   from the start, and the deck that teaches the station is one press away.

**Speech, decided on evidence.**
- **No paid service.** Listening is the browser's `SpeechRecognition`; the voice is
  `speechSynthesis`. Both sit behind one interface (`lib/speech`: `listen`, `speak`), so a
  cloud voice or recogniser replaces either without touching the screen. The harnesses
  inject a fake through the same seam.
- **Half-duplex.** Nothing I could find applies echo cancellation to browser recognition,
  and the browser's own voice does not pass through the page's audio, so an open mic hears
  the patient. The recogniser is therefore stopped before the patient speaks and started
  after, anything it returns outside a listening window is dropped, and a line that matches
  what the patient just said is dropped too, but only for two and a half seconds after they
  stop. An echo can only be the tail of their sentence; later than that the same words are
  the student saying them back to check them, which is good history-taking and is heard.
- **Cutting in is a press, not a sound.** Pressing the mic key (or Space) while the patient
  speaks stops them at once and opens the mic. Detecting a voice to interrupt needs the
  open mic that half-duplex rules out; with headphones it would work, so it is left for a
  cloud recogniser. The transcript keeps only the sentences the patient had started, so the
  grader reads what was said, not what was planned.
- **One reply per turn.** A listening window accepts one final result, then closes. Recognition
  runs with `continuous` off and is restarted each turn, because Android Chrome repeats
  results in continuous mode. After three windows in a row with nothing said the mic pauses
  itself and says so (Android Chrome chimes every time recognition starts), and the key
  reads TAP TO TALK.
- **Singapore.** Recognition asks for `en-SG` and falls back to `en-GB`, then `en-US`, if the
  browser refuses the tag. The voice is the first match of `en-SG`, `en-GB`, any English, by
  the patient's gender where the voice says it, slowed a little for a patient of 75 or more.
  Whether `en-SG` improves recognition of Singaporean speech is **not verified**; it needs
  ears and a classroom.
- **Timing does not depend on events the browser may not send.** Word-boundary events are
  missing on Chrome's network voices, and `end` can go missing after a cancel on Safari. The
  mouth moves on a clock, each sentence is its own utterance (long ones stop after about 14
  seconds in Chrome), and a watchdog sized to the sentence releases the floor if `end` never
  comes.
- **When it cannot listen.** Microphone refused, no recogniser (Firefox), or the recogniser's
  service unreachable (reported on Edge): the consult carries on typed, the patient still
  answers aloud, and a line says why and how to turn the mic back on. With no voice on the
  device, the patient answers in captions and the mouth still moves.
- **Where the audio goes, in the interface, in plain words.** "Your browser turns your voice
  into text. Most browsers send the audio to the company that makes them to do that. EyeBot
  never receives or stores your audio: it gets only the words, the same as if you typed
  them. The patient's voice is made by your browser too."
- **The microphone permission** is opened for this one page. The site's `Permissions-Policy`
  keeps `microphone=()` everywhere else; the talk route answers with `microphone=(self)`
  and is entered by a full page load, because the policy is fixed when a document loads.

**The avatar is a layer.** `avatarOf` (pure, in `components/patients/consult.ts`) turns the
consult's state into
`{ pose: idle | listening | thinking | speaking, emotion, mouth: rest | talk, nod }`, and one
component draws it. A prerendered clip or sprite sheet drops in as a second renderer of the
same state: each pose and emotion is a labelled time range to loop, and `talk` is a range to
play over the current pose. The first version is drawn in code; no image or clip was
generated. Its eyes are a plain front view (lids, iris, pupil, catchlight) that move
together; **it never draws the case's condition**, which would be both a spoiler and a
medical claim a cartoon cannot keep.

**Kept, exactly.**
- Every patient endpoint and its contract: `/station`, `/chat` (SSE), `/observe`, `/action`,
  `/submit`, `/forfeit`. No backend route changes; a spoken turn is posted as the same
  `{role, content}` a typed one is, so the examiner and the 40/30/30 grader cannot tell them
  apart. The pool and tier gates, the 60 pass line, "a passed case pays 0" and the reward
  curve are the server's and untouched.
- The in-order gate, the masked checklist, the dual-source steps, the skip valve after
  three tries, the soft clock, and the topic staying hidden until the debrief
  (`stationGate`, `stationMask`, `dualStep`, `stationTurn`, `stationTimer`, reused as they
  are).
- Leaving forfeits once: the confirm, one `/forfeit` beacon, the reload ledger. A reload
  resumes the transcript, the ticks and the clock (`stationResume`). The typed station and
  the voice consult share one snapshot and one ledger per case, so one attempt is one
  attempt whichever way it is taken.
- The grader's 503 is "not graded, nothing recorded, submit again", never an invented score.
- The handover's allied-health framing (findings and next steps, no diagnosis), and the
  truthful report download (`sessionExport`).

**Changed, by name.**
- **No rotate gate.** The typed station forces a phone onto its side because three panes do
  not fit upright. A consult is one column, and a voice call is held upright.
- **The briefing is the card before the consult.** The typed station tours its three panes
  on every open; here there are no panes to tour, and the card says what a consult needs
  instead. Like the briefing it has no "seen" flag.
- **Technique is said to Iris**, where the typed station has a panel to type it in. Same
  twelve-character floor, same `/action` grade.
- **The patient list gets one switch**, Type or Talk, above the journey. It is the only
  change to the legacy list.
- **Leaving costs from START, not from the moment the page opens.** The typed station arms
  the forfeit as it loads. Here the card is where a student first reads where their voice
  goes, so saying no to it has to be free: a fresh consult is left from its card with no
  confirm and no charge, and nothing is saved until START. A consult that a reload
  interrupted is already under way, so its card still asks and still charges.
- **A tab of the place you are inside asks too.** The Patients tab is lit while a consult is
  open, and the tab bar used to ignore a press on the lit tab as "already here", which would
  have left a consult by the back door. A tab is now skipped only when it is the page you
  are on. This is the one change to the game shell (`GameNav`).
- **The leave confirm holds the microphone, not the patient.** Nothing listens behind the
  confirm, but a sentence the patient is in the middle of is finished. Confirming stops it.

**Layout.** In a consult nothing scrolls as a whole; only the clipboard and the transcript
scroll. The card before, the handover and the debrief are one sheet each, which scrolls on a
short screen under its keys: START, SUBMIT and MORE PATIENTS stay in reach.
- **Laptop**: tab rail | the room. The patient in the middle, the chart box on the wall
  behind, Iris and the hands key at the left of the desk, the clipboard at the right, the
  caption plate and the keys along the bottom.
- **Phone upright**: HUD; the patient; the caption plate; the keys (type, mic, end); the tab
  bar. Iris stands small on the desk's edge in the stage's corner; the clipboard is behind
  CHART. Up to 480px wide the bar keeps the patient's name whole and leaves the procedure to
  the card before and the chart, and the card's way back is its arrow alone (the word stays
  for a screen reader), so START sits beside it on one row.
- **Phone on its side**: slim rail; the patient at the left, the caption plate and keys at
  the right. Chosen by pointer, orientation and height, never width. The stage is one
  patient wide there, so the chart box is left out rather than shown round their head.
- **Tablet**: the phone layout, larger.

**Motion and sound.** Every loop compositor-only, in long iterations, stopped under reduced
motion and in a hidden tab: breath, blinks, the mouth, the listening bars, the lamp, Iris.
Under reduced motion every state still changes in words and in the still pose. Game sounds
stay on (tap, tick, coins) and are silent while the patient is speaking.

**States covered.** Before (fresh, resumed); mic asking; listening (silent, hearing, heard);
muted; thinking; speaking; cut in; typed turn; hands step (quick, assessed, dual half-done,
skip offered); mic refused; no recogniser; recogniser error; no voice; patient service down
or rate-limited (said as a notice, never in the patient's voice); handover; grading; grader
unavailable; debrief (pass, fail, safety flag); leave confirm; reduced motion; keyboard only.

**Acceptance criteria.**
1. One primary key in every state, and the floor is always named: `data-floor` is one of
   `you`, `thinking`, `patient`, `hands`, `examiner`, with the same thing in words, and a
   caption on screen whenever anyone speaks.
2. One reply per turn: two final results in one task, or a final result and a typed send
   together, post one `/chat`; nothing heard while the patient thinks or speaks is posted.
3. The patient is never transcribed: the fake recogniser is never running while the fake
   voice is, a result that repeats the patient's last line straight after it is dropped, and
   the same words after a pause are a turn. Cutting in stops the voice, opens the mic, and
   leaves only the started sentences in the transcript.
4. It always has a way to answer: with the mic refused, with no recogniser, and after a
   recogniser error, a typed turn gets a spoken reply.
5. Graded once, by the same path: the `/submit` body carries the spoken transcript in the
   typed station's shape; two presses in one task post once; a 503 keeps the form and a retry
   posts again; after the debrief nothing can post.
6. Leaving mid-consult: the confirm, exactly one `/forfeit`, and neither the recogniser nor
   the voice is running afterwards. A reload resumes transcript, ticks and clock, and a
   reload followed by leaving is still one charge (the page cannot tell a reload from a
   close, so the reload is that one charge, as it is on the typed station). Leaving from the
   card before START is free.
7. Phone upright at 390×844 and 360×800: the patient, the caption, the mic and END are on
   screen without scrolling. On its side at 844×390, 740×360 and 667×375, and on a tablet and
   a laptop, the same four are on screen. No sideways overflow down to 320 px; every target
   44 px or more on a coarse pointer.
8. Its own place: the route requests none of Home's room art, and the craft gate is green on
   the card and in a consult at phone, phone landscape, tablet and laptop with every loop
   running. No harness reaches a model or a microphone; typecheck, build, pytest and CI are
   green on `competition`.

**As built (2026-12-15).** `frontend/src/lib/speech.ts` is the seam (the browser's two
engines, or whatever is planted at `window.__eyebotSpeech`). `components/patients/` holds
the pure rules (`consult.ts`), the engine (`useConsult.ts`, the typed station's orchestration
with a voice on it), the drawn patient and room, and the four views (`Before`,
`ConsultRoom`, `Handover`, `Debrief`); `styles/patients.css` is the room. The gate is
`tests/voice_consult_logic.mjs` (the rules) and `tests/voice_consult_assert.mjs` (a scripted
speech layer and a mocked patient API, holding these eight criteria), with the
card and the in-consult state in the craft gate. **Not verified by any of it:** a real
microphone, a real phone, real model replies, and whether `en-SG` hears Singaporean speech
better than `en-GB`.

**Carried lessons.** The Tutor's and Home's, plus: a pending flag is not a latch, a ref is;
a loop's every iteration wakes the main thread, so loops here run long iterations; transient
states are recorded by an observer in the page, not polled; random content is pinned before
layout is measured.

**Out of scope.** The typed station and the patient list beyond the one switch (their own
phase); any backend change; a cloud recogniser or voice, and voice-triggered cut-in (they
need a paid key, which needs my yes with the cost listed); on-device recognition packs;
languages other than English; the combo counter (the station's phase); generated patient
art. **Proposed, not made:** one prerendered clip or sprite sheet per patient archetype for
the avatar layer, listed with its prompts and cost for my approval before any call.

### AMENDMENT 2026-12-15: type mode, and the typed station retires into the room — LOCKED 2026-12-15
Approved by me on 2026-12-15 from the mocks. Mocks: `.tmp/patients/mock/room.html` (views `type`,
`grade`, `card`), sheet `.tmp/patients/patients-old-vs-new.png`.

**Why.** Two screens take the same station: the typed station (`/cases/[caseId]`) and this
room. They already share the rules (`stationGate`, `stationMask`, `dualStep`, `stationTurn`,
`stationTimer`), one snapshot, one forfeit ledger and one `/submit`. On `competition` the
typed station retires and typing becomes a mode of the room. `main` keeps the typed station.

**Entering.** `/cases/<id>/talk?mode=type`. The waiting room's Type goes there and Talk to
`/cases/<id>/talk`, both by a full page load. `/cases/<id>` redirects to the type mode (a
config redirect in `next.config.ts`, not permanent, so old links and bookmarks land in the
room). `?mode` is the truth; switching in the room rewrites it with `replaceState` and stores
`eyebot_consult_mode`, so the waiting room remembers. Type mode is on the talk route, so its
microphone policy already lets TALK switch to voice in place, without a reload, keeping the
transcript, the ticks and the clock.

**What type mode is.**
- **No microphone and no voice.** START asks for no permission. The patient's words appear as
  they stream in and the mouth moves while they do; the lamp and `data-floor` rules are the
  room's.
- **The primary key** is SEND (gold) when the field holds words; the current hands step's key
  when the step is hands only (HANDS FIRST, as now); SUBMIT in the handover.
- **The caption plate becomes the transcript.** Every line, newest at the foot, each named:
  You, the patient, "You, to Iris", Iris, Reading. A script on the room's plate, not chat
  bubbles. A `role="log"` list that scrolls on its own, every older line reachable, a long
  entry shown from its top. On a phone the names sit above their lines.
- **The compose row**: TALK (hidden when the browser has no recogniser) | the field | SEND |
  END CONSULT. The field says who it goes to ("To Mr Lim", or "To Iris" during an assessed
  hands step). It grows to four lines; Enter sends, Shift+Enter is a new line, 600 characters
  as now. Upright, TALK and END drop under the field.
- **Iris's grade is a card in the transcript**: the verdict, what you covered, what you
  missed, and her model answer behind a disclosure, with thinking dots while she marks. Talk
  mode's grade card gains the same lines (it shows only the verdict and a tip today).
- **The notes stay in view.** Time up, the two-part hint, a fault and the skip note show above
  the field. The room hides them while the keyboard is open today.
- **The words fit the mode**: "Iris is reading" for "Iris is listening"; a 429 says "typing
  faster", not "speaking faster"; the technique prompt says "type how you do it".
- **The skip valve keeps the typed station's words**: "Unable to complete this checklist
  item", with its note that the step is looked for in your work first, then recorded as not
  completed.
- A **Typed** badge in the bar on a laptop says which mode you are in.
- **The card before**: ribbon "Typed consult"; the facts say no microphone and nothing said
  out loud; no "Where your voice goes" box; a "Talk instead" switch; START CONSULT.
- **The handover and the debrief** are the room's; in type mode the handover fields keep their
  keyboards and drop the dictate keys. The report export carries covered, missed and the model
  answer again (the room's export drops them).

**What the typed station did, and where it lives now.**
- **The EyeBot hands-on panel** becomes the hands keys beside Iris, graded by `/action` with
  the same twelve-character floor. **A change by name:** the panel listed every hands-on
  procedure at once, so a student chose which comes next; the room shows only the current
  step's key, as the voice lock already has it. If I want that choice back, it is a palette of
  every hands key in both modes, as its own follow-up.
- **Upcoming steps stay hidden**: the clipboard's mask, unchanged.
- **The forfeit**: the room's confirm, one `/forfeit`, the same ledger. It arms at START in
  both modes; the typed station armed it as the page loaded.
- **Resume**: the shared `eyebot_station_v1_<id>` snapshot, shape unchanged, so a typed attempt
  in flight when this ships resumes in the room as the same attempt.
- **The 40/30/30 debrief**: the room's, the same server score.
- **The rotate gate and the briefing tour** go, as the voice lock decided: one column, and the
  card before.
- **Home's "session complete" flag**: the debrief sets `eyebot_session_complete`, which
  `HomeLobby` reads and nothing sets today.

**Retired on `competition`**, each only once nothing else imports it:
`aurora/screens/CaseSession.tsx`; `aurora/components/` `PatientChat`, `StationBriefing`,
`StationChecklist`, `EyeBotPanel`, `ActionPalette` (its `EXAM_PREFIX` and `GRADE_PREFIX`,
which `TalkScreen` imports, move to `components/patients/consult.ts`), `SkipStepButton`,
`RotateGate`; `aurora/lib/stationHelp.ts` and its logic test;
`app/(shell)/cases/[caseId]/page.tsx`; the station's CSS. Harnesses `station_assert`,
`station_landscape_assert`, `station_forfeit_assert` and `rotate_gate_assert` give way to
type-mode checks in `voice_consult_assert`. The shared station libraries and their logic tests
stay.

**Acceptance criteria (type mode).**
1. Type mode never starts the recogniser or the voice (the scripted fakes record neither) and
   asks for no permission.
2. One reply per turn: two Enters in one task post one `/chat`; Shift+Enter posts nothing.
3. Every line is in the transcript in order, named; a reload resumes it.
4. An assessed hands step typed to Iris posts `/action` behind the twelve-character floor, and
   her card shows verdict, covered, missed and the model answer.
5. TALK switches to voice in place: no reload, the transcript, ticks and clock kept, `?mode`
   updated. One attempt is one charge whichever mode it ends in.
6. `/cases/C001` redirects to `/cases/C001/talk?mode=type`; no route on `competition` renders
   the typed station.
7. The newest line, the field, SEND and END are on screen at 390×844, 360×800, 844×390,
   740×360, 667×375, a tablet and a laptop; no sideways overflow down to 320 px.
8. The craft gate is green on the card and in a typed consult at the four viewports, at 24 fps
   under 4× CPU throttle; `voice_consult_assert` (talk and type) and `voice_consult_logic`
   stay green.

**As built (2026-12-15).** One engine: `useConsult` keeps a `mode` beside its phase, and type
mode is the talk path with `syncMic`, `cutIn`, `pressMic`, `dictate` and the voice gated off
by it, so the snapshot, the forfeit ledger, `/observe`, `/action` and `/submit` are the same
calls in both modes. What the build settled:
- **The script is drawn from the messages** (`scriptRows` in `consult.ts`), never from the
  room's cards, so nothing is said twice. Only a card marked as a note (the welcome, "type a
  little more", a fault, a switch) shows above the field; the floor line names the turn.
- **Where TALK works**: before START (the card's "Talk instead") and on my turn. It is off
  while the patient answers or Iris marks, so a switch never lands mid-reply. No `?mode` in the
  address is a talked consult; the waiting room writes `?mode=type`.
- **Talk mode's grade card** is the clipboard's "Said so far" page: a graded technique there
  is the same `GradeCard` the script shows (verdict, covered, missed, the model answer).
- **The typed station's plate image** (`case-session-photo-00.png`) went with it; nothing else
  drew it.
- `voice_consult_assert` section 10 is type mode (criteria 1 to 7, with the hands key on show
  at every size); the craft gate audits `?mode=type` twice, on its card and in a typed consult
  with Iris's grade card in the script and the next hands key up.
- **Refined after the first full gate run (2026-12-16).** The skip valve's warning ("looked
  for in your work first, then recorded as not completed") is the stuck strip's own line, not a
  second note over the field; beside a step's key the skip key's words stand alone, as they do
  out loud. On a phone on its side that line is hidden and the key says it. SEND waits for
  words. The typed field is 44px tall on a coarse pointer, with its own focus ring. The grade
  card's lip is a heavier foot to its outline, not a shadow. On a phone on its side the script
  keeps its room: the plate's head is one line, the field's "To" line is for a screen reader,
  and the hands strip is one row. At 667×375 and 740×360 with the skip strip up, that leaves
  about 34px of script, enough for the newest line to start in view; it scrolls.
- *The room's rows fit the room (`solo`, 2026-12-21, criterion 7):* "on screen" is measured
  against the room's own box, not the viewport, since the tab bar lies over whatever hangs
  below it. Upright at 360×800 the typed room's rows came to 14px more than the room with a
  note above the field, and to 74px more at a hands step (30px at 390×844), which put END
  under the tab bar. The patient's floor is 120px (it was 150px) and a hands step's script
  takes what is left (it had a 220px floor); wherever the rows already fit, nothing moves. At
  360×800 that leaves a hands step 146px of script. The skip valve of the step before is
  never drawn beside the new step's key, not even for a frame.
- **Refined for short upright phones (2026-12-29), criterion 7.** "On screen" now means above the
  tab bar, not above the edge of the glass: with a step's key up, END sat under the tabs even at
  390×844, and at 390×664 the script was 8px tall. An upright phone takes what the sideways phone
  already had: the plate's head is one line, and a key sits beside its words when they fit. At
  820px tall and under, the compose row is one row (TALK and SEND as icons, the field, END), the
  strip's small print goes, and the stuck strip is one row. At 600px and under the patient's
  picture steps out, and at 700px and under it does so while a key and the skip link are both up.
  Beside one strip the script keeps 100px at 740px tall and over, 80px at 664, 60px at 553; with a
  key and the skip link both up at 553 it is about 36px, and it scrolls. The hint in the field
  is "Type what you say" (to Iris, "Tell Iris how"), so it fits. Checked at 390×664, 360×740 and
  375×553 as well as the sizes above, typed and out loud.

## Patients, the waiting room (`/cases`), "The clinic waiting room" — LOCKED 2026-12-15
Approved by me on 2026-12-15 from the mocks, with the eye drawn in code. Replaces the patient list on `competition`; when
built it supersedes the list half of **Virtual Patients / OSCE Station (2026-06-25)** there
(the eye diagram, the topic filter, the tier journey and the completed-case rules keep their
behaviour in a new form). `main` keeps the old list. Mocks: `.tmp/patients/mock/waiting.html`
(views `wait`, `lens`, `call`, and `plate`, `platelens` for the alternative eye), sheet
`.tmp/patients/patients-old-vs-new.png`.

**Job.** Pick the next patient, and see at a glance how far through the clinic I am: which
tiers are open, who is waiting, who I have seen.

**The one primary action: CALL IN.** One gold key at the counter. It calls the picked
patient; the first callable patient is picked on arrival. Type or Talk is a two-way switch
beside it, not a second key.

**Direction: the clinic waiting room.** Home is Iris's sunlit lobby seen from a corner with
her at the centre; the Tutor is one green chalkboard; Flashcards is a red-curtained stage of
posters; the consult room is one patient in a dark blue lane. The waiting room is a
seafoam-and-tangerine daylight hall, seen face on, where rows of patients hold paper tickets
under a red LED queue board and you call one in. It is light on purpose: you walk from the
hall into the dark exam lane.
- **The eye diagram stays, as the anatomy chart on the wall.** Every eye clinic has one: a
  framed side view of the eye, "The eye, from the side", pinned to the wall beside the board.
  Its six labels are the region lens (Iris & pupil, Cornea, Lens, Peripheral retina, Macula,
  Optic disc), each a key with its count, joined to its part by a leader line. Pressing a
  label lights that part in brand blue (the others step back), thins the rows, names the
  region on the board, and puts the old atlas's one teaching line for it under the title;
  pressing it again is the whole clinic. The labels are the buttons (`aria-pressed`); the
  drawing and the lines are `aria-hidden`, and the lines are measured from the labels so they
  meet their parts at every size.
- **Clinic signs hang from the rod above**: "Whole clinic", then the clinics (the topic sets
  of my pool). One lens at a time across the chart and the signs, each with its count. A set
  with no patients is not shown; a finished set carries a tick. The rules are `caseFilter`'s:
  `toggleRegion` and `toggleTopic`, mutually exclusive.
- **The ticket kiosk is search**, inside the lens, every word matched, as now.
- **The LED queue board** shows NEXT UP and the picked number, "> Consult room", the waiting
  and seen tallies for the lens, and the lens's name. It is the `role="status"` that announces
  a pick. During a call it reads NOW CALLING.
- **Rows of seats are the tiers**, in `journeySections` order: Foundational (1000s), Developing
  (2000s), Advanced (3000s), "More patients" (4000s) for a tier the client does not know, then
  Seen. Each row opens with a post sign: the series, the tier from `tiers.ts`, its line, its
  count. A row scrolls sideways; the hall scrolls down.
- **Each patient is drawn with the consult room's own `Patient`** from the `patient.face`
  `/api/cases` already returns (`lookOf`), shoulders up, so the patient I call is the one in
  the chair. Each holds a paper ticket: number, minutes, name and age, the complaint in their
  words, the procedure.
  - **Picked**: the ticket outlined in brand blue under an arrow; the patient turns to look.
  - **Locked**: the patient dozes ("zz"), the ticket greys with a lock, "Not yet" and the
    server's `unlock_hint` in its words. It can be focused to read the hint, never picked.
  - **Seen**: a relieved face and a "Seen" stamp; it can be replayed, and the row says "Replay
    any for practice · no Lumens".
- **Queue numbers** are the tier's digit and the patient's place in that tier over the whole
  unfiltered list, in the server's order. A number never changes when a sign is lit or a word
  typed. A pure function with its own logic test; a label only, the case id stays the key.
- **The counter** along the bottom: Iris at the desk; the picked ticket (number, name, age,
  complaint, procedure, tier, minutes); the Type/Talk switch with one line under it ("You
  type. The patient writes back." or "You talk. The patient answers out loud."), remembered in
  `eyebot_consult_mode` as now; CALL IN.
- **Colour.** Every colour is a mix of foundation tokens in `oklab`; no new token. Tiers:
  success (Foundational), brand (Developing), danger (Advanced), ink (Seen). The board is
  danger-500 and success-500 on ink-950. Gold is CALL IN and Lumens only.
- **No generated art.** The room, the eye chart and the patients are drawn in code; Iris
  uses `iris.png` and her existing poses.

**Kept, exactly.** `/api/cases` and `/api/cases/topics`, unchanged: no backend change.
`caseFilter` (the lens, search, the topic fallback when `/topics` fails, done ticks),
`journeySections` order, the tier keys (never renamed), locks from the server's `tier_gate`,
"seen" from `_row_passed`, a passed case paying 0, the mode memory, and Talk by a full load.

**Changed, by name.**
- The atlas (a dark panel beside the list, with a raster plate and pins) becomes the
  anatomy chart on the waiting-room wall: the same six regions, the same keyword match
  (`caseInRegion` moves from `AtlasMap.tsx` into `caseFilter.ts`) and its `READOUT` teaching
  lines, now drawn in code in the toy material, with labelled keys instead of pins.
- Topic chips become clinic signs on the same rod; case cards become tickets; the tier
  journey becomes rows of seats.
- Type opens the consult room in type mode (above), by a full load, instead of the typed
  station by `router.push`; the `eyebot_case_handoff` stash goes with the station.
- The `?` explainer's words move onto the screen: the counter's line, the board, the Seen row.
- Retired with it: `aurora/screens/Cases.tsx`, `aurora/components/CaseCard.tsx`,
  `AtlasMap.tsx`, the atlas plate image and the list's CSS, once nothing imports them.

**Layout.**
- **Laptop**: rail | the hall. Clinic signs along the top; the wall under them: the eye
  chart | the board over the kiosk | the consult-room door; the rows, each with its post at
  the left and a ">" key; the counter fixed along the bottom.
- **Phone upright**: HUD; clinic signs (sideways); board; the eye chart (labels in two
  columns either side of the eye, counts as tabs); search; rows with one-line posts and
  160 px seats; the counter fixed above the tab bar (number, name, CALL IN; the switch under
  it). The page scrolls, the counter stays. Up to 360 px Iris steps off the counter.
- **Phone on its side**: slim rail; board, search and counter at the left; signs, then the
  eye chart, then the rows at the right; the switch shows its two glyphs (the words stay for
  a screen reader).
- **Tablet**: the phone layout, larger. Tiers by pointer, orientation and height, the shell's
  own queries.

**Motion and sound.** Picking lifts the ticket and turns the patient. Lighting a sign swings
it once on its chains; pressing a chart label fades the other parts back and draws its leader
line in blue. CALL IN: a chime, the board flips to NOW CALLING and blinks twice
(under three flashes a second), Iris calls the number in a bubble, the patient stands and
walks to the door, then the page loads. Under reduced motion the board says it in words and
the page loads at once. The dozing loop is compositor-only, long-iteration, stopped under
reduced motion and in a hidden tab. Game sounds on, as the arcade amendment says.

**States covered.** Loading; the list failing (the shell's error and reload); an empty pool;
a lens with no one waiting (says so, with Whole clinic one press away); a search with no
match; everyone seen; all but the first tier locked; back from a consult; reduced motion;
keyboard only (signs, the chart's labels, search, seats, the counter, in that order).

**Acceptance criteria.**
1. One primary key, CALL IN, always for the picked patient; a locked patient can never be
   picked or called.
2. For a fixture pool, the tickets shown equal `searchCases(filterCases(cases, lens), q)`
   for the whole clinic, every region, every clinic and a search, and each sign's and each
   chart label's count matches. Pressing a chart label is `toggleRegion` for its region, and
   the chart shows that region's `READOUT` line.
3. Queue numbers are unique in the pool and unchanged by any lens or search.
4. Type opens `/cases/<id>/talk?mode=type` and Talk `/cases/<id>/talk`, both by a full page
   load, and the choice survives a reload.
5. At 1440×900, 1366×768, 390×844, 360×800, 844×390, 740×360, 667×375 and a tablet, the
   counter with CALL IN is on screen without scrolling; no sideways overflow down to 320 px;
   every target 44 px or more on a coarse pointer.
6. Its own place: it requests none of Home's room art. The chart is the old atlas plate with
   each pin where the old atlas put it, and every leader line ends on its pin, at each
   viewport in 5. *(Amended 2026-12-16, see Decided: it read "and not the old atlas plate".)*
7. The craft gate is green at four viewports with every loop running, at 24 fps under 4× CPU
   throttle; a `waiting_room_assert` harness holds criteria 1 to 5 against a mocked `/api`.

**Decided.**
- **The eye in the chart is the old atlas plate (my call, 2026-12-16), replacing the eye drawn
  in code that I first approved.** The Virtual Patients eye stays the one students know: the
  same picture (`eye-atlas-plate-00.png`, the sagittal section fused with a fundus view) and its
  six pins at the old calibrated spots. The names sit beside the plate as the chart's labels,
  each with a leader line to its pin, rather than as chips on the picture: on a phone the
  Cornea, Iris and Lens chips crowded one fifth of the plate's width and overlapped. Pressing a
  label lights its pin in brand blue and the others step back; the picture itself never
  changes. The code-drawn eye is gone.
- The combo counter, which the roadmap gave to the station, is left out for now. If it comes
  back, it is a display-only "N in a row" on the clipboard with no Lumens, as its own
  refinement.

**As built (2026-12-16).** `components/waiting/` and `styles/waiting.css`; the rules are pure
(`queue.ts`: numbers, rows, picks, tallies, signs, where a call goes; `caseFilter.ts` now owns
the six regions, their `READOUT` lines and the keyword match that lived in `AtlasMap`).
What the build settled:
- **The patients in the hall hold still.** The consult room's breathe, bob and blink run on
  every drawn patient; a pool of a hundred would be three hundred loops, so the room switches
  them off and the dozing "zz" of a locked patient is its only loop.
- **The tier's colour on a row's sign** is an inset band at the top of the plate, not a
  pseudo-element stripe (Impeccable reads a stripe as a side tab).
- **CALL IN** is the toy key's markup on a plain button, so a call plays the chime and not the
  tap. The patient called last stays picked when you come back from a consult
  (`eyebot_wr_called`).
- **The first-login tour** no longer visits this room (2026-12-29): its last stop calls in one
  patient, straight to their briefing.
- `waiting_room_assert` holds criteria 1 to 6, with `caseFilter` and `queue.ts` imported as the
  oracle; the old list's checks in `aurora_assert` and `voice_consult_assert` moved there, and
  the rail checks that used `/cases` moved to `/leaderboard`.
- **Lit and edged without tells.** The counter is one flat teal lit by inset shadows (the
  worktop, its ink lip, light from above, shade at the foot), and the hall's ink edge is its
  first background layer: no one-sided border, no cyan gradient, and nothing that makes the
  hall a card round every sign in it. The room does not clip its scrolling hall.
- **A chart label's name is its words** ("Lens 1 patient", the noun for a screen reader only),
  so what a screen reader says is what the label shows. On a short phone on its side the eye
  gives way before a label drops under 44px.

## Daily check-in (`/checkin`), "Tap in at the Iris Line" Phase 5 — LOCKED 2026-12-15
Approved from the mock on 2026-12-15. Supersedes the **Forge** check-in (shipped to
`main` 2026-07-13). The Forge never had a section in this file: its rules lived in my notes
and in `aurora_assert`, and the ones that still hold are carried below. Built on the Phase 0
foundation as amended by **Full arcade (2026-12-14)**. The world map I approved on
2026-12-15 set the place: an MRT-style fare gate, where answering opens the gate and the
streak is a train line. It replaces the roadmap's earlier note for this lane ("a dark
showpiece, keep the flame"); the flame's spirit stays only as the streak's orange.

**Job.** Once a day, one easy question from the student's own flashcard bank, answered in
ten seconds, moves the streak on. The streak is something you travel, so a missed day, a
streak freeze and the next tier each have a shape you can see.

**The one primary action: pick a gate.** Each answer is a lane through the gates, and
pressing one taps in. Before an answer there is no gold key: the four lanes are the action.
After it there is exactly one, **ALL ABOARD** (gold), which goes Home.

**Direction: the Iris Line station.** The only outdoor place in Iris's world: Home, the
Tutor, Flashcards, the consult room and the waiting room are all rooms.
- **The world.** A clear morning over an elevated station: sky from the brand family with a
  touch of `success` for a tropical cyan and a pale `lumen` horizon, cumulus clouds, a pale
  sun, a skyline of slab housing blocks with window grids and a few laundry poles, rain
  trees, an elevated viaduct on piers with a white train in the app's own livery (white, one
  brand-600 stripe) passing now and then, and a terrazzo plaza underfoot. Singapore in spirit,
  copied from nothing: no operator or LTA logo, no real line colour, no real signage or
  station name.
- **The line (the streak).** An enamel strip map hung from the canopy on two rods: an `IR`
  badge, "The Iris Line", "Tap in every weekday. Weekends are rest stops.", and the next
  tier as "N stops to (interchange) Eagle Eye". Every day is a station with a plate: its day
  and its stop code `IR n`, where n is the streak on that day. The forms, each drawn from the
  streak engine's own rules (`tools/gamification/streak.py`):
  - *done*: a white roundel on the blue line; *rest* (Sat, Sun): a small roundel, "Rest",
    and tapping in there still adds a stop, as the engine counts it;
  - *today*: an orange ring that pings, a bobbing TODAY flag, the train waiting one stop
    back; *tapped in*: the stop fills orange with a ring of rays and the train parks on it;
  - *bridged* (a missed weekday a freeze carried over): the stop is closed (grey, a bar
    across it), the track there is a dashed orange bus route, and a bridging bus arcs over it;
  - *bus waiting*: yesterday was missed but a freeze is in hand, so the bus waits at the
    closed stop until today's tap-in carries the line over;
  - *the line broke* (missed with no freeze): the old stops go grey, a red-and-white buffer
    ends them, and today starts a new line at `IR 1` under a NEW LINE flag;
  - *ahead*: pale track and hollow stops; every 5th stop carries a "+1 bus", because that is
    where the engine banks a freeze (one at most); a bus in hand shows as "1 bridging bus
    ready" beside the title;
  - *interchanges are the tiers*: First Light 3, Clear View 5, 20/20 Vision 10, Eagle Eye 20,
    Hawkeye 30, Visionary 50, as a capsule roundel with a name plate; passed, ahead, or
    reached today, when it lights orange and names itself. A tier further than the window is
    reached through a "… N stops" gap, and the stops before the window fold into one
    "Earlier: IR 1 to N" stub. The Forge's heat meter promised a "7-day blaze": the backend
    has no 7-day milestone, so the line shows the real tiers only.
- **The gate.** "TAP IN FOR TODAY" (the page's one `<h1>`) is the blue header tab of a dark
  passenger-information board hung from the viaduct: LED-amber "TODAY'S QUESTION", the topic
  chip, the question in white Atkinson. Under it, four lane screens (white enamel, a letter
  roundel, the answer, a tap glyph), each on a stalk over its own lane in a row of steel
  cabinets with a reader and a lamp, and blue flap paddles meeting in each lane.
- **Answered.** The right lane opens: its paddles fold into the cabinets, its lamps and
  floor light turn green, a green arrow bobs in it, and its screen turns green with a tick.
  A wrong pick stays shut: its paddles and lamps go red and its text is struck through, and
  then the right lane opens the same way. The board flips to GATE OPEN or NOT THIS GATE, names
  the answer, gives the explanation, and is stamped TAPPED IN or STILL COUNTS with the stop
  code. The other two lanes go quiet (paper face, ink-700 text, still 4.5:1 or better).
- **Iris** stands on the plaza beside the gates and reacts with her existing art only:
  `iris.png` "Morning, {name}! Which gate today?" (Morning, Afternoon or Evening by the
  Singapore clock), `cheer` "Beep beep! You're through!",
  `wave` "So close! Gate C was the way."
- **Material and colour.** The foundation's toy material on everything pressable or hung:
  ink outline, solid lip, gloss; Fredoka for signs, flags and keys; Atkinson Hyperlegible
  Next for the question, answers and explanation at 16 px or more; Atkinson Mono for the LED
  line and stop codes. The sky is the brand family; steel is the ink ramp; **orange
  (`warning-500`) is the streak's colour**: today, the lit stop, the bus, the stamp. Green and
  red only for the gate's verdict; gold only on ALL ABOARD. No new token.

**Not in the game shell (my call).** The check-in stays outside `GameShell`. It is the gate
*into* the app (`CheckInGuard` sends every route here until today is done), so a tab rail
would be doors that bounce straight back, and a check-in pays no Lumens for a HUD to show. It
uses the shell's material and fonts and carries its own sound key, because the account menu
that holds the sound switch lives in the HUD.

**Layout.**
- **Laptop** (fine pointer): top bar (mono logo, sound key); the line across the width, six
  days back, today and up to six ahead, then the next tier; the sky band with the viaduct and
  its passing train; the board centred, hung from the viaduct; the four lanes side by side
  over the gate row; Iris and her bubble on the plaza at the left; under the gates, SKIP TODAY
  with its cost, or ALL ABOARD. The screen does not scroll.
- **Phone** (coarse, portrait): top bar; the line as a window that scrolls sideways with
  today centred; the board; the four answers stacked full width; the gate row (four small
  lanes) with Iris and her bubble at its left; SKIP TODAY or ALL ABOARD. After an answer, the
  two lanes that were neither picked nor right fold away. Fold budget at 390×844: the
  question, all four answers and SKIP TODAY at first paint; after an answer, the picked and
  right answers, the explanation and ALL ABOARD.
- **Phone on its side** (coarse, short): the line as one strip of day names; the board on the
  left with Iris under it; the four answers on the right with SKIP TODAY or ALL ABOARD under
  them; the sound key in the bottom-left corner. The tiers copy the two media conditions in
  `game.css` exactly, so 740×360 and 667×375 get this layout too.
- **Tablet**: the phone layout at a larger size.

**Motion (every loop compositor-only, ≥ 24 fps at 4× throttle, stopped under reduced motion,
paused in a hidden tab; long iterations, per the Tutor's lesson about `animationiteration`).**
- Always on: clouds drift; a train crosses the viaduct (one 22 s iteration); today's stop
  pings; the TODAY flag bobs; the train on the line rocks; Iris breathes.
- On tap: the lane's screen presses onto its lip, with the tap sound.
- **Answer:** the lanes change as described, a wrong pick's paddles shake once (never more
  than 3 flashes a second); the train on the line rolls from yesterday's stop into today's,
  which fills orange with its ray burst; the correct sound on a right answer and nothing
  harsh on a wrong one. A tier reached today lights its interchange, with the reward sound.
- **ALL ABOARD:** two train doors slide shut over the screen (about 400 ms), then Home.
- Under reduced motion every state still changes (lanes, board, line, Iris's pose); nothing
  moves and the doors are skipped.

**Kept: mechanics and contracts.**
- The backend is unchanged: `GET /api/checkin/status`, `GET /api/checkin/question`,
  `POST /api/checkin/answer`. The line reads `streak_detail` from `GET /api/progress`, which
  Home already uses (reading it here warms Home); no new field.
- **Once a day.** If status says `checkin_done_today`, the screen goes straight Home without
  drawing a lane. The device's `eyebot_checkin_date` is set only by an answer or a skip,
  never by loading the question.
- A non-2xx answer never marks the day done: a toast, and the lanes work again.
- Marking is the server's: `correct`, `correct_answer` and the explanation (`feedback`) as
  returned. Any answer counts as today's stop, as the backend records it.
- Role-scoped questions and the per-student shuffled option order come from the server
  unchanged; the lanes keep that order.
- Skip keeps its meaning: no request, the day marked done on this device, then Home.
- The legacy streak sync on load still runs, and after an answer `["progress"]` is
  invalidated, so the HUD and Home show the new streak.
- The first-login order (password → tour → Studio → check-in) and `CheckInGuard` /
  `onboardingStage` are untouched.
- An unknown is never a zero: if progress cannot be read, the line shows today alone (from
  the status streak) with no tier chip, never "0 stops".

**Changes.**
- **Retired:** the Forge flame, the `EmberField` canvas, the confetti burst, the fire
  palette, the Forge's tier words ("Kindling" … "supernova") and its heat meter, the dark
  first-paint floor, and the SNEC co-brand lockup on this screen (Home dropped it too).
- **Skip says what it costs**, from one pure function: "Weekend: skipping is free", "Your
  bridging bus covers today", or "No bridging bus left: skipping restarts your line".
- **Submit once, for real.** The answer is guarded by a ref latch, not React state: two taps
  in one frame send one request (the old `submitting` state had the same hole Home's chest
  had).
- **After an answer**, the verdict is announced (`aria-live`) and focus moves to ALL
  ABOARD, because the pressed lane stops being a button.
- **Today's stop code** shows the number it will get before the tap (the engine's rule:
  the streak plus one); after the tap it shows the refetched server count, and while that
  read is in flight the code is hidden rather than guessed.
- **Files:** a new `frontend/src/components/checkin/` and `frontend/src/styles/checkin.css`;
  `aurora/screens/CheckIn.tsx` and every `.aurora-checkin*` rule in `aurora.css` deleted; the
  deletion list ticked.

**Art.** No generated image and no model call: the sky, clouds, skyline, trees, viaduct,
trains, buses, gates and the line are drawn in code (CSS and inline SVG). Reused as is:
`brand/iris.png`, `brand/poses/cheer.webp`, `brand/poses/wave.webp`. The check-in loads none
of Home's room art.

**States covered.** Loading (the board reads "Today's question is on its way", the lanes are
still outlines, no shimmer); load failed (the board says so, with reload and skip); the
question; an answer in flight (lanes locked, the picked one busy); right; wrong; answer
failed; already done today; a first ever check-in (today is `IR 1`, First Light ahead); the
line broke; a bus waiting; a bus in hand; a tier reached today; today a weekend; a tier far
ahead; the longest answer (72 characters, up to six lines in a laptop lane), question (140) and
explanation (230); progress unavailable; reduced motion; sound off; keyboard order (sound →
lanes A to D → skip; after an answer, ALL ABOARD).

**Acceptance criteria.**
1. At most one gold key on `/checkin`; after an answer exactly one, ALL ABOARD, on screen at
   every viewport. Before an answer, four lane buttons, each at least 44×44 on a coarse
   pointer.
2. Shown once a day, with the repeat case: an answer marks the day; reloading `/checkin` when
   status says done goes Home without drawing a lane; after a skip the guard does not send the
   student back that day; a failed answer leaves the day unmarked and the lanes usable; two
   taps in one frame send one `POST /api/checkin/answer`. A regression test for each.
3. Marking: a right pick opens its lane and the board reads GATE OPEN; a wrong pick stays
   shut, the right lane opens, and the board names the right answer; the explanation is
   shown; the stamp's code is the server's count.
4. The line comes from a pure function, unit-tested against the engine's rules with the
   clock pinned: done, rest, rest done, bridged, bus waiting, broke, today, the "+1 bus" on
   every 5th stop, the tiers at 3, 5, 10, 20, 30 and 50, and no stop drawn for a day it has
   no data for. The skip-cost line has its own tests.
5. Phone 390×844 meets the fold budget above; no horizontal page overflow down to 320 px; on
   its side (844×390, 740×360, 667×375) the question, the four answers and the key fit one
   screen.
6. Its own place: `/checkin` requests none of Home's room art; every text and background pair
   measures 4.5:1 or better. The craft gate is green on `/checkin` at phone, phone landscape,
   tablet and laptop with every idle loop running (≥ 24 fps at 4× CPU throttle,
   compositor-only, nothing flashing more than 3 times a second), and the check-in's sources
   pass the source lint and Impeccable. `aurora_assert`'s check-in expectations are
   rewritten for the gate, `mobile_audit` waits for the new screen, a new check-in harness
   covers criteria 1 to 5, and typecheck, build, pytest and CI are green on `competition`.
7. The Forge is gone from `competition`: no `aurora-checkin` class in the built CSS or DOM.

**Refined while building (2026-12-15), within the lock.**
- *The line:* the "+1 bus" is drawn only where the engine would bank one, so never while a bus
  is already in hand (the cap is one). The old stops of a broken line show their day but no
  stop code: the data holds the old line's days, not its count. The train fills the space
  above its stop, so an interchange that holds the train names itself on its plate instead
  (its day stays for a screen reader), and when today banks a bus, the bus rides in the TODAY
  flag rather than in a second chip on top of it.
- *Plate widths (`solo`, 2026-12-21, criterion 6):* a stop whose plate carries its tier name is
  as wide as that plate, so no plate lies over a neighbour's day. It did beside a weekend: a
  tier reached on a Monday or a Friday, or the train waiting on Friday's interchange. Upright,
  a rest stop is 58px and the "Earlier" stop 84px; on a phone held sideways a stop is 58px,
  a rest stop 53px and "Earlier" 62px, which fits fourteen stops in an 844px window. Every
  plate stays 2px or more clear of its neighbours' words, because CI's Chromium sets the type
  a pixel or two wider than a laptop does. `checkin_gate_assert` walks a week to hold it.
- *Keyboard order (criterion 1's states):* where the line is wider than its window (phones,
  tablet), the window is a tab stop between the sound key and lane A, so the arrow keys can
  move along it.
- *Skip says what it costs* gains a fourth line, for a bus waiting on a missed day: "Your bus
  is covering the day you missed: skipping restarts your line".
- *Phone on its side:* after an answer the two quiet lanes fold away here too, and SKIP TODAY
  or ALL ABOARD sits beside Iris under the answers. Criterion 5 is measured on a typical
  question (47 characters, answers up to 14). At the longest content listed under States
  (72-character answers, a 140-character question) the side view scrolls a little, up to
  65 px at 667×375, rather than cut anything off.
- *Laptop, the longest content:* the screen is one viewport tall and the gate row is the part
  that gives (150 px down to 96 px), so ALL ABOARD stays on screen with the longest question,
  answers and explanation; the world layer is fixed, so a window shorter still scrolls under
  the sky.
- *Answer text may wrap.* Answers come from the question bank, so the craft gate's "no label
  wraps" rule skips the text marked `data-ct-answer` (only the answer inside each lane; its
  letter and every other control are still checked), and the check-in harness asserts that a
  long answer wraps inside its lane with nothing clipped or pushed sideways.

**Refined 2026-12-21, within the lock: the line's labels (Layout, criterion 6).** A station
is at least as wide as its own words, so no label reaches over a neighbour's: not a day, a
stop code or a tier name on a plate, and not a tier name, TODAY flag or "+1 bus" above the
dot. The label above the dot and the plate share one grid cell in flow, so the wider of the
two sets the stop's width. Rest stops keep the small roundel, but their stations widen to fit
"SUN 20". A 1440 px or 1280 px laptop still fits the whole line on every day of the week.
On a phone on its side every stop starts at 52 px and takes its width from its day, so a full
line still fits 844 px. Being in flow, these labels are now checked by Impeccable, so the plate
there gets a real 3 px inset (it had 1 px) and that line's stations grow from 66 to 70 px tall.
The line's shape comes from the calendar and the streak, so one date proves one shape only:
the craft gate went red on a Monday, when 20/20 Vision lit up right after Sunday's narrow rest
stop. The craft gate now audits `/checkin` on that Monday (2026-12-21) with the clock pinned.
The check-in harness checks every day of that week at phone, phone on its side, tablet and
laptop, before and after the tap, at a streak of 9 (20/20 Vision today) and 3 (the train
waiting on yesterday's First Light), and fails if any two stations' labels come within 2 px
of each other.

**Out of scope.** Every backend route and the question source; the streak engine and its
tiers; `CheckInGuard`, `onboardingStage` and the first-login order; Home's HUD streak and
streak sheet; the login screen's exit veil (Phase 7); station announcements or any voice; new
Iris poses; generated art (a rendered 3D station would be its own listed, approved batch).

## Flashcards (`/flashcards`), "The game-show stage" Phase 3 — LOCKED 2026-12-15
Supersedes **Flashcards (LOCKED 2026-06-30, re-themed "Light Arcade" 2026-08-11)**. The old
lock's 304 lines live in git history (`86b8686:docs/design-locks.md`, lines 192–495); every
criterion in it is named below as kept or changed. It still governs `main`, which keeps the
old screen. Built on the Phase 0 foundation as amended by **Full arcade (2026-12-14)**, which
names this screen's hook: the combo counter. My brief for it: a dark showpiece, "more
addicting like a game". It took three passes. The first mock was a dark plum stage with two
pale spotlights: "more colorful and more immersive". The second added the set, the lights,
the audience and four answer keys in four colours: "i want the choice boxes to be same color
but not too dull, other than that make the boxes bigger, can proceed now". This is that.

**Job.** Drill ten questions and want another ten. One glance says what the next answer is
worth and how long the run has lasted.

**The one primary action.** One gold key per view, never two: START before a round, LOCK IN
on a select-all card, REVEAL on a card that asks for a reason, NEXT after a verdict (FINISH
on the last card), NEW DECK at the curtain call. A single-answer card has no gold key until
it is answered: pressing an answer is the action.

**Direction: Iris's game-show stage.** A toy theatre on show night. Crimson velvet curtains,
a valance with a scalloped hem, a gold fringe and a festoon of coloured bulbs, a boarded
stage, and an audience in the pit. Iris is the host.
- **The set.** Behind the curtains, a painted backdrop that runs from deep violet at the top
  to magenta at the boards, with a sunburst behind the board and sparkles across it. Four
  stage lights (pink, gold, teal, sky blue) cross it and sweep slowly. Cut-out stars hang
  from the flies on strings and sway. The boards are warm amber and catch the backdrop's
  pink.
- **The audience.** A row of little one-eyed creatures in the pit along the bottom of the
  screen, in gold, pink, teal, blue and violet, looking up at the board. They hop when I am
  right and duck when I miss. They are in the scene on every view of a laptop and a tablet
  on its side; a phone has no room for a pit.
- **Curtains closed: pick tonight's deck.** A marquee sign in bulbs carries the dare (the
  rotating taunts I already wrote, never the same one twice running). Under it, **Tonight's
  deck**: one deck already chosen for me, with its photo, why it was chosen, its rung on the
  ladder ("Deck 2 of 5 · Steady"), five stars for the decks cleared, a one-line blurb, what
  the round pays, and START. Beside it, the **poster wall**: every deck in my syllabus pinned
  up as a poster (photo, name, stars, `n/5`), each a little crooked on its own pastel card
  with a coloured pushpin, weak spots flagged in words. Pressing a poster makes it tonight's
  deck; it starts nothing. Iris stands on the apron and waves.
- **START pulls the curtains.** They travel to the wings, the stage lights come on and the
  question board drops in on two ropes. This is the only time the scene changes.
- **The board.** A cream show card in a gold frame. Its top edge is a row of ten bulbs, one
  a question: lit green with a tick, red with a cross, a white ring for the one in play. It
  carries the question number, the topic, "Select all" when it applies, and the **stake**:
  what a right answer pays now, combo included, before I answer.
- **The answers.** Four big toy keys in one colour: the shell's blue at its brightest, never
  the deep navy of the first mock, each with a lettered lamp. They are the biggest things on
  the stage after the board: 76 px tall or more on a laptop, 64 px or more on a phone, with
  type one step larger than body. Pressing one locks it: a gold ring, a short drum roll on
  the board's bulbs (0.9 s, a tap skips it), then the verdict. The right key turns green
  with a tick, a wrong pick red with a cross, the rest go dark and step back.
- **The board flips.** A real 3D flip to its other side: PERFECT! or MISS on a ribbon, what
  the card paid and how ("6 for the card × 2 combo"), the explanation, and the tutor's note
  on my typed reason when the card asked for one. The explanation is not in the page until
  the answer is locked.
- **The combo sign.** A marquee beside the board (across the top on a phone): the multiplier
  in lights, five bulbs that light one per right answer in a row (×2 at two, ×3 at five),
  "3 in a row" in words, and the **pot**: the Lumens this round has earned so far. It has
  three heats, cold, gold and blazing, one per multiplier that exists, and its bulbs heat
  from teal through gold to pink as the run grows. A miss puts the bulbs out. The burst
  words stay (DOUBLE UP, ON FIRE, UNSTOPPABLE, GODLIKE at the same counts) and
  are slammed on the sign and said by Iris, never laid over the question.
- **Iris hosts.** On her mark at stage left with one speech bubble: the single live line that
  says what just happened ("Three in a row. Keep it going!"). She grooves on a streak, cheers
  on a tier, and takes a bow at the end. On an upright phone there is room for her face only;
  her line is still announced.
- **Curtain call.** The board comes back with the score out of ten, the coach's line, the
  tally (from cards, accuracy bonus, paid to you), the best combo and the deck's new star.
  Only now do coins fly to the HUD. Keys: NEW DECK (gold), DRILL THE n YOU MISSED, DONE.
- **Confetti.** Thrown from the wings on a right answer and at the curtain call, in the
  set's colours, gone in about a second, never over the text for longer than that.
- **Material and colour.** The foundation's toy material: 3px ink outline, a solid lip, no
  blur, no glow (a stage light is a hard-edged cone). Crimson velvet, a violet-to-magenta
  set and gold. Every colour is a `--ct-` token or a mix of two: the pink, teal, violet and
  magenta the token set has no name for are mixed `in oklch` from brand blue with danger red
  or success green, so they keep their chroma. Gold is the primary key and the reward; green
  and red are verdicts only and always carry an icon and a word; every other key is blue,
  the answers included. The colour is in the set, not in the keys. Text sits on a plate (the
  cream board, a dark violet sign), never on velvet or the backdrop.

**Why it is not another screen (the distinctness rule).** Old Flashcards on `main` is a light
cream arcade with a spinning coverflow and a card in the middle of an empty page. Home is
Iris's sunlit room in cream and gold with a quest board; the Tutor is her slate-green
classroom where the chalkboard is the conversation; the consult is a deep-blue exam room.
This is the only night-time stage, in crimson, violet and gold, the only screen with an
audience, the only one whose scene moves when I start, and its layout (board, answer keys,
host, sign) is shared with none of them. Mock, old beside new:
`.tmp/flashcards/flashcards-game-show-mock.png` (scratch, not committed; it shows the second
pass, before the answer keys went back to one colour).

**Layout.** The screen never scrolls as a whole.
- **Laptop** (fine pointer): tab rail | stage, the pit and its audience along the bottom.
  Round: Iris at stage left, board over answers in the middle, sign at stage right, hanging
  stars in the gaps, the gold key on the apron, always in the same place. Deck pick: marquee
  and Tonight's deck on the left, the poster wall on the right, scrolling inside itself and
  fading out above the boards.
- **Phone upright:** HUD; one row with pause, Iris's face and the sign; the board; the
  answers; the gold key. Deck pick is one column that scrolls inside the stage: marquee,
  Tonight's deck with START above the fold, then the wall three posters across.
- **Phone on its side:** board on the left, answers and the gold key on the right, the sign
  as a strip above the board. No Iris, no floor.
- A phone keeps the backdrop, the stage lights, the sparkles, the valance and its festoon;
  it has no boards, pit, audience or hanging stars.
- **Tablet:** the phone layout at the laptop's type sizes.
- Long questions and answers scroll inside the board or the answer column, never the page.

**Motion** (compositor-only, 24 fps or better at 4× throttle on a phone, every loop stopped
under both reduced-motion signals, entrances fill backwards):
- curtains travel on START and close again on a new deck; under reduced motion they are
  simply open or shut;
- the board drops in, and flips on a verdict (instant under reduced motion);
- a pressed key sinks onto its lip; the drum roll chases the board's bulbs;
- points fly from the board to the pot; at the curtain call the pot flies to the HUD coin;
- the sign's bulbs light one at a time, and chase at ×3 no faster than three flashes a second;
- the stage lights sweep a few degrees, the hanging stars sway, the sparkles twinkle, each
  as several swings inside one long iteration (a short loop wakes the main thread);
- the audience hops once on a right answer and ducks once on a miss;
- confetti falls for about a second on a right answer and at the curtain call, and is not
  thrown at all under reduced motion.

**Sound.** The shell's Game sounds switch governs all of it (the old screen's own mute button
goes). Tap, coin and reward as elsewhere; the right-answer cue steps up in pitch with the
combo; one new cue for a miss.

**Kept: mechanics and contracts, exactly.**
- Ten cards a deck. Five decks a topic, served by rung (warm-up, steady, stretch, tough,
  hardest) with the server's ten-per-level quota. A cleared topic can be replayed by rung.
- Scoring is instant and deterministic: a card is worth 4, 6 or 8 by difficulty, times the
  combo (×1, ×2 from two in a row, ×3 from five), on the card that reaches the streak; a miss
  pays 2 and resets the combo; select-all is all or nothing; up to 40 more for accuracy at
  the end. The numbers are `components/flashcards` rules moved from the old screen untouched,
  with their logic harness.
- The typed reason stays optional and is still graded in the background by
  `/api/flashcards/check`. Nothing on this screen says no AI is involved.
- Lumens are paid by `/api/flashcards/complete`, once per deck, and not at all for a topic
  whose five decks were already cleared: the curtain call says "practice round" and nothing
  flies. Spaced repetition gets the same results payload as today.
- Leaving a round in play forfeits it, exactly once, on every way out: Switch deck, Quit, a
  tab, Back, a refresh or a closed tab. Before START and after FINISH leaving is free.
  **The forfeit is 30 Lumens: that is what the code charges. The old lock text said 20; the
  code is the mechanic, so the new copy says 30 unless I overrule it.**
- Drill of the missed cards restarts the pot and the combo and clears no rung. Achievements
  are unchanged and are held until the curtain call. Tutor hand-off cards (show the answer,
  then mark yourself) and `?mode=review` still work. Enter and → still advance.
- The topic photos are unchanged. No regeneration.
- No backend change. Weak spots come from `/api/progress` (`weak_topics`, matched against my
  own role's decks); stars come from `/api/flashcards/topics`. There is no count of cards due
  today in any endpoint, so the review deck says "cards due for review come first" and shows
  no number. `/api/study-suggestion` is not called: it is a paid model call per visit.

**Changes: every criterion of the old lock, kept or changed.**
- *One ground across pick, intro, play and results, no jump:* **kept**, as one stage. Its
  value changes from light cream to the dark theatre.
- *Glow → strike (ink outline, zero-blur lip):* **kept.**
- *Bright colour is a fill, never ink:* **kept on the cream board** (type there is the 900
  tones). **Changed on the dark signs**, where gold type on a near-black plate is legible and
  is the marquee.
- *Ground and ink from Home's palette:* **changed** to `--ct-` tokens and mixes of them.
- *The 3D coverflow: depth, windowing, stage-resolved pick, drift, flick, arrows, hover
  pause, parked under reduced motion:* **retired**, with `CardFanCarousel`, `hoverPause` and
  their two harnesses for this screen. Its rules existed because the targets moved. Posters
  do not move, so each poster is its own target.
- *Every role topic reachable, verified at the real 26 to 31 topic syllabus:* **kept.** The
  harness keeps the 27-card mock.
- *Carousel motion and a real 3D flip are mandatory:* carousel motion **changed** (retired);
  the flip **kept**, now the board.
- *The rotating dare in gold:* **kept**, as the marquee.
- *The `n/5` sticker, one statement of progress per card, none on Mixed:* **changed** to five
  stars with `n/5`; still one statement, still none on the review deck.
- *The separate topic intro beat and its "Topics" back control:* **changed**: its content
  (name, blurb, meta, start) is Tonight's deck. One view fewer, so no back control.
- *HUD above the card: Q n/N, pips, SCORE, STREAK flame with five tiers:* **changed.** Pips
  are the board's bulbs, the score is the pot, the streak is the combo sign with three heats.
  The flame goes: the shell's HUD flame is the daily streak, and one glyph should mean one
  thing.
- *Options neutral before the lock, green tick or red cross only after it:* **kept.** They
  are bright blue toy keys now, all four the same, and bigger.
- *The power meter and its 1.7 s charge, tap to skip:* **changed** to the 0.9 s drum roll,
  tap to skip. The pause before the verdict stays; the meter goes.
- *Verdict centred, PERFECT! / MISS, Next at the bottom:* **kept**; Next keeps one place.
- *Next is held for 850 ms after the flip:* **kept** (a double tap must not skip a card).
- *No "tap to lock" hint; select-all keeps one lock control:* **kept.**
- *A picked option is legible on its own, hover is never a selection signal, hover only
  under `(hover: hover)`:* **kept word for word**, with its two tests.
- *Entrances have real keyframes and the harness enters in full motion:* **kept.**
- *Red PAUSE top-left, menu with Resume, Switch deck, Quit:* **kept**, as a blue key (red is
  verdict-only now) and a dialog in the shell's material.
- *Forfeit once per active round on every exit:* **kept word for word.**
- *One coin glyph app-wide:* **kept**, as the shell's coin (`lumen-coin.webp`).
- *Combo burst words and counts:* **kept**; shown on the sign, not over the question.
- *Ring spinner while a deck loads:* **changed**: START goes busy and the curtains open when
  the deck is in. A failed load says so on the marquee and START works again.
- *Background engraving layers and `FlashShell`:* **retired**; the scene belongs to the shell.
- *Topic-art contract; scoring, role content model and 50 cards a topic out of scope:* **kept.**
- **New:** Tonight's deck is chosen for me, in this order: a deck named in the address
  (`?topic=`, which a Home quest for a topic will use), my first weak spot that is not
  cleared, the first deck I have started, the first I have not, then the review deck.
- **New:** `/flashcards` joins the game shell (tab rail or tab bar, HUD, scene `theatre`);
  the way out is a tab, and a tab pressed mid-round asks first.
- **New:** keys 1 to 4 and A to D pick an answer on a keyboard.
- **Deleted when built:** `aurora/screens/Flashcards.tsx`, `aurora/components/flashcards/`,
  the flashcards rules in `aurora.css`, the `immersive` branch in `AppShell`.

**Art.** Everything new is drawn in code: curtains, valance, festoon, backdrop, stage
lights, hanging stars, boards, the audience, ropes, bulbs, the sign, confetti. Reused as
they are: the 46 topic photos, Iris (`iris.png` and the wave, groove and cheer poses), the
Lumen coin. **No generated image is needed to build this.**
Proposed and optional, for a separate yes, never called without one: two more Iris poses in
the format of `public/brand/poses/*.webp`, anchored to `iris.png` on the flash image model
(`tools/brand/generate_poses.py`), at most three attempts each, six calls in all, cost to be
confirmed before any call.
1. *Wince (a miss):* "The same character as the reference, unchanged in body, eye, colours
   and soft 3D render: wincing in sympathy, eye half shut, shoulders up, one hand to her
   cheek. Full body, centred, transparent background, no text, no props."
2. *Bow (the curtain call):* "The same character as the reference, unchanged: taking a bow,
   bent forward at the waist, one arm across her front and the other held out, eye smiling.
   Full body, centred, transparent background, no text, no props."
Without them a miss uses her resting pose and the bow uses the cheer.

**States covered.** Deck pick with weak spots, with none, with every deck cleared, and with
the topics read failed; a deep-linked deck; START loading and START failed; a single-answer
card, a select-all card, a reason card, a tutor hand-off card; right, wrong, and wrong with
the answer shown; each combo heat and the break; pause, switch and quit with their confirms;
the leave prompt from a tab; the curtain call paid, practice, save failed, and with nothing
missed; drill; reduced motion throughout.

**Acceptance criteria.**
1. Every state above happens on one stage; the curtains are the only scene change, shut
   before a round and open during and after it.
2. One gold key per view, and it is the next step.
3. Tonight's deck follows the order above and says why in words. Pressing a poster fetches
   no deck; START fetches exactly one.
4. All 27 posters of the harness syllabus are reachable by pointer and by keyboard, each a
   target of 44 px or more, with no poster moving on its own.
5. A card is scored once: two presses in one task move the pot, the combo and the bulbs once.
6. The stake shown before an answer is what a right answer then pays.
7. Combo: ×2 at two in a row, ×3 at five; a miss takes it to zero; it survives the next card
   and a pause; it restarts on a drill and on a new deck. The sign says it in a number, in
   bulbs and in words.
8. The HUD's Lumens do not move during a round. Coins fly to it only after the save
   succeeds, by what the server pays; a practice round flies nothing; a failed save says so.
9. A deck is completed once: FINISH saves once, under a double press too.
10. Leaving a round in play forfeits once, by every way out; before START and after FINISH
    it is free. The copy says 30 Lumens.
11. A verdict is an icon, a word and a colour; the explanation is not in the page before the
    lock; a picked key is legible without hover and no hover rule reaches it.
12. No page scroll and no sideways overflow at 1440×900, 1280×720, 1024×768, 820×1180,
    390×844, 360×800, 320×568, 844×390, 740×360 and 667×375, with the longest question and
    answers the harness can seed; the gold key is always on screen.
13. Every text element passes WCAG AA against its own plate; nothing reads off the velvet.
14. Motion is compositor-only, 24 fps or better at 4× throttle on the phone, and every loop
    stops under both reduced-motion signals.
15. The craft gate passes on `/flashcards` at its four viewports for the deck pick, a deck
    in play, a verdict and the curtain call, and its canary still catches every planted fault.
16. No copy claims that no AI is involved.
17. The answer keys are one colour, the shell's blue; none wears verdict green, verdict red
    or the primary's gold before the lock; each is at least 76 px tall on a laptop and 64 px
    on a phone, and its text passes AA on both ends of its face.
18. The audience reacts once per verdict and never loops; with the stage lights, stars and
    sparkles running, the phone still holds 24 fps at 4× throttle.

**Carried lessons.** Home's and the Tutor's, plus the old screen's: never a moving target;
test the pick and the first card in full motion, not only frozen; a latch is a ref, not a
pending flag; pin anything random before asserting layout; a selection signal that a hover
can imitate will be reported as a lost answer.

**Out of scope.** Scoring numbers, the ladder, spaced repetition, the forfeit rule and every
backend route; the adaptive layer (lane T); new topic photos; a timer or lives (they would
change what a card pays); the leaderboard.

**As built (2026-12-16).** What the build changed, each against the criterion it touches.
- *Layout, laptop* and *criterion 12*: the three-column round (Iris | board over answers |
  sign) needs about 900 px of height, and most laptops do not have it. It holds from 1181 px
  wide and 840 px tall. A window under 840 px tall (1366×768, 1280×720, a 1080p screen at
  150%) gets a **two-column stage**: the board on the left with Iris under it, the sign as a
  strip over the answers on the right, the gold key under them. A narrower, taller window
  (701 to 1180 px wide) keeps the board over the answers and puts the sign and Iris in a
  column at stage right.
- *Layout, phone upright* and *"long questions scroll inside the board or the answer
  column"*: on an upright phone the round is one column that scrolls inside the stage, with
  the gold key held at the bottom of it and focus stopping above it. An ordinary question
  fits a 360×800 phone without scrolling; a verdict, with its explanation, scrolls a little
  (about 90 px at 390×844), and only the slim keys that were neither picked nor right are
  below the fold. The page itself still never scrolls. On a phone on its side under 380 px
  tall a verdict's explanation scrolls inside the board.
- *Criterion 17, key height*: the answer keys are 76 px where the stage has the room, 64 px
  on an upright phone (shrinking to 54 px on phones under 844 px tall, so a pick-two question
  fits a 360 × 800 phone) and 76 px on an upright tablet. On a laptop window too short for that
  they shrink, to 48 px at the least, before anything scrolls; on a phone on its side they
  are 42 to 52 px. Their text is ink on the bright blue, which passes AA on both ends of the
  face; white on that blue does not.
- *"The rest go dark and step back"*: after a verdict the keys that were neither picked nor
  right shrink to slim 40 px bars, and the keys and the board's lines close up, so the
  explanation has the room.
- *Pause*: Switch deck and Quit hand the pause sheet over to their confirm. Each sheet clears
  only its own dialog, because a native dialog's close event fires on that hand-over too.
- *The reason card*: the box for my reason is on the board after I answer and before the
  verdict; REVEAL sends it for marking once and flips the board. The note comes back on the
  verdict side.
- *Tonight's deck* reads "10 questions · 4 to 8 Lumens a card, ×3 on a run".
- *Drill*: a drill is saved by `/api/flashcards/complete` like the old screen's, so it pays
  like any round; it still restarts the pot and the combo.
- *Criterion 3*: START never trusts a cached deck; every START asks the server, and two
  presses at once still share one request.
- *Tonight's deck*: the reason tags are short enough for a 320 px phone ("Keep going" for a
  topic already started, "By request" for one asked for by link, "Weak spot" as on the
  posters); a longer tag wraps inside the card rather than pushing the text past its edge.
- *Curtain call, phone on its side*: the ribbon and the score share a row so the call fits
  without scrolling; on a smaller phone the whole call scrolls, keys included, so the result
  bulbs on the board's top edge stay whole, and a key label too long for the narrow key column
  wraps to two lines rather than being cut off.
- *Criterion 15, the craft gate*: Impeccable's palette rule reads the approved violet set
  (the backdrop, the violet sign and marquee plates, the darkened keys at a verdict, the teal
  light and bulbs) as an AI gradient, and its side-tab rule reads the drapes' and boards' ink
  edges as card stripes. Those two rules are waived with `data-impeccable-ignore`: the
  palette rule on the stage and the scene, side-tab on the scene only. Every other Impeccable
  rule, and every other check of the gate, still runs on all four states.

**A bad result leads somewhere (2026-12-29).** What changed, each against the criterion it touches.
- *Criterion 2, the gold key is the next step* and *Curtain call*: a deck is cleared at 6 out
  of 10, the same mark that passes a station (my call). Below it there is no star, confetti,
  bow or hop from the audience; the ribbon turns from green to blue and reads NOT CLEARED YET;
  and the gold key is DRILL THE n YOU MISSED, with NEW DECK beside it in blue. What I got
  right still pays, and the same rung is next. Decks cleared before this stay cleared.
- *Criterion 8*: when the save failed, the gold key is SAVE AGAIN. A star the server could
  not store is said in words and not drawn.
- *Drill*: it still pays, but it is not the deck: it wins no star, and it does not count
  towards "Clear 2 decks" on Home.
- *Criterion 3, the order of tonight's deck*: after a deck asked for by link, the review mix
  comes next as soon as one card I have answered before is due, tagged "Due today" with the
  number of cards. The round asks the weakest first. The review poster carries the count.

### AMENDMENT (`solo`, 2026-12-30): the review bill counts no cards
Claude's, on `solo` only, made when `competition`'s "A bad result leads somewhere" (above) was
merged. Two designs met on the review poster: the forecast's count of slipped cards (the
amendment below) and the count of cards due by date. One count is on the poster now, and it is
the due count: it is exact, it is what the round asks, and it picks tonight's deck (criterion 3
above; the "ten slipped" rule and the "Slipping" tag below are withdrawn). The forecast's own
count is a floor under the default scheduler and is no longer shown anywhere. What the bill
keeps is what no count says: "about 86%", the sentence under it, and "Left alone, about 71% in
a week." The poster's foot and its spoken name carry the due count, as they do without a
forecast. Everything else in the amendment below stands. Held by `flashcards_forecast_logic.mjs`
and `flashcards_stage_assert` section 10.

### AMENDMENT (`solo`, 2026-12-21): the memory forecast, "the review bill" — LOCKED on `solo` 2026-12-21
This amendment is Claude's, on the `solo` branch only. It was chosen from three concepts mocked
on the built stage (a sign over the wall, the review poster as the forecast, a line on the
marquee) and critiqued by an independent reviewer, who ranked the poster first and the sign
last, and whose fixes are in what follows.

**Job.** Tell me, where I pick a deck, how much of what I have studied I would still recall
today, and make the deck that repairs it one press away.

**What it is.** The review-mix poster carries the forecast, because the review mix is the deck
that acts on it (it serves the slipped cards first). It stays a poster: the same photo, pin, tilt,
pastel card and gold ring when chosen, laid across the wall's first row with the photo on the
left. It reads: "Review mix", "about 86%", "You'd recall about 86% of your 142 reviewed cards
today.", then "At least 14 cards have slipped to 90% or under and come first. Left alone,
about 71% in a week.", and "14+ slipped" in its foot. Pressing it makes the review mix tonight's deck and starts nothing,
like any poster. There is no second control, no sheet and no chart.

**It says no more than it knows.**
- A chance of recall is always "about".
- While most of my reviewed cards are read from SM-2 columns (`estimated` over half of
  `reviewed`), or the read stopped at its bound, the slipped count is a floor and always
  reads "at least" ("14+" in the foot). It is never a bare number, anywhere on the stage or
  in the poster's accessible name. A payload that does not say (`complete` not `true`,
  `estimated` not a number) is a floor too: a bare number has to be earned.
- With none slipped there is no sentence about slipping at all. Zero proves nothing: under
  an estimate it is a floor, and the server leaves out a card missed in the last day.
- *Changed 2026-12-21 (phase 3c).* It says the slipped cards "come first", once, in the
  sentence that counts them, because the review mix now serves them first: the server's
  `review_order` ranks slipped cards weakest first with the same reading of a card the count
  is made from, then the other due cards, then cards served and never answered, then new
  ones. Before that change the mix went by due date and the copy promised nothing about the
  order. It still promises no number of them in a round: a round is ten cards. Since
  2026-12-21 a slipped row the round can never ask (its question has left my role's bank, or
  a weaker row holds the same question) is left out of the forecast, by the round's own
  rule, so "come first" is true of every card the count holds. Past the 300 rows the round itself
  reads, slipped rows are counted unseen and the count reads "at least". The poster's
  accessible name says "come first" once too, and keeps "Cards due for review come first"
  only when no card has slipped.
- With nothing reviewed, a failed read, or a payload without the numbers, there is no
  forecast: the poster is the plain one ("due first") and nothing on the stage speaks of
  memory. The read is not retried.
- The week line appears only when the week falls, and only from the forecast's seventh day.
- An old reading is never shown: the forecast is kept neither on disk nor in memory between
  visits, and it is read again after every finished round.
- Not shown, by decision: the per-topic counts (each is a floor, and they do not add up to
  the total) and the five cards that go next (question text before a round, and a percentage
  per card is false precision on an estimate).

**Criteria changed, by name.**
- *Kept: "No backend change"* and *"There is no count of cards due today in any endpoint, so
  the review deck … shows no number"*: **changed.** `GET /api/flashcards/forecast` exists on
  `solo`; the review deck shows the forecast's count, as a floor where it is one.
- *New: Tonight's deck is chosen for me, in this order* and *criterion 3*: **changed** by one
  rule. The order is now: a deck named in the address; **the review mix, tagged "Slipping",
  once ten or more cards have slipped** (a full round: under ten the mix would be padded with
  new cards); then the weak spot, the started deck, the fresh deck and the review mix as
  before. Tonight's deck then reads "At least 14 cards have slipped". The forecast can land
  after the rest of the rack, and tonight's deck then changes once, as it already does when
  my weak spots land late; START always plays the deck on the card when it is pressed.
- *Criterion 4*: the wall is still one radio group of 28 targets walked by the arrows; the
  bill is its first.
- *Bright colour is a fill, never ink, on cream*: **kept.** The bill's type is the ink tones.
- *One gold key per view*, *pressing a poster fetches no deck*, *START above the fold on a
  phone*, *no page scroll*: **kept**, and tested with the bill up.

**Acceptance criteria (added).**
19. With a forecast, the review poster shows recall as "about n%", and the slipped count with
    "at least" exactly when it is a floor; no bare count appears on the stage.
20. A failed read, nothing reviewed, or a degraded payload shows the plain poster, makes no
    claim, and is asked for once.
21. Ten or more slipped cards make the review mix tonight's deck unless a deck was asked for
    by link; fewer leave the order as it was.
22. Pressing the bill picks the review mix and fetches nothing; START then asks for the
    review mix.
23. The bill is reachable, inside the wall and uncut at every size of criterion 12, and its
    type passes criterion 13. START, the last poster and the weak-spot flag are still
    reachable with the bill up.

**As built.** The bill takes the wall's first row, so on a phone the chosen poster sits a row
lower, and bringing it on screen scrolls the "Tonight's deck" kicker out of the top of the
stage. The kicker was absolutely positioned, and the craft gate's clipped-child rule reads a
positioned child that has scrolled out of the shell as one the shell cut off. The kicker is
now in the card's grid and lifted by a margin: the same pixels, and nothing positioned. The
layout harness also brings the weak-spot flag on screen with the bill up, at every size.

**Out of scope.** Which cards the review mix serves and in what order (it is still "due by
date, oldest first", not "slipped, weakest first": that is the next phase); the scheduler.

## The vision simulator (`/vision`), "Through their eyes" (`solo`) — LOCKED on `solo` 2026-12-22
This lock is Claude's, on the `solo` branch only. It was chosen from three concepts mocked on
one code-drawn corridor (one scene with a switch per effect; a wipe between the healthy eye
and the condition; the condition across three jobs a patient has in a clinic) and critiqued
by an independent reviewer, who ranked the first, took the three jobs into it as views,
dropped the wipe, and sent six citations back. This is the brief; what phase 2 built from it
is at the end.

**Job.** Show me what a patient with a condition sees, in a place I work in, so that when a
patient says "haloes round the lights" I have seen them. Every effect on screen is one a
sentence in my own notes names, and the sentence is beside it.

**The ledger is the law.** `frontend/src/components/vision/sources.json` lists each condition,
the effects that may be drawn for it, and the passage of the card bank or the knowledge base
that says so; `tests/content/test_vision_sources.py` holds every quote to its file. The
screen draws an effect only from the ledger, and the plate quotes the ledger's own sentence.
Eleven conditions stand on 2026-12-22: cataract, glaucoma, advanced glaucoma, dry AMD, wet
AMD, retinal detachment, after dilating drops, acute angle closure, short sight, presbyopia,
retinitis pigmentosa. Left out because their sentence cannot be drawn honestly: hemianopia
(the source never says which half) and optic neuritis (the sentence is about optic-nerve
disease in general, and the loss is in one eye).

**What it is.** One scene, full width: a clinic corridor, code-drawn in the token colours
(no generated art). Under it, in this order: one line of plain words saying what went wrong
in this view; a row of effect switches, one per effect the ledger gives the condition; the
plate, "Your notes say", with the sentence and its effect words marked; the conditions.
- **Three views of the same corridor**, a radio group: the queue board far away, the drop
  label up close, the corridor at night. Distance blur shows on the board and not the label,
  near blur the other way round, and `nightLoss` and haloes are drawn in the night view
  only. A view is a whole scene at full size, never a thumbnail and never a crop that cuts
  a word (a cut word reads as field loss).
- **Effect switches** are toggles. Each can be switched off to see the scene without it, so
  I learn which word is which part of the picture. On and off differ by more than colour.
- **Compare** is a toggle too ("Healthy eye" / the condition), by press or Space. Never
  hold-only, never a drag.
- A view the condition does not touch reads "Clear" and is the healthy scene, pixel for pixel.

**It shows no more than the sentence says.**
- What a sentence names but does not describe (how big the grey area is, which side the
  curtain comes from, how strong the blur is) is drawn in the plainest way, with a soft edge
  and no invented detail, and the plate says "an illustration" for it. There is no severity
  slider: the sources give no scale.
- A stage is drawn only as its own sentence gives it. Glaucoma's sentence is "lost first …
  often goes unnoticed": its picture is close to the healthy one, and that is the lesson.
  The tunnel belongs to advanced glaucoma and retinitis pigmentosa, whose sentence says so.
- Dry and wet AMD are two conditions and never one picture.
- Retinal detachment's three effects are on in every view together; "in one eye" is said in
  words, since the scene has no second eye.
- Acute angle closure's picture leaves out the pain, the red eye and the nausea, so the
  words carry them, and it is never asked as a picture alone.
- The outcome line uses the ledger sentence's words. No invented consequence ("misses the
  chair").

**The picture is never the only carrier.** The condition, each effect and its state, the
outcome line and the source sentence are real text. A change of condition, view or switch
is announced politely. The scene's accessible name is the outcome line, not "a corridor".
A student who cannot see a subtle blur learns from the words, at 200% zoom and at 320 px.

**Floors, from the foundation.** Text on solid plates, never on the scene. No gold key on
this screen: gold is kept for the drill's answer. 44 px targets on a coarse pointer, the
focus ring on the dark surface, nowrap labels. Flashes at most three a second, always;
with reduced motion the flashes and floaters are still. No new dependency: canvas or WebGL.

**Acceptance criteria.**
1. Every effect, tint and outcome string on screen maps to a ledger kind for the condition
   shown; a test fails on one that does not.
2. A view tagged "Clear" renders the same pixels as the healthy scene.
3. No hard edge on any field loss; "an illustration" is on the plate wherever shape, side or
   size is drawn and not sourced.
4. Glaucoma, advanced glaucoma, dry AMD and wet AMD each show their own sentence and stage.
5. Everything is reachable with no page scroll at 390x844 less the browser's bars and above
   the tab bar; a row that overflows wraps or shows that it scrolls.
6. Keyboard: conditions and views are arrow-key radio groups, effects and compare are
   `aria-pressed` toggles. State is carried by more than colour.
7. A screen-reader pass gives the condition, the effects, the outcome and the source
   without the image.
8. Reduced motion: no loop. 24 fps or more at 4x CPU throttle with every effect on.
9. The craft gate passes on the route at all four sizes.

**For the drill (phase 3).** It is this screen with the name, the plate and the switches
hidden. It never asks a pair whose ledger effects are the same (retinitis pigmentosa and
advanced glaucoma; presbyopia and the drops' near blur) as a picture alone.

**Out of scope.** The drill; any condition, effect or severity the ledger does not hold; Iris.

**Built 2026-12-22 (phase 2): cataract and presbyopia.** What the build settled, each held
by `frontend/tests/vision_logic.mjs` (the rules) or `vision_assert.mjs` (the screen):
- *The tab bar.* Vision is a sixth tab, after the League. It amends the foundation's "five
  places": the tab bar is the only way round a phone, and a door on Home or in the waiting
  room would have re-laid a locked screen. Six tabs are 44 px or more down to 320 px
  (seven for staff). Its art is a pair of spectacles drawn in code, like Admin's shield,
  where the other five are rendered objects: rendered art needs a generator and a key.
- *The picture* is a canvas, always 960 by 640, drawn in code from the `--ct-` tokens
  (`scene.ts`). An effect is arithmetic on its bytes (`effects.ts`), so "Clear" is the
  healthy picture byte for byte, and the same picture on every device.
- *Where each effect is drawn* (`DRAWN_IN` in `plan.ts`). Blur and faded colours: every
  view. Near blur: the label. Haloes and poor night vision: the night. Glare: the two views
  with a lamp in them, never the label. A switch for an effect this view does not draw stays
  in the row, dashed, reads "not in this view" and takes no press.
- *Every label is cut from the sentence* (`PHRASES`): "Gradual blur", "Glare", "Haloes",
  "Faded colours", "Poor night vision", "Poor near vision". The line is a fixed frame round
  those words: "Cataract, the corridor at night: gradual blur, glare, haloes, faded colours
  and poor night vision." A condition with an effect that has no renderer or no words is
  not offered: never half drawn.
- *Strengths are illustrations*, and the plate says so once, under the sentences: an even
  blur for "blur" and "near blur" alike, colour at 40% for "faded", white light falling
  away from a lamp for "glare", one white ring for "haloes" (no rays, no tint: the sources
  name none), the dim parts of the night dimmer for "poor night vision".
- *The views are one short word each* ("Board", "Label", "Night"), so the three fit a row
  at 320 px; the line says the rest ("the queue board, far away").
- *The healthy eye* is a toggle beside the views. Pressing a switch leaves it: a switch is
  asking to see the condition.
- *The fold.* The page never scrolls. The picture, the views and the healthy eye stay put;
  the line, the switches, the plate and the conditions scroll in their own box, whose foot
  fades while there is more below. From 640 px wide in landscape the box is a column beside
  the picture. The picture shrinks on a short screen and is never under 200 px wide.
- *Nothing moves.* Cataract and presbyopia have no effect that animates, so there is no
  loop. The blur is the one slow step and is kept per view.
- *The words in the picture are props*: a ticket number, a room, a label with no drug on it.

**Built 2026-12-22 (phase 2b, first part): after dilating drops and acute angle closure.**
Both needed no new renderer. Four conditions are offered now: every one in the ledger that
can be drawn whole, and `vision_logic.mjs` fails if the two lists differ.
- *Named and not in the picture.* A sentence can name what no picture shows: pain, nausea,
  how light feels. The ledger lists those words per condition as `unseen`, the tests hold
  each to one of the condition's own cited sentences and refuse a word for an effect, and
  the plate says them under the sentences: "Not in the picture: painful red eye and
  nausea." It is how angle closure's words carry what its picture leaves out. They are not
  marked (a mark is a switch) and never in the line, which is about the picture. A
  condition whose unseen words are in no sentence the plate shows is not offered.
- *Photosensitivity has no picture.* The knowledge base's "photosensitivity after
  dilation" is how the light feels. It is no longer cited for glare, and the test's words
  for glare no longer accept it. The drops' glare stands on the card that says "glare",
  and "photosensitivity" and "photophobia" are said as not in the picture.
- *After dilating drops:* glare where a lamp is in view (the board, the night), the near
  blur on the label, which is presbyopia's picture byte for byte. The knowledge base's line
  is quoted to its end, "(lasts 4–6 hours)", so the plate says the effect passes. *Acute angle closure:*
  blur in every view, haloes at night only (the rule above stands; whether haloes belong
  by day is still open).
- *A condition's name wraps* to a second line where its row is narrow, and is never cut.
  This refines the floor "nowrap labels" for these two places only: a name and "not drawn
  here" may take a second line, and no label on this screen is ever an ellipsis.
  A switch's "not drawn here" goes under its label when the two do not fit one line (a
  phone on its side: phase 2 let "Poor night vision not drawn here" run 11 px out of the
  column at 667x375, and the harness now measures every label against its own control).
- *The switches' group* is named "Effects: " and the condition's name, which reads for
  every name ("What after dilating drops does" did not).
- Two corrections to the list above, which the build had already left behind: the
  cataract's label is "Blur" (not "Gradual blur"), and a switch this view does not draw
  reads "not drawn here".

**Built 2026-12-22 (phase 2b, second part): short sight.** One new kind, `distanceBlur`.
Five conditions are offered, short sight after presbyopia: the card bank contrasts the two.
- *Where it is drawn.* The queue board and the corridor at night, never the label: the
  brief's "distance blur shows on the board and not the label", and the night is the same
  corridor, as far away. It is presbyopia turned round: in every view one of the two is
  blurred and the other clear, and `vision_logic.mjs` holds that.
- *The label is a verb's words*, "Blurs distance vision", where every other is a noun's.
  The two sentences say "blurs distance vision" and no source says "distance blur" or
  "blurred distance vision", so the rule above (cut from the sentence) wins over the
  grammar. The line reads "Short sight (myopia). The queue board, far away: blurs distance
  vision."
- *The plate's sentence* is the one that begins "Uncorrected myopia", quoted to its full
  stop. The ledger cites it first so the label is cut from it, and not from the card that
  writes "DISTANCE" in capitals. It ends "so the pinhole produces a marked improvement",
  which no picture here shows, so those words are the condition's `unseen`: "Not in the
  picture: the pinhole produces a marked improvement."
- *A known limit: "uncorrected" is on the plate alone.* The name, the line and the switch
  say short sight blurs distance vision, and only the sentence says this is the eye
  without its glasses. The frame takes no words of mine, so nothing else can say it yet.
- *The blur is the even blur* every blurred view has, byte for byte: the sources give no
  blur a measure, and none says it grows with distance. The label view says "clear. Your
  notes name no effect here.", which is about the notes: they say nothing about near.

**Built 2026-12-22 (phase 2b, third part): the field losses.** Glaucoma, advanced glaucoma,
retinitis pigmentosa and dry AMD. Nine conditions are offered. Three new kinds, held by
`vision_logic.mjs` section 4b and by `vision_assert.mjs`.
- *What a lost field looks like* was chosen from four fills on the real corridor (a grey as
  light as the picture, one fixed mid grey, black, the picture's average colour), ranked by
  an independent reviewer the same way I had. It is **one even grey, as light as the
  picture is on the whole**, with a soft edge: a pale grey by day, a dark one at night
  (read from the picture after the night is dimmed). The card bank's own word for a
  scotoma is "a blind/greyed-out spot". A fixed grey is a pale fog over the night; black
  says more than any sentence and is lost in the night; the average colour is a tint
  nobody named and reads as haze. Known weakness: on a pale view the grey is close to the
  background, and dry AMD's patch on the label can be taken for a smear.
- *Three kinds, because a stage is its own sentence's.* The ledger's one `sideLoss` is now
  `sideLoss` for glaucoma ("Peripheral vision is lost first") and `tunnel` for advanced
  glaucoma and retinitis pigmentosa ("tunnel vision"); the pytest's words for the two no
  longer overlap. `centreLoss` is dry AMD's.
  - *Lost first* is the edge of the picture and no more: it follows the frame, so all four
    edges go alike and no side is picked. More than half of the picture is untouched and
    under a sixth is more than half lost. Close to the healthy one, as the brief asks.
  - *The tunnel* leaves a round middle, about a fifth of the picture's half-diagonal, and
    everything else is gone. Retinitis pigmentosa's by day is advanced glaucoma's byte for
    byte; at night its night blindness is drawn first and the tunnel on the dimmed night.
  - *The centre's loss* is the tunnel turned inside out, about a third of the half-diagonal.
  - Every size here is an illustration; the plate's standing line says so.
- *Drawn in every view, and last.* The sentences name no distance and no time of day. The
  grey covers whatever was drawn there, a lamp's glare included.
- *Labels*: "Peripheral vision is lost first" (with "first": that word is the stage),
  "Tunnel vision", "Night blindness" (not "early": that is about time), "Central vision
  loss" (not "gradual").
- *Dry AMD's plate is half a sentence*: "Dry AMD progresses slowly with gradual central
  vision loss". The card goes on "; wet AMD tends to cause sudden distortion", and the
  reviewer's must-fix was that this stood unmarked beside a picture with no distortion in
  it. Dry and wet AMD are never one picture, and now never one plate.
- *Glaucoma's "it often goes unnoticed" is `unseen`.* The brief says the near-healthy
  picture is that lesson; the picture still shows grey edges, which a patient who has not
  noticed does not see, so the words say it too.
- *Known limits*, each in the backlog:
  - The loss is centred on the middle of the picture, not on what the view is of: dry AMD's
    patch sits a little below the queue board, and half of the number stays. (Closed
    2026-12-23, phase 3d below.)
  - The card bank's field cards give glaucoma an arcuate scotoma. The picture draws the
    plate's sentence, "peripheral vision is lost first", and nothing of the arc.
  - Words a plate shows that are neither a mark nor unseen: glaucoma's "central/reading
    vision is spared until late" (the picture does draw it: the middle is untouched),
    retinitis pigmentosa's "constricting peripheral fields" and advanced glaucoma's
    "Constricting isopters" (how the loss grows, and the picture is still).

**Built 2026-12-22 (phase 2b, fourth part): wet AMD's distortion.** One new kind,
`distortion`. Ten conditions are offered, wet AMD after the dry AMD its card contrasts it
with. Held by `vision_logic.mjs` section 4c and by `vision_assert.mjs`.
- *What distortion looks like* was chosen from four pictures on the real corridor (an even
  wave across the middle; one bulge; a finer, stronger ripple; a wider, slower wave), ranked
  by an independent reviewer who was not told which was built. It is **an even wave across
  the middle of the picture**: each pixel there is taken from a little to one side, so a
  line either way is wavy and none is broken. The swing is largest near the middle and
  falls smoothly to nothing at the rim. Nothing is greyed, blurred or added. The bulge
  bends lines once, magnifies, and is no wave; the fine ripple makes the board's number
  unreadable, which is a loss nobody named; the wide wave bends the doors and the whole
  bottle, and the sentences say the centre.
- *Gentler than the first build.* The reviewer's pick still tore a letter on the drop
  label and bent the "1" of "1 drop" towards a 7: a dose misread is something no sentence
  says. The wave is now two thirds as strong and a fifth longer, and every word in the
  picture reads.
- *This shape is sourced, where a field loss's size was not.* The ledger cites three
  sentences for it: the card's "wet AMD tends to cause sudden distortion", the stem "the
  lines have become wavy in the centre" (its answer is a review for possible wet AMD) and
  "New central distortion on the Amsler grid suggests active macular disease (e.g. wet
  AMD)". So wavy and central are the notes'; how far the wave reaches (about a third of
  the way to a corner, a little wider than dry AMD's patch), how far it moves a line (about
  half a hundredth of the picture's width) and how long one wave is are illustrations, and
  the plate's standing line says so.
- *Drawn in every view*: the sentences name no distance and no time of day. *After the
  lamps' light and before any loss*: my choice of order, and no offered condition has
  distortion with another effect yet.
- *The label is "Distortion"*, not "sudden distortion": sudden is about time, and the
  picture is still.
- *The plate is the other half of dry AMD's card*, "wet AMD tends to cause sudden
  distortion.", lower-case first letter and all: it is a quote. The two sentences that give
  the shape are cited in the ledger and are not on the plate, which shows one sentence per
  effect.
- *A word about time makes no line of its own.* A still picture shows no onset, and I
  tried listing it as `unseen`: "Not in the picture: sudden." is an adjective standing
  alone, and the reviewer called it broken copy. So "sudden" stays on the plate in its
  sentence, unmarked, as dry AMD's "progresses slowly" and "gradual", the cataract's
  "gradual" and retinitis pigmentosa's "early" already do. How to say an onset beside a
  still picture is in the backlog.
- *Known limits*, each in the backlog: the wave is centred on the middle of the picture,
  like the losses, not on what the view is of (closed 2026-12-23, phase 3d below); "the lines have become wavy in the centre"
  would tell a student more than "distortion" does, and the plate cannot show it; the
  bank's "a fresh scotoma" card is no longer cited, since nothing here draws a scotoma for
  wet AMD.

**Built 2026-12-22 (phase 2b, fifth part): retinal detachment, and the first picture that
moves.** Three new kinds, `curtain`, `floaters` and `flashes`. All eleven conditions of the
ledger are offered, retinal detachment last. Held by `vision_logic.mjs` sections 4d and 4e
and by `vision_assert.mjs` sections 2b and 6.
- *Chosen from six pictures* on the real corridor in all three views (four curtains: from
  above, from the side, a dark shadow from above, an arch; two sets of floaters; two
  flashes), ranked by an independent reviewer who was not told which was built. I had built
  the curtain from above, and the reviewer ranked it second: its soft edge fell on the line
  between the ceiling and the wall and read as a grey ceiling, and as a header band on the
  label. What is built is the reviewer's first.
- *The curtain comes across from one side*, upright, as the lost field's own even grey with
  its soft edge. The card whose explanation is on the plate has the stem "sudden painless
  loss of side vision and a 'curtain' coming across", and the ledger cites it; another stem
  says "like a curtain coming down", and I took the card the plate quotes. Which side (the
  left) and how far it has come (gone over the first tenth of the picture's width, whole
  from three tenths) are illustrations. The middle is untouched: no sentence says the
  centre is lost. A dark shadow by day read as a letterbox, and an arch as the start of
  glaucoma's tunnel.
- *The curtain does not advance.* Its sentence says "progressing"; a speed would be mine.
- *Floaters are a shower of small soft specks*: thirteen, round, each taking a third or so
  of the light behind it at its middle and none a little way out. "A shower of new
  floaters" is a stem's words; that they are dim and round, their sizes and their slow sway
  about a home are illustrations. Five larger ones read as patches of field loss, and
  threads would be detail nobody named. They only dim, so at night they are faint.
- *A flash is a soft white light at an edge of the picture*, there for under a third of a
  second: four in ten seconds, then round again, the waits 2.7, 1.8, 3.3 and 2.2 seconds.
  "Flashes of light" is a stem's words; where, how big and how often are illustrations. It
  is at the right edge and the foot by turns (no sentence names a place), always in the
  part of the field the curtain has left, and never at the top, where light added to a
  white ceiling cannot be seen. An arc of light looked more like a flash and was a shape of
  mine. The floor "at most three a second" is held at one a second and less.
- *What moves is drawn last and only as far as the field is left.* The still half of the
  picture is made once per choice and kept; each frame is that picture with the floaters
  and the flash of the moment over it, each scaled by how much of the pixel the curtain has
  left. So under the curtain there is no floater and no flash, and the curtain's grey never
  flickers with them.
- *The loop* runs only while floaters or flashes are drawn. Switching both off, the healthy
  eye, or another condition stops it: the switches are the way to stop what moves. One
  clock runs through every choice, so pressing a switch cannot start a flash early (the
  harness presses one seven times a second and counts the flashes). A still picture is
  painted once: the harness counts the paints.
- *Reduced motion*, the system's or the app's own switch, read while the screen is open:
  no loop. The picture is one still moment with the first flash at its brightest, so the
  "Flashes" switch still changes the picture. A flash that stays can be taken for a lamp,
  so the plate's standing line gains "Reduced motion is on: the flashes and the floaters
  are shown still." These are words of mine about the picture, like the line they follow.
- *Labels*: "Flashes", "Floaters", "Curtain" (not "progressing curtain"). The line reads
  "Retinal detachment. The queue board, far away: flashes, floaters and curtain."
- *The plate is two sentences*: the card's "Flashes, floaters and a progressing
  shadow/curtain are classic warning signs of retinal detachment." and, for the curtain, "A
  painless progressing curtain with peripheral loss suggests retinal detachment needing
  urgent referral." The curtain is marked in both.
- *"Not in the picture: painless and progressing."* Nothing in a picture says that nothing
  hurts, and this curtain is still. The fourth part ruled that a word about time makes no
  line of its own; here it stands beside another word and the line reads. I first listed
  "needing urgent referral" and the reviewer called it over-reach: it is what to do, not
  what the patient sees, and listing it implies a picture could show it. It stays on the
  plate in its sentence.
- *Known limits*, each in the backlog:
  - The brief says "in one eye" is said in words. No sentence on the plate says it (a stem
    the ledger does not cite does), so it is not said yet.
  - "Flashes, floaters and curtain" wants an article; the frame takes only the sentence's
    words, and the sentence's "a" belongs to "a progressing shadow/curtain".
  - "With peripheral loss" is on the plate, drawn (the curtain comes from the edge) and
    not marked.
  - The floaters are in the same places in all three views, which shows under reduced
    motion.
  - A flash over a pale wall or the label's paper is faint: white light on white.

**Built 2026-12-23 (phase 3): the drill, "Which of these does the picture show?"** The brief's line
stands: the drill is this screen with the name, the plate and the switches hidden. Held by
`frontend/tests/vision_drill_logic.mjs` (the rules, against the pictures' own bytes) and by
`vision_assert.mjs` section 7 (the screen).
- *Chosen from three concepts* mocked on the real screen (a mode switch above the words
  with a list of options; a door from the explore screen with a two-by-two grid; choose and
  then confirm with a gold key), ranked by an independent reviewer. The door won: it is the
  only one with all four options above the fold at 390 px. The mode switch cost a row on
  every question and one stray press dropped the round; the confirm step was twenty presses
  for ten patients and spent gold on an action. Taken from the losers: "The answer" and
  "Your answer" in words, and "Patient 3 of 10" in words where the mock had ten small dots.
- *The door* is a third control beside the views and the healthy eye: "Test me", and inside
  the drill "Leave the drill". It is in the row the healthy eye already wraps to on a
  phone, so it costs no height. Leaving mid-round is the explore screen on the condition
  that was being asked; nothing is kept (phase 4: the misses are).
- *A round is ten patients*: every offered condition but one, once, in an order a seed
  gives (phase 4: the kept misses first). Each opens on a view the condition changes (never a clear one), the views and the
  healthy eye still work, and one line under the question says "Try all three views before
  you answer." The question is "Which of these does the picture show?": "What does this
  patient have?" could not be answered "After dilating drops". Presbyopia is clear far away and short sight is clear up close: looking
  further is the lesson.
- *What is never asked.* Two conditions are **alike** when some view draws both the same
  bytes (the three blurs are one blur). They are never in one question, whichever is the
  answer, so in every view the answer changes, the picture there is not also a wrong
  option's. (A view the answer leaves clear can be clear for a wrong option too: that view
  rules nothing out, and another does.) Today that is the brief's two pairs (retinitis pigmentosa and advanced
  glaucoma; presbyopia and the drops) and short sight with angle closure. **Acute angle
  closure is never asked and never offered**: the brief keeps it out of a picture alone.
- *Four options, one press.* The answer and three others: two of its kin where it has two
  (trouble in a part of the picture, or over the whole of it), and one of any sort. The
  reviewer's point was that dry AMD beside short sight teaches nothing and dry AMD beside
  wet AMD does. Two to a row where two names fit side by side, one where they do not; a
  long name takes a second and a third line and is never cut.
- *While it asks, the name is nowhere but among the options.* The line is hidden. The
  picture's accessible name, and a polite status, are the line with the name taken off:
  "The queue board, far away: central vision loss." That is the sentence's own words for
  what is drawn, so a student who cannot see the picture is asked a fair question: what a
  patient would say. A sighted student does not see those words until the answer.
- *The answer.* "Right." or "Not this one.", which takes the focus. Then **the answer, in
  gold**, with a tick and the words "The answer"; under it, when it was another, "Your
  answer" with a cross and a dashed frame. Gold is the answer's alone: nothing else the
  screen itself draws is gold in any state (the shell's coin and portrait ring are the
  shell's), and the key that moves on is cream. Under them the line and the plate come
  back, so every answer, right or wrong, ends on the sentence from my notes. An answer
  given under the healthy eye lets it go: the answer is told beside the patient's picture.
  "Next patient" is drawn in the top row, on screen without scrolling at 390 px, and comes
  after the verdict and the answer in the page's order, so one Tab from the verdict is the
  key.
- *The score*: "8 of 10 right.", then "Another round", then each miss as two labelled
  names, "It was" and "You said" (a sentence could not hold "After dilating drops"). The
  picture is the healthy corridor and the healthy eye is held on: no patient's picture is
  shown without its name. No Lumens, no streak, nothing kept (phase 4: the misses are): a
  round is practice.
- *Known limits*, each in the backlog:
  - A wrong answer shows the answer's sentence and not the sentence of what I chose, and
    there is no way to see my answer's picture in the same view. The switches do not come
    back after the answer.
  - There is no "not sure": a guess can score.
  - A miss does not come back later in the round, and nothing reaches the memory engine.
  - Glaucoma's picture is close to the healthy one by design, so as a picture alone it is
    the hardest of the ten.
  - At 320 by 568 the box under the picture is about 100 px, as it is on the explore
    screen: the question shows and the options are a scroll away.
  - For a screen reader, short sight's question is "The queue board, far away: blurs
    distance vision.", a verb's words (the second part's known weakness, now a question).
  - Acute angle closure could be asked with its unseen words beside the picture ("a painful
    red eye, nausea"): a question of another sort, not built.

**Built 2026-12-23 (phase 3b): the contrast after a wrong answer.** Held by
`vision_drill_logic.mjs` section 7 (the words) and `vision_assert.mjs` section 7 (the screen).
This closes the first of phase 3's known limits and amends three of its lines, named below.
- *Chosen from three concepts* mocked on the real screen (the two rows as a switch for
  whose picture is shown; a separate key, "See … here", with both conditions' sentences
  always on the plate; two cards, each with its sentence and its own key), ranked by an
  independent reviewer. The two rows won: the picture changes in place under a thumb that
  has not moved, it costs no row of its own, and the words beside a picture stay that
  picture's. The separate key was a third thing apart from the names, and
  nothing said which of two plates was on screen; the cards put my own answer under the
  fold and had no switches. Taken from the losers: both conditions' sentences on the plate,
  each under its name; what each condition draws in this view, on its row, so the two can
  be read against each other at once; the words "In the picture now".
- *After a wrong answer "The answer" and "Your answer" are a radio group*, "Picture shown".
  Each row has its label with the tick or the cross, the condition's name, what it draws in
  the view on screen (the line with the name and the place taken off: "Central vision
  loss." against "Distortion.", or "Clear. Your notes name no effect here."), and "In the
  picture now" or "Show this picture" with a dot that fills. A press, or an arrow key,
  shows that row's picture in the same view. The answer's picture is the one shown first:
  a row takes no press in the half second after the answer, since the rows are drawn where
  the lower options were and a second tap on an option would land on "Your answer".
  The picture is the condition's own, the same bytes the explore screen draws.
- *Everything under the rows follows the picture*: the line, the picture's accessible name,
  the switches and the marked sentences are the shown condition's. Then, under a rule, the
  other condition by name with its own sentences, unmarked: a mark is a switch, and the
  switches on screen are the picture's. The line about illustrations is said once.
- *Gold stays the answer's alone*, shown or not. The row in the picture is told by a
  filled ground, a ring in the accent, the filled dot and the words; never by gold.
- *The healthy eye is neither's.* Under it both rows read "Show this picture" and neither
  is checked; a row pressed there lets the healthy eye go. Another view keeps whose picture
  it is. The next patient starts on its own picture, and leaving the drill, mid-round or
  from the score, is the explore screen on the condition that was last asked, with every
  switch on, whichever was shown.
- *The switches come back after every answer*, right or wrong (phase 3 hid them until the
  round was left). They are the shown condition's and start all on.
- *The keyboard's order* is the verdict, then "Next patient", then the rows: phase 3's "one
  Tab from the verdict is the key" stands. A right answer has one row, not a control, and
  no second condition anywhere.
- *Amended in phase 3's section:* "the switches hidden" now ends at the answer; "the
  answer, in gold … under it … Your answer" are the two rows of the switch; "comes after
  the verdict and the answer in the page's order" is now after the verdict and before the
  rows.
- *On the smallest phone* (portrait, 600 px tall or less) a row leaves out what it draws
  here: the box under the picture is about 100 px, and a row has to fit it whole to be
  pressed. The line and the plate under the rows still say it.
- *Known limits*, each in the backlog:
  - Once the box is scrolled past the rows and the line, nothing in view names the picture
    but the plate's headings. The explore screen is the same; here two pictures are in
    play, so it matters more. A caption in the row with the views would cost the fold.
  - What a row says it draws is the whole condition in this view, whatever the switches
    under it are set to: the line is the one that follows the switches.
  - A view my answer leaves clear shows the healthy picture under "Your answer", and the
    row says "Clear. Your notes name no effect here." It does not point to the view that
    would show it.

**Built 2026-12-23 (phase 3c): "Not sure", and a miss that comes back.** Held by
`vision_drill_logic.mjs` section 8 (`queue`, `NOT_SURE`, `tally`) and `vision_assert.mjs`
section 7. This closes two of phase 3's known limits ("a guess can score" and "a miss does
not come back") and amends four of its lines, named below.
- *Chosen from three concepts* mocked on the real screen ("Not sure" as a fifth, quieter row
  under the four names, a return told in the count; "Not sure" as a link on the hint's line,
  a return told in the hint; "Not sure" as a key beside the count, a return with a chip and
  a count of its own), ranked by an independent reviewer. The fifth row won: "Not sure" is
  an answer, so it is with the answers, last in the reading and the keyboard's order and
  nearest the thumb. The link read as help and was a small target before the names; the key
  sat where "Next patient" is drawn next, so a second tap skipped the answer. Taken from
  the losers: the return said in a sentence beside the question, and second tries counted apart from
  the ten.
- *"Not sure"* is under the four names across the row, 44 px on a touch screen, with a dashed frame and no
  fill, so it is never taken for a condition. It is a miss with nothing said. The verdict
  is "Here is the answer.", with the one row "The answer" in gold: no "Your answer" row,
  no second picture and no second condition's sentences, as after a right answer.
- *A miss comes back once, after the ten*, in the order missed: "Second try 1 of 3" where
  the count was, and beside it "You missed this one before. This is another view."
  (phase 9: "Missed earlier this round. This is another view.")
  (the second sentence only where the condition changes more than one view; otherwise the
  second try is on the one view it changes). It stands beside the condition it was mistaken
  for, with the others drawn again under the question's own rules; after "Not sure" all
  three are drawn again. "Not sure" is offered again. A second try missed is told as any
  miss is and is not asked a third time, so a round is at most twenty questions.
- *The count of the ten never grows*: "Patient 8 of 10" stays "of 10" whatever was missed.
  The key after the tenth says "Next patient" while a second try is waiting, and "See my
  score" on the last question of all.
- *The score is the first asking's*: "7 of 10 right. 1 not sure." A second try answered
  right raises nothing. Each miss is three labelled lines: "It was", "You said" (a name, or
  "Not sure") and "Second try" ("Right" or "Missed again"; phase 9: "Waits for the next
  day you practise" for the last patient missed alone where the device keeps the miss,
  which then has no second try in the round).
- *The hint shares the count's line.* "Try all three views." is at the right of "Patient 3
  of 10", and the count and the hint come after the question and before the names in the
  page's order (the hint is also the question's description for a screen reader). That is
  the line the fifth answer needed: at 390 by 844 the words "Not sure" are above the fold
  for every first asking. A second try's sentence is longer and, on a phone, takes a line
  of its own under the count.
- *Each question, verdict and score starts the box from its top*, so on a small phone the
  key that moves on is drawn where an answer was. In the half second after an answer
  neither that key, a switch nor a row takes a press, and "Another round" takes none in the
  half second after "See my score": a second tap never skips a verdict or a score.
- *Leaving, and the score, put every switch back on*, whichever picture was shown and
  however the last answer was given.
- *Announcing a second try narrows the answer* to what was missed. That is meant: bringing
  back what the answer was, on a picture not seen before, is the practice.
- *Amended in phase 3's section:* "a round is ten patients" is ten and then each miss once
  more; "four options, one press" has a fifth answer that is not an option; the hint's
  words and place; "8 of 10 right." may be followed by the count of "not sure", and a miss
  has a third line.
- *Known limits*, each in the backlog:
  - The tenth patient missed, with no other miss, comes back at once.
  - With two names of three lines among a second try's options at 390 by 844, "Not sure" is
    a short scroll away.
  - A guess is still right one time in four: "Not sure" makes not guessing free, it does not
    make guessing cost.
  - Nothing of a round is kept, and nothing reaches the memory engine.

**Built 2026-12-23 (phase 3d): the centre is where the eye looks.** Held by
`tests/vision_logic.mjs` (rule 8) and `tests/vision_assert.mjs`. It closes the first known
limit of the third part and of the fourth part above, and amends their "middle of the
picture": for the tunnel, the centre's loss and the distortion, the middle is now the point
the view's eye is looking at.
- *Each view has one point* (`gazeOf` in `scene.ts`): the middle of the board's number, by
  day and at night, and the middle of "1 drop", the middle line of the label's three. The
  sources say "central vision", and central is about the eye, not the frame: a patch under
  the board with half the number still readable said that a loss of the centre spares what
  the patient is looking at.
- *Three concepts*, as nine pictures each from the real corridor: the frame's middle (as
  built), the number and the label's middle line, the number and the dose line. A fresh
  reviewer ranked the middle line first: it takes what the patient is trying to read, and
  it sits evenly on the label. The dose line slid the patch off the label's foot, cut the
  tunnel's "EYE DROPS" to a ghost, and picked a line no source picks.
- *The shapes are the same, moved whole.* No size, strength or grey changed. Dry AMD on the
  board now takes all of the number (it took 91% of it, measured as the share each red
  pixel had moved to the grey, and the rest could still be read); on the label the middle
  line is gone (it was 96% gone) and the two beside it are 94% and 84% gone, where the dose
  line was half left. The tunnel keeps the number whole and the label's three lines, all
  but the ends of the longest (it took 8% of the dose line). Wet AMD's wave is round the same point.
- *Glaucoma's "lost first" stays the frame's edge*, the same on all four sides. The curtain,
  the floaters and the flashes do not follow the point either: no sentence puts them at
  the centre.
- *One still moment.* The picture is the eye on one point. It does not say that the loss
  goes where the eye goes: a known limit below.
- *The drill's pictures change with it*: dry AMD, wet AMD, advanced glaucoma and retinitis
  pigmentosa are the same questions over the new pictures.
- *Known limits*, each in the backlog:
  - Nothing says the patch moves with the eye. A student could take the board for covered,
    not the centre of the patient's sight for lost. No source sentence in the ledger says
    it, so the frame cannot say it yet.
  - With the number gone whole, dry AMD's board is a grey block in the board's outline: by
    day it can read as a picture that did not load, at night as a screen switched off.
  - On the label the middle line goes without a trace: two lines are left, and nothing says
    there were three.
  - The tunnel on the label keeps every word, so it can read as a card on grey, not as a
    field that has closed.

**Built 2026-12-23 (phase 4): the drill remembers.** Held by `vision_drill_logic.mjs`
section 9 (`kept.ts`, and `round` and `queue` with an opening) and `vision_assert.mjs`
section 8 (the screen, with the page's clock moved a day on). It closes phase 3c's last
known limit, "nothing of a round is kept", and amends two of phase 3's lines, named below.
- *Chosen from three concepts* mocked on the real screen (the hint says "You missed this one
  yesterday." while it asks, as a second try's does; nothing while it asks, a sentence with
  the verdict, and a line on each miss of the score; the door says "Test me: 2 from
  yesterday" and the count "From yesterday 1 of 2"), ranked by an independent reviewer.
  Saying nothing while it asks won: with one or two conditions kept, "you missed this one"
  picks the answer out of the four names, and a right answer that lets a miss go has to be
  one I can trust. The count of its own broke "Patient 3 of 10" for patients who are among
  the ten, and read like "Second try 1 of 3", which is outside them. Taken from the losers:
  one sentence on the score in place of a line on every miss, and "Kept on this device".
- *What is kept.* A first asking missed, wrong or "Not sure", is kept on the device as the
  condition's id and the Singapore day, as soon as it is told: a round left half way
  remembers. Each answer is added to what the device holds when it is given, so two tabs
  do not write over each other. Nothing else is kept (phase 7: the view and the answer given are), and nothing leaves the device. The
  record carries a mark made from the student's id that does not hold it; another student's
  record on a shared phone opens nothing for me, and is written over by my own first answer (phase 8: it is kept beside mine).
- *What it does.* From another day on, every kept miss opens the round: the oldest first,
  then the others in the seed's order (phase 6: asked early, in no fixed place). They are among the ten, under the same rules as any
  question, and nothing on the screen says so while it asks: the count is "Patient 1 of
  10" and the hint is "Try all three views."
- *How a miss is let go.* A first asking got right on another day. Then, under "Right.",
  one sentence in the text's ink, read with the verdict, and only once it is off the device:
  "You missed this one yesterday. It no longer opens your round." (phase 6: "It no longer comes early in your round.") ("3 days ago" for an older one, "before" when the device's
  clock makes the day one that has not come.) A second try settles nothing, and nor does a
  right answer on the day of the miss: the night between is the practice. Missed again, it
  is kept with the new day, and the verdict adds nothing (the two rows have the room).
- *How long.* Until it is got right. A miss does not stop being one because a week went by,
  and the record can hold ten ids at most.
- *The score* gains one sentence under its heading, read with it: "Kept on this device: 2 to
  ask first, the next day you practise." (phase 6: "to ask early".) The number is what is on the device, not this
  round's misses, and the sentence is there only when the write was read back: a private
  window promises nothing.
- *Amended in phase 3's section:* "nothing is kept" on leaving and on the score is now
  "the misses are kept"; "a round is every offered condition, in an order a seed gives"
  is the kept misses first and the rest in the seed's order.
- *Known limits*, each in the backlog:
  - Place is a cue: a student who read "2 to ask first" yesterday knows the first two
    patients today are those two. Mixing them among the opening few would blunt it.
    (Done in phase 6, below.)
  - A kept miss opens on any view the condition changes and beside any three, not on
    another view than the one missed or beside what it was mistaken for: only the id and
    the day are kept. (Done in phase 7, below.)
  - At 320 by 568 the sentence under "Right." is a scroll away, as the answer's row is.
  - A second try's "You missed this one before." means earlier in this round; nothing
    says so now that a miss can also be an earlier day's. (Done in phase 9, below.)
  - The record is the device's: a student with two devices has two memories, and
    clearing the browser's storage clears it. Nothing reaches the memory engine.
  - Signing out does not clear it. On a shared phone the next student's first answer, right
    or wrong, erases the whole of the last student's record: one record a device.
  - The mark is a short hash of the id. It does not hold the id, and someone with the device
    and a list of ids could still find whose it is, beside which conditions they missed.

**Built 2026-12-23 (phase 5): a miss leads to its deck.** Held by `vision_cards_logic.mjs`
(`cards.ts`), `tests/content/test_vision_sources.py` (each cited card's `deck` in the ledger)
and `vision_assert.mjs` section 9 (the score, and the link followed to the stage).
- *Chosen from three concepts* mocked on the real screen (a fourth line on each miss, "Its
  cards: Glaucoma deck"; one shelf under the misses, a deck once with the misses it is for;
  a link in the plate's caption at the moment a wrong answer is told), ranked by an
  independent reviewer. The shelf won: it shows a deck once, so two conditions I mixed up
  are seen to sit in one deck; it has room for a line that says what the link does; and a
  screen reader meets one link a deck. A line on each miss repeated a deck and promised
  "its cards". The caption's link was below the fold and asked me to leave at patient 8 of
  10. Taken from the losers: the shelf is in the order missed, as the list above it is.
- *The ledger says where a card is.* A source quoted from the card bank carries `deck`, the
  key of the flashcards topic the card is in; a knowledge-base line carries none. The
  pytest holds each to the one topic whose card holds the quote and names the condition.
- *What a door is.* A deck of mine (one the server lists for my role) that a missed
  condition's sentences are quoted from. One link a deck, in the order missed; a condition
  with cards in two decks is under both. The link is the deck's name, underlined, 44 px
  tall; for a screen reader "Glaucoma, flashcard deck", described by the line under it,
  "You missed Glaucoma."
- *What it does.* It is a link to `/flashcards?topic=<key>`. The stage makes that deck
  tonight's, "By request", with the curtains shut. Nothing starts, and nothing is written to
  a schedule or anywhere else.
- *What it says, and does not.* Over the list, "Your notes on these are from" (the plate's
  heading is "Your notes say"). Under it, once: "Opens the deck in Flashcards. You start it
  yourself, and the cards it deals may not hold these sentences." A topic is a ladder of
  decks and Start plays one rung of it, so no number of cards and no "the cards on
  glaucoma" is promised.
- *A miss with no deck of mine* (advanced glaucoma's sentence is from a technician's deck)
  is named in one sentence after the list: "The sentences on Advanced glaucoma are not from
  any deck of yours." It is true of one condition or several, with one deck or two. With
  no door at all, that sentence stands alone, with no heading.
- *When there is nothing to show.* Ten right; no decks listed; the read of my decks failed
  or has not come: the score is as it was, and nothing is said. The door is an extra, not
  a promise. My decks are read when the screen opens, and the shelf is after the misses, so
  a late read moves nothing already read.
- *Not beside a verdict.* No deck is offered while a round is in play.
- *Known limits*, each in the backlog:
  - The shelf is under the misses, a scroll away at 390 by 844 with three misses and at
    320 by 568 with one. Nothing above the fold says it is there but the box's fade.
  - Back from the stage opens the explore screen, not the score left behind: the round is
    gone (its misses are kept, phase 4).
  - The link opens the topic, not the card: the rung played may hold none of the sentences.
  - The plate's "From your flashcards" is said to every student, and for a deck that is
    not mine it is not quite true. It could name the deck where it is mine.
  - The order is the order missed, not the deck that holds most misses first.
  - A name was written for a list: "You missed After dilating drops." has a capital in
    the middle of a sentence.

**Built 2026-12-23 (phase 6): place is less of a cue.** Held by `vision_drill_logic.mjs` section 9
(`round` with misses owed, over 400 seeds) and `vision_assert.mjs` section 8 (the screen a
day on, each kept patient found where the round has it). It closes phase 4's first known
limit and amends three of its lines, marked there. Nothing new is drawn, so there were no
concepts: two sentences change a word each.
- *What it does.* From another day on, the kept misses are asked early, not first: they and
  three patients never missed (`MIXED` in `drill.ts`) are the round's opening, and each
  kept miss takes a place in it that the seed gives. One kept miss is among the first four
  patients, two among the first five, seven or more anywhere in the ten. The patients never
  missed keep the seed's order around them, and with nothing kept the round is the round
  of its seed, as it always was.
- *Why three.* A student who read the count yesterday knows how many, and the names. With
  one kept, each of the first four patients is that one a time in four; with two, each of
  the first five is one of them two times in five. More than three would blunt it further
  and, with one or two kept, put a kept miss past the middle of the round, where a round
  left half way never asks it (with three kept it can already be the sixth patient). Early
  is the point of keeping; first was the cue.
- *The oldest is not first.* The order the misses were made in is not the order asked: the
  older of two is before the newer about half the time.
- *The words.* The score: "Kept on this device: 2 to ask early, the next day you practise."
  Under "Right.": "You missed this one yesterday. It no longer comes early in your round."
  Nothing while it asks, as before.
- *Known limits*, each in the backlog:
  - It is blunted, not gone: with one kept, a patient among the first four is it one time
    in four, where any patient would be one in ten.
  - A round left early may not have reached a kept miss: with one kept, a round left after
    three patients has missed it one time in four. With five or more kept the opening is
    most of the round.
  - "Early" is not counted out for the student: the score does not say "among the first
    five".

**Built 2026-12-23 (phase 7): a kept miss comes back as a second try does.** Held by
`vision_drill_logic.mjs` rule 10 (`round` asked from records, over 400 seeds, and what
`kept.ts` reads and writes) and `vision_assert.mjs` section 8 (the record on the device,
and the screen a day on). It closes phase 4's second known limit and amends one of its
lines, marked there. Nothing new is drawn and no word changes, so there were no concepts.
- *What is kept.* With the condition's id and the day: the id of the view the first asking
  was on, and the id of the condition answered. "Not sure" said nothing, and keeps no
  answer. Missed again on another day, the record is that day's: its view and its answer.
- *What it does.* A day on, a kept miss opens on another view than the one it was missed
  on, where the condition changes more than one (presbyopia changes the label alone, and
  opens there again), and the condition it was mistaken for is one of the three beside it.
  That is the rule a second try has had since phase 3c: getting it right then is knowing
  the condition, not the picture it was last seen in, and it is told apart from the one it
  was taken for. Where it comes in the round is phase 6's and does not change.
- *An old record.* One written before this has an id and a day. It is read as it was, and
  asked as it was: on any view the condition changes, beside any three. Nothing is
  rewritten until it is answered.
- *What cannot be used is as nothing kept.* A view the screen does not have or the
  condition leaves clear, and an answer that is the condition itself, is never asked, or
  is alike to it (it could not have been an option): the miss is still asked, without it.
- *Still nothing while it asks.* Four names and a view, as any patient has. The answer
  once given is among them every time it was said, and that is a cue to a student who
  remembers saying it. A second try gives the same cue and says it is one; this one is
  silent, and it adds to phase 6's place. Measured over 6,000 rounds with one miss kept:
  among the first four patients, one that lists the answer once given as a wrong option is
  the kept miss 53 times in 100 (28 with only the id kept; place alone is 25).
- *Known limits*, each in the backlog:
  - One view is kept, the last first asking's. Missed on the board, then a day on at
    night, the third day may open on the board again (short sight changes two views, and
    always does).
  - The second try of the day of the miss is not kept: a day on may open on the view the
    second try was on (short sight always does).
  - The cue above: the answer once given is always among the four.
  - A miss said again as "Not sure" keeps no answer: the one from before is dropped.
  - Someone holding the device can now read what was answered and on which view, beside
    which conditions were missed (phase 4's limit on the mark, wider).
  - What cannot be used is still read and kept until the next answer to that patient: "as
    nothing kept" is true of the asking, not of the device.
  - The answer kept is one condition. Taken for two different conditions on two days,
    only the later stands beside it.

**Built 2026-12-23 (phase 8): a record a student, not one a device.** Held by
`vision_drill_logic.mjs` rule 11 (`put` and `readKept` in `kept.ts`) and `vision_assert.mjs`
section 8 (three students taking turns on one phone). It closes the first limit phase 4's
reviews left, and amends one of phase 4's lines, marked there. Nothing new is drawn and no
word changes, so there were no concepts.
- *What it was.* The device held one record. On a shared phone the next student's first
  answer, right or wrong, wrote their record over the last student's: the misses a student
  was promised "to ask early" were gone the next time they practised.
- *What is kept now.* My record as it was (my mark and my misses), and beside it, under
  `others`, each other student's mark and misses as they were read. An answer writes mine
  and carries theirs as read (see "what is carried"). With nobody else on the device the
  record is exactly the one phases 4 and 7 wrote.
- *Whose is whose.* The mark phase 4 made: the same for one student every time, and not
  their id. I read the first record with my mark, the record's own before one beside it.
- *How many.* Eight students' misses a device, the one who answered last first. When a
  ninth student misses, the one who answered longest ago goes. A phone passed round a study
  group or a family is a handful of students; a cap keeps a clinic's shared tablet from
  growing a record for everyone who ever tried one round. A student with nothing kept takes
  no place: not beside the record, and not as its own (the reviewer's must-fix: an answer
  got right by a ninth student pushed a waiting student out). No more than nine records
  are read, so a device filled by hand costs no time.
- *What is carried is what can be read.* A mark of the shape `whoOf` makes, and misses of
  the conditions the drill asks, each an id, a day, a view and an answer. Anything else on
  the device is dropped at the next answer, by any student, as it always was for my own
  record: a build that asked fewer conditions would cut every student's record so.
- *An old record* (one student, no `others`) is read as it was. The next student's answer
  moves it beside theirs.
- *Nothing on screen changes.* "Kept on this device: 2 to ask early" counts my misses, as
  before. Nothing says another student's are there.
- *Known limits*, each in the backlog:
  - Someone holding the device can read up to eight students' misses, each under a mark
    (phases 4 and 7's limit, eight times wider), and now the order they last practised in
    and, by the days, roughly when. The mark is 32 bits: if ids have a fixed form it can
    be worked back to an id with no list at all.
  - Nothing ages out. Before this the next student's answer wiped a record; now it stays
    until eight later students with misses push it out, which on a phone lent once is
    never. Each miss has its day, so a cut-off needs no new field.
  - A student beside the record who opens a round and leaves without answering keeps
    their old place in the order: it is the order answered, not the order seen.
  - Signing out leaves the record where it is. That is the point on a shared phone, and it
    means a student cannot take their misses off a device they will not use again.
  - A tab still running the build from before this writes the one-student record, and
    drops the others; a student beside the record who answers there loses their own
    earlier misses too. It lasts as long as the old tab does, and a build rolled back
    does it for everyone.
  - The ninth student pushes out the one who answered longest ago, however many misses
    that student had waiting, and nothing tells either of them.
  - The cap is a number I chose. Nothing measured says eight.

**Built 2026-12-23 (phase 9): a second try says which miss it means, and where the miss is
kept it never follows its own answer.** Held by `vision_drill_logic.mjs` rule 12 (`queue`'s `waits` in `drill.ts`)
and `vision_assert.mjs` section 8 (the last patient missed alone, on a device that keeps it
and on one that cannot). It closes phase 3c's first limit and one of phase 4's, and amends
two of phase 3c's lines, marked there. One sentence changes and one row gains a value;
nothing new is drawn, so there were no concepts.
- *The sentence.* A second try's line is "Missed earlier this round." (then "This is
  another view." where it is). Since phase 4 "before" could also be read as an earlier
  day, and a miss of an earlier day is never announced while it asks.
  - *Changed later the same day (the line's fit).* It was first built as "You missed this
    one earlier in this round." At 390 by 844 that is two lines with the other view said,
    and with one row of three-line names the lower edge of "Not sure" was 17 px under the
    fold (measured on a served build). The shorter line says the same and is one line
    there, 51 px narrower than its row: it gives the answers their 18 px back, and the
    harness holds it to one line and 5 px or more narrower than the row. At 320 px it is
    still two lines. This is the criterion phase 3c set: the fifth answer keeps the line it needs.
- *What it was.* The tenth patient missed, with no other miss, came back as the very next
  question: the answer and its picture had just been on screen, so the second try asked
  what the last ten seconds showed, and its "Right" stood in the score beside the miss.
- *What happens now.* When the tenth patient is the round's only miss and the device holds
  the miss (the write was read back), the round ends at the ten. The key under the verdict
  says "See my score". The next day's round asks it early, on another view and beside what
  it was taken for, as phases 6 and 7 ask any kept miss.
- *What the score says.* "9 of 10 right." and "Kept on this device: 1 to ask early, the
  next day you practise.", as before. The miss's third line is "Second try: Waits for the
  next day you practise", in the kept line's own words, and not "Missed again": there was
  no second try to miss. ("Waits for", because the reviewer read the bare "The next day you
  practise" as an instruction, or as a second try that had happened.)
- *Only where it is kept.* Where the write fails or is not read back (a full disk, storage
  switched off, a session that ended mid-round) no next day would ask it: there the tenth
  patient comes back at once, as it always did. The round decides from this answer's own
  write, read back, at the tenth answer and not again.
- *Only the last, and only alone.* With any other miss the second tries come in the order
  missed, so the tenth's is after another's and at least one question lies between. The
  ninth missed alone comes back after the tenth patient. Both are as they were.
- *Known limits*, each in the backlog:
  - One question between is not much: the ninth patient missed alone is asked again one
    patient later, and with two misses at nine and ten the tenth's second try follows the
    ninth's. I drew the line at "none between", which is the case that tests nothing.
  - The wait is decided at the tenth answer. If the record is cleared afterwards (another
    tab, the browser's storage), the miss is asked nowhere, and the score still says
    "Kept on this device: 1" and "Waits for the next day you practise": both are what the
    tenth answer wrote, not the device read again.
  - A private window takes the write and forgets it when it closes: there the miss waits
    for a day that window never sees (phase 4's limit, which this phase leans on).
  - The round's day is the day it began. A tenth patient missed after midnight is kept as
    yesterday's, so "Another round" asks it early at once.
  - "The next day you practise" is on this device: a student who practises tomorrow on
    another device is not asked it.
  - A round of nine right and the tenth missed now ends without the second try's small
    repair. "Another round" on the day of the miss asks it where any patient is asked.

## A day in the clinic (`/cases/day`), "The day sheet" (`solo`) — LOCKED on `solo` 2026-12-24
This lock is Claude's, on the `solo` branch only. It was chosen from three concepts mocked on
real questions from the engine (the patient in the chair with a clipboard; the appointment
sheet with the question on a rail; a dark LED queue board with a countdown ring) and
critiqued by an independent reviewer, who read 52 questions under the mocks' words. The
reviewer found none of the three fit to lock as drawn: the wording all three shared was
false for 45% of questions. It ranked the sheet first and asked for a merge, which I then
mocked and measured. This is the brief for that merge. No screen is built yet.

*Amended 2026-12-24, after the engine was measured against a student who remembers verdicts
(backlog item 6, phase 2c-iii): the day is eight patients with one question each, not four
with four. Everything below is written to that. What changed and why is under criterion 7
and "Dropped"; what the change has not yet had drawn is under "The flow".*

*Amended again 2026-12-24 (phase 2c-v): the day is practice and its score is not kept.
That was only out of scope; it is now criterion 11, and "Known and left" says why.*

*Amended 2026-12-25 (phase 2e): the steps missed are kept on the device and asked again
another day. "Built (phase 2e)" at the end of this lock has the rules and the words.*

*Amended 2026-12-25 (phase 3): the summary shows each miss in its place in the checklist,
and never quotes a case. "Built (phase 3)" at the end of this lock has it; it amends "The
engine is the law" and "The summary" for the summary alone, and criterion 9's last step.*

*Amended 2026-12-24 (phase 2d), with the screen built: "As built" at the end of this lock
lists every place the screen departs from the words below, and why. Where the two differ,
"As built" is the lock. The screen is `components/clinic/DayScreen.tsx`, its words
`components/clinic/words.ts`, and `tests/clinic_words_logic.mjs` and
`tests/clinic_day_assert.mjs` hold them.*

**Job.** Run a practice clinic: eight booked patients on eight different procedures, one
question each about the order of that patient's procedure, against a clinic clock. I see what a wrong or slow answer costs
the patients booked behind, and I leave knowing which steps I put in the wrong place.

**The engine is the law.** `frontend/src/components/clinic/day.ts` plans the day, keeps the
clock and scores it; `asks.json` is the ledger of what may be asked. The screen prints a
step's own sentence, whole, and adds only frame words about order. It prints one step from
before the step asked (`Facing.after`) and never reads `patient.steps` for another. It says
nothing about why a step matters: the checklists do not.

**What it is.** A light screen in the waiting hall's colours, entered from the waiting room.
Three views, one at a time on a phone:
- **The sheet**: the day as an appointment page. A row a patient: the booked time, the name,
  the procedure and its minutes, and one state in words ("Booked.", "Due now.", "Waiting 6
  min.", "Next in. Called 6 min late.", and once answered what the answer was and what it
  cost: "Right.", "Right, slow · 15 min over", "Not yet due · 15 min over", "Done already ·
  15 min over", "Not sure · 15 min over"). It opens the day and is the summary's middle.
  Its one gold key is OPEN THE CLINIC.
- **The question**: a status strip pinned on top, at most 56 px: the clinic time, "6 min
  late" or "on time", "1 waiting" or "nobody waiting", "Patient 2 of 8", and the time bar.
  Under it one box that scrolls: the patient's name, age and procedure, with the booked
  time and "Called 6 min late." where they were; the state line; the heading; three
  options; "Not sure". Nothing is pinned at the foot.
- **The verdict** takes the question's place, never under it: a heading, one sentence of
  reason, one of cost, then the steps shown (the three options and the done step) as one
  list in the checklist's order with their step numbers and a tag in words each. The gold
  key, CALL THE NEXT PATIENT, is pinned at the foot ("Close the clinic" after the last).
  The numbers and the tags stay: with one question a patient and eight procedures a day,
  what a verdict prints of a procedure is not asked about again that day (criterion 7).
- **The flow** *(amended, not yet drawn)*. With four questions a patient the sheet came back
  between patients. With one it would come back after every answer and double the presses,
  so on a phone the verdict's key goes straight to the next patient's question, the strip
  carries what the sheet would have said, and a press on the strip opens the sheet. This is
  mine and unmocked: the phase that builds the screen mocks it against the sheet coming
  back every time, and gives both to its critic.
- From 900 px wide the sheet stays beside the question, and the current row is marked.

**The words are fixed, by the question's form.** Read over every form before any is changed.
- *The state line is always there.* With a step named: "Done." and the step's sentence
  beside a tick, then "Other steps may lie between." With none named: "Nothing is done
  yet." when the step asked is the checklist's first, else "Partway through the checklist."
  An empty place there reads as "nothing has been done".
- *The heading.* No "done" option among the three: "None of these three is done yet. Which
  comes first?" Any "done" option: "Which of these is still to do, and comes first?" The
  first is needed because without it a student cannot tell whether an option is done; the
  second because "still to do" over a done step is false.
- *Never* "next", "just done", "first to do" or "comes next". The step named is a fact and
  not the step before: 2.95 steps lie between on average. The right answer is "first of
  these three".
- *The verdict.* "Right: first of these three." / "Not yet due." with "Step 9 comes before
  step 11." / "Done already." with "Step 1 comes before step 7, which is done." / "Not
  sure." with "Step 9 is the first of these three." The numbers are the list's, on screen.
  Under the list's title: "Other steps may lie between them."
- *The cost.* "The clinic clock moves 15 min." / "Wrong answer: the clinic clock moves 30
  min." / "Slow: the clinic clock moves 30 min." A question is worth its patient's whole
  visit, and a wrong, unsure or slow answer costs the visit's minutes again. It is the
  game's rule and is said as one, never as "the procedure is done again".
- *"Critical step missed"*, said in the verdict when it happens, on the sheet's row and in
  the summary. Never "not safe" beside a patient's name: the checklist marks a step
  critical, and the station grades steps performed, not their order. Whether a step is
  critical is not shown before the answer.
- *"Due now."* under one minute of waiting. Clinic time is always minutes ("09:27", "6 min");
  real seconds are never printed.

**Time.** A question's allowance grows with what there is to read: `clamp(5 × ceil((10 +
0.4 × words) / 5), 30, 120)` real seconds, where `words` counts the done step and the three
options. A flat 30 s cannot be read in at 200 words a minute for 17% of questions. The clock
starts when the question is drawn and stops while the tab is hidden. It is a bar that
drains, with no numbers; "10 seconds left" is said once, as text and politely to a screen
reader. A slow answer costs clinic time and never a critical step. The sheet offers "Timed"
and "No timer" before the day opens, remembered on the device; the summary says which.

**"Not sure" costs the time and never the patient.** It moves the clock as a wrong answer
does, it is never a critical step missed, and the verdict and the summary show it as "Not
sure", not as a wrong answer. A guess at a critical step risks the patient; asking does not.
That is the game's rule, and what makes not guessing worth choosing.

**The summary.** The strip is no longer live: "Practice day · timed" or "· no timer". One
sentence for the day ("The clinic closed 12 minutes late." or "on time"); right out of 8;
critical steps missed as a count with the patients named; the minutes over, split into
wrong answers, "Not sure" and slow ones (`Summary.lost`); the sheet with every row filled; then every miss in full: the
procedure, the done step, the first of the three, what I chose and whether it was not yet
due, done already or "Not sure". A count on a heading equals the rows under it. One gold
key, "Another day". A link from a miss to its deck or its case is a later phase.

**The door.** A secondary key in the waiting room, never gold: CALL IN stays that screen's
one primary key and its criterion 1 stands. Where it goes is mocked on the live page in the
phase that builds it. The Patients tab stays lit on `/cases/day`.

**Floors, from the foundation.** Text on solid plates. State is never colour alone: every
tag is a mark and a word. Options are buttons; keys 1, 2 and 3 choose, and 0 or N is "Not
sure". In reading order: the patient, the state line, the heading, the options, then the
strip. After an answer the focus is on the verdict's heading, then NEXT. Under reduced
motion the bar moves in steps and a row's time changes with no slide. 44 px targets on a
coarse pointer. No new dependency, no generated art, no request while a day is played.

**Acceptance criteria.**
1. Every sentence on screen that is not a step's own `action` is one of the frame strings
   above; a logic test holds the heading, the state line and the verdict to the question's
   form over every question of 200 days.
2. No step from before the step asked is on screen but `after`, in the question or the
   verdict (the "done" options aside).
3. The strip is 56 px or less. NEXT is on screen without a scroll at 390x700 and 320x568
   for every question of 30 days; at 390x844 nine questions in ten need no scroll (the mock:
   442 of 480), and at 390x700 at least 250 px of options are in view at rest.
4. No sideways overflow at 320 px; a step's sentence is never cut or clamped.
5. The allowance is the rule above for every question, the clock does not run in a hidden
   tab, and "No timer" plans the day with no allowance.
6. "Not sure" on a critical step leaves the patient with no critical step missed.
7. *Rewritten 2026-12-24.* What a verdict prints of a procedure is not asked about again
   that day: a patient is asked one question, and a day's patients are on different
   procedures (the engine's `pickPatients`; the screen books no day another way, and plans
   it from the same seed). The logic test holds what
   that buys over 4,000 days: a student who knows no eye care and remembers every verdict
   of the day is right 33% to 34% of the time whatever they go by (whether a sentence was
   met, what it was, its number), and under 40% at every place in the day. Chance is 33%.
   *How it got here.* First this read "no question shows three options all shown in that
   patient's earlier verdicts". Keeping the answers out of sight made the one unseen option
   right 92 times in 100; taking fresh wrong options first evened "shown" against "fresh"
   only when pooled. Then the whole of it was measured: with four questions a patient, in
   checklist order, a student going by remembered numbers was right on 68% of a patient's
   later questions and 96% of the fourth. A verdict with no numbers left 61%, one that
   named only the first of the three and the step chosen 58%, questions out of checklist
   order 54% to 71%, two questions a patient 48% to 50%. Two questions that share no step
   would have closed it, and 2 of the 21 checklists have no such pair and 6 more have
   three or fewer. One question a patient closes it on every checklist and keeps the
   verdict whole.
8. The summary's counts equal `summary(state)`, and it lists every miss.
9. Keyboard only, start to summary; a screen-reader pass gives the state line before the
   options and the verdict's reason without the list.
10. The craft gate passes on the route at all four sizes; a `clinic_day_assert` harness
    holds 2 to 6, 8 and 11 against a pinned seed. *(Met 2026-12-24: it holds 9 too, and
    the fold over every question of 30 days at 390x844, 390x700 and 320x568.)*
11. *Added 2026-12-24.* No score outlives the day. The screen sends no result anywhere,
    shows none to staff, pays no Lumens for answers, feeds no streak or League, and sets
    no day beside another day or another student. The sheet before the day opens and the
    summary say "Practice day". The device keeps the timer choice. It may also keep which
    steps were missed, to bring them back or lead to their deck in a later phase: a miss
    on a fair question is worth keeping where a hit is not. It keeps no count and no
    score. `clinic_day_assert` holds it: no request from the day opening to "Another
    day", and storage the same before and after but for the timer choice and the missed
    steps (kept since phase 2e: a procedure, a step and a day each, and nothing else). A
    kept score needs this lock amended first.

**What the engine owed this lock, before the screen** (criteria 5 and 6), paid on
2026-12-24 with phase 2c: `Decision.allowance` and `allowanceFor`, with `planDay(…, timed)`;
and "Not sure" apart from a wrong answer in `summary` (`unsure`, `lost`) and never in
`missedCritical`. The clock that stops in a hidden tab is the screen's. Criterion 7 was
paid with phase 2c-iii: `PATIENTS` is 8, a patient has one `Decision`, and `pickPatients`
draws the procedure before the case.

**Dropped, with why.** Four questions a patient (criterion 7: what one verdict printed
answered the next question, and no wording of the verdict stopped it). The patient's drawing (it taught nothing and cost the fold). The dark
board (130 words read badly on dark, and its red and green carried state alone). The
countdown ring and "0:19" (a second clock beside the clinic's, and pressure a tired reader
does not need). The full sheet above a question on a phone (250 px: 54% of questions needed
a scroll, against 8% without it).

**Known and left**, from the reviews of that change and of phase 2c-iv, and from phase
2c-v, which played the last three in the logic test and tried four other ways of setting
the questions against them (the engine's header and the test have the numbers). None came
near chance. A right answer cannot tell a student who knows the order from one who
remembers the key, and that is why criterion 11 stands.
- Sentences two procedures share ("Perform hand hygiene.") can be met twice in a day: about one
  question in ten, where memory is right about 38 times in 100. Mostly knowledge that
  carries.
- The right answer is less often the shortest of the three: by length alone, 40 in 100.
- Over many days, remembering only how often each sentence was the answer reaches 46 in 100
  by day 30. That was two memories spoiling each other. Kept apart for questions with and
  without a step named, which the screen shows, it reaches 72 in 100: 95 where no step is
  named and 63 where one is.
- Remembering which sentence was the answer beside each step named: 81 in 100 by day 30.
  That is an answer key filling up: nearly always right where the pair has been met before.
- A question comes out one of four ways: no step named and the answer the first of the
  three in the checklist's order (30 in 100); a step named and the answer the first (26),
  the middle (25) or the last (19). A word list written blind is right 43 times in 100
  where no step is named. One fitted to the other twenty checklists, by a student who has
  never played: 88 there, 68 where a step is named, 74 overall. Much of that is what the
  procedures share (some sentences word for word), which the training is meant to carry.
- The screen never shows a step's category, or that it is critical, before the answer: a
  student who has learnt which categories come first is right about 60 times in 100.
- A wrong answer now costs the patient's whole visit again, up to 20 minutes, and a pure
  guesser ends 74 minutes over a 111-minute day. It is a scoring rule and is said as one.
  Whether it should be a flat cost is the screen phase's to try on a student's eye.

**Out of scope.** Lumens for answers, a stored score and the League (criterion 11), Iris, who is called first (phase 1c),
anything quoted from a case's notes ("Built (phase 3)" says why).

**As built (2026-12-24, phase 2d).** The flow and the door were mocked on the built screen
and read by an independent critic; the build was then read by an independent reviewer. What
changed from the words above, each with its reason:
- *The flow is the verdict's key straight to the next patient.* Against the sheet coming
  back every time, the critic found the same gold key in the same place on two views in a
  row (a tired student taps through the sheet) and one more press a patient. What the
  sheet showed that the direct flow did not, the cost landing on the patients behind, is
  now on the strip: over a question "late" is how late this patient was called, and over
  the verdict it is how late the clinic now runs. On a phone the strip has a key, "The day
  sheet" / "Back to the patient"; the question's clock runs while the sheet is over it.
- *The door is a white plate on the waiting room's wall*, "A day in the clinic · a practice
  day" with a chevron: a link, quieter than any key. A sign on the rod read as one more
  clinic filter, and a blue key beside the search competed with CALL IN and cut the
  search's placeholder. On a phone the plate takes the row the hall's first label peeked
  into; the hall is one scroll down, as it was.
- *"Earlier steps may be done."* for "Partway through the checklist." Read over the 26
  questions that have no step named and are not the checklist's first, the old line said
  steps were done that the ledger would not call done (a wipe that may come before the
  patient is called; a first step that is no act).
- *The verdict's heading is what the answer was* ("Right.", "Not yet due.", "Done already.",
  "Not sure.") *and the reason is by the form.* "Right: first of these three." was false
  for the 43 questions in 100 that show a done option: the done option comes before the
  answer. No option done: "Step 9 is the first of these three." One done and one not yet:
  "Step 4 is done, and step 9 comes before step 11." Two done: "Steps 4 and 8 are done. Step
  17 is the one still to do." A right answer and "Not sure" are both told it.
- *The cost names both numbers*: "Wrong answer: the clinic clock moves 30 min, 15 min
  over." The verdict's 30 beside the row's "15 min over" read as a contradiction. New
  forms the lock had not written: "Not sure: …", "Wrong answer, and slow: …", "Not sure,
  and slow: …", and a row's "Not yet due, slow · 30 min over".
- *"In the chair."* (and "Called 6 min late.") for "Next in.": with the direct flow the
  sheet is only ever seen with a patient's question up.
- *The list's tags are "Done", "Still to do, first" and "Not yet due"*, each with a mark,
  and "Your answer" with a tick or a cross. "Done" is ink and not green: beside "Your
  answer" green read as "your answer: correct". "First still to do", the first build's
  tag, was one word from the banned "first to do". Once answered, the step asked carries
  "Critical step" where the checklist marks it so, so that "Critical step missed." names
  its step; on a right answer too, and never before the answer.
- *"Practice day" and "No score is kept."* on the sheet ("Nothing here is scored or kept"
  was contradicted by the summary's "2 of 8 right"), with one sentence of the rules.
  The summary's headings: "N of M right.", "Minutes over: …", "N steps out of place", and
  for each miss "Still to do, first of the three" and "You chose: …".
- *A day has as many patients as the student has procedures unlocked, eight at most*, so
  criterion 7 holds for every student: a new OA student has seven procedures and a new OT
  student four. The pool is `GET /api/cases/day`, which gives what the case routes give
  (the role pool and the tier gate). A pool with nobody says "No patient can be booked
  yet." and offers the waiting room; a pool that cannot be read is an error.
- *On a phone the shell's HUD is not drawn* (the day pays no Lumens and feeds no streak,
  and a streak countdown over a practice day read as pressure), *and the number keys'
  hints are hidden* ("1, 2, 3" beside a question about order read as the order). The step
  named as done is set a size down there, whole.
- *"10 seconds left" is on screen from ten seconds to seven.* It is the one place real
  seconds are printed. Past the allowance the bar is empty and nothing more is said.
- *A pointer's press counts once a view has been up a quarter of a second.* A view's key
  sits where the last view's did, and the second tap of a double tap closed the summary
  before it was read.
- *The day's name* is the date in Singapore, a mark of the student and how many days have
  been played since the screen opened: the same first day after a reload, another with
  "Another day". `?seed=` pins one. Nothing of it is stored.
- *The strip is in a darker teal than the wall, the sheet is paper.* The time bar is 6 px.

**Known and left from the build**, for the next phase (the backlog has each):
- On the smallest phone (320x568) a question with a long step named shows its heading and
  the first option at rest, and the rest by a scroll; the sheet's rows end at the fold
  with no cue that it scrolls.
- The door's plate hides the hall's first label on a phone until a scroll.
- A wrong answer still costs the whole visit again; a flat cost is untried.

**Built (phase 2e, 2026-12-25): a step missed is asked again another day.** Criterion 11
allowed it; this is how. The rules are `components/clinic/kept.ts`, held by
`tests/clinic_kept_logic.mjs`; the words are in `words.ts`; `clinic_day_assert` section 7
plays it. An independent reviewer read the build, and what it found is in here.
- *What is kept.* For a step answered wrong or "Not sure": the procedure's name, the step's
  number and the day in Singapore on which the answer was pressed. Nothing else: no count
  of how often, no result of a day. It is on the device alone, in a record with a mark of
  the student, a record a student and eight at most (past that, the record that changed
  longest ago goes), as the vision drill keeps its misses. The mark is made from the
  student's id and can be made again by anyone who has the id: it keeps the id out of the
  record and is no secret. A slow right answer is not a miss.
- *When it comes back.* From another day on. Where the pool has the procedure it is booked,
  in place of the last procedure the seed drew that is not owed, and that patient is asked
  that step. One a procedure a day, the oldest first; a second step owed on the same
  procedure waits. A right answer on another day lets it go. Any other keeps it, with the
  new day. A right answer on the day of the miss ("Another day", the same evening) settles
  nothing: the night between is the practice.
- *Half a day at most.* Four of eight questions are asked again (`mostBack`: half the
  day's patients, and one where the day has one). With no bound a student who said "Not
  sure" every time met the same eight steps every day, eight of 132 in sixty days, and one
  who guessed met a question asked again two times in three. With it the first meets more
  than a hundred steps in sixty days, and what is owed past four waits, oldest first. For
  that student the wait can be weeks: the words say "another day" and never "tomorrow".
- *How it is asked.* As any question on that step: its setting drawn by the engine's
  chances, the options in any order. In a day whose patients the seed booked anyway, every
  other patient is asked what the seed alone would ask. Where a procedure is brought in,
  the day's order is drawn again, so the patient's place says nothing (and the other
  patients' questions are then another draw).
- *What is said, and when.* On every sheet, before anything is written: "A step you miss
  is kept on this device, to be asked again another day." Before the answer, nothing marks
  a question: a mark would point at the step that is the answer. The sheet says only that
  the day has such questions: "One of today's questions is a step you missed on an earlier
  day." or "Some of today's questions are steps you missed on an earlier day.", and never
  a count past one. After the answer, under the cost: "You missed this step yesterday."
  (or "3 days ago", or "on an earlier day"), then "Right this time: it is no longer kept."
  or "It stays kept, to be asked again another day." The second sentence is said only once
  the device has been read back and holds what the sentence says: the step after an answer
  that was not right, and no longer the step after a right one. Under the summary's misses,
  where the device holds every one of them: "These steps are kept on this device, to be
  asked again another day." Not "it will not be brought back": the day may draw the step
  by chance, and a new miss keeps it again.
- *What it gives away*, played in the logic test over sixty days, one run each. A student
  who remembers nothing is right on a question asked again about as often as chance. One
  who knows no order and remembers every sentence that was ever an answer they missed is
  right a little over half the time: about four such questions in five show a second
  sentence of that kind, and only the order tells them apart. One who remembers exactly
  which step is still owed is right every time. That is the practice, and the day's score
  is not kept. A student who remembers which procedure they missed can also tell from the
  sheet which patient will ask it.
- *Left.* A key that forgets what is kept came with phase 2f, below. A
  step whose sentence has since changed, or whose procedure has left the pool, stays on the
  device unasked, and is asked when it can be again: phase 2g, below, decided that it is
  never dropped. A student who plays daily and never misses writes nothing, and their
  empty place is no place: nothing is lost by it. A link from a miss to its deck is still
  a later phase.

**Built (phase 2f, 2026-12-25): a key that forgets what is kept.** Three concepts were
mocked on the built sheet (a quiet key under the header's sentence, asked again in place; a
link at the sentence's end that forgets at one press, with Undo; a section under the
patients) and read by an independent critic, who chose the third with the first's question.
The words are in `words.ts`, the rule is `forget` in `kept.ts`, and `clinic_day_assert`
section 8 plays it.
- *Where.* A section under the sheet's last row, before the day opens: the heading "Kept
  on this device", "Steps you missed, to be asked again another day." and one plain
  outlined key, "Forget my missed steps". It is drawn only where the device holds a step
  for this student. Under the rows it costs the fold nothing (in the header it added a
  line where the header is already longest), a thumb scrolling the page does not cross it,
  and it is far from the gold key. It is never gold and never red.
- *Never which, never how many.* A step or a procedure named there would be the answer to
  one of today's questions.
- *Asked once more, in place.* "Forget the steps kept for you on this device?", and where
  today's day asks a kept step, "Today will be planned again without them." Two keys:
  "Keep them" comes up at the resting key's place, as wide as it, and takes the focus;
  "Forget them" is beside it or under it, so no point of the resting key is over it. A
  second Enter keeps. A pointer's press on either waits a quarter of a second, as on a new
  view, and "Forget them" never counts the second click of one gesture, however slow (the
  first build let a double click half a second apart forget: the reviewer found it).
  Opening the clinic with the question up keeps them.
- *What goes.* This student's record, the mark with it. Every other student's record is
  as it was, the first of them at the head; where there is none, the device's entry
  itself is removed.
- *What is said after.* Only once the device has been read back and holds no step of the
  student's: "Forgotten. No step of yours is kept on this device.", with "Today was
  planned again without them." where it was. The sentence takes the focus and stays under
  its heading until the clinic opens; the sheet above it is the seed's own day. Where the
  device did not take the change, or cannot be read: "This device could not forget them.
  Your missed steps may still be kept.", as an alert, with the key there to try again.
- *Dropped, with why.* Undo: "forgotten" over a copy still held is false, and on a shared
  phone the next student could press it. A dialog, a toast, a count, a pointer to the
  section from the header.

**Built (phase 2g, 2026-12-25): nothing kept leaves no mark, and nothing kept is dropped.**
No new word and nothing new on screen.
- *No mark with nothing under it.* When a student's last owed step is let go, the device is
  written as the key that forgets writes it (`put` with nothing kept is `forget`): their
  record and mark go, the next student's record is at the head, and where nobody else has
  a miss the entry itself is removed. "It is no longer kept" is still said only after the
  device is read back, so a device that will not remove its entry is not said to have.
- *A kept step is never dropped for being unaskable today.* I built that rule first (drop
  a step the checklist in hand is no longer asked, at the student's next answer) and the
  reviewer broke it. A sentence that was edited is asked again once the ledger reads the
  new one, and a question needs fair neighbours: a full stop added to one sentence
  un-asks 35 other, unedited steps over 354 such edits, on 9 of 19 checklists. A stale
  page or a ledger a deploy behind would have deleted misses that were owed. So such a
  step waits on the device, as a step whose procedure is not in today's pool does, and
  "to be asked again another day" is true of it when its day comes. The key that forgets
  is the way to be rid of one. Hiding that sentence where nothing held can be asked today
  was tried with it and dropped too: without the sentence the question's keys came up 28
  to 47 px lower than the resting key, and a double tap went through to the gold key.
- Held by `clinic_kept_logic.mjs` (sections 4 and 9) and `clinic_day_assert` section 9.

**Built (phase 3, 2026-12-25): each miss in its place in the checklist.** The backlog had
this as "a debrief that explains every miss from the case's own notes". It is not built
from the case, and that is a decision: a case's `management`, `diagnosis`, `rubric` and the
marking keys under `investigations` are the graded station's answer key, which the server
never sends a student (`tools/cases/patient_view.py`, and the pool's own docstring), and
the patient's side of a case is what a student earns by asking in that station. The
checklists give no reason for a step either. So the debrief says where, never why, and
prints only the checklist's own sentences, which a student may read in full at the station.
- *What it is.* On the summary a miss's card is the procedure, "You chose: Not yet due" (or
  "Done already", or "Not sure"), and under the heading "Steps 4 to 17 of the checklist, in
  its order" every row of the checklist from the first step the question showed to the
  last. This amends "The engine is the law" for the summary alone: there, and only through
  `stretch` in `words.ts`, the screen reads `patient.steps`. The question and the verdict
  still print one step from before the step asked and no other (criterion 2 stands).
- *The marked rows* are the question's three options and the step it named, with a tag
  each: "Named as done" (the step the question named; an option that was done is "Done", so
  the two are told apart now that the named step has no line of its own), "Still to do,
  first of the three" (in full: here rows the question never showed stand above it), "Not
  yet due", and beside them "Your answer" with a cross, and "Critical step" on the step
  asked where the checklist marks it.
- *The rows between* are whole, a size down and with no tag. Up to three in a run are
  printed; a longer run is folded behind its numbers ("Steps 9 to 12"), a button that
  opens it in place. The note under the heading says what the marks are and what a row
  without one is: "The marked steps were in the question: its three options, and the step
  it named as done. The others lie between them in the checklist, and the question said
  nothing of them." (or "The marked steps were the question's three options." where none
  was named). An unmarked row is never said to be done or not done.
- *Chosen from three concepts* mocked on the built summary and read by an independent
  critic: the whole checklist behind a disclosure in each card (the checklist page seven
  times over), a rail of step numbers with a sentence of distance (it taught numbers, and
  its sentence counted two ways), and the stretch between. Measured first over 2,000
  guessed days: the rows from the first step shown to the last are 13 at the median, most
  of a checklist, which is why long runs fold.
- *Floors.* The fold is a button with `aria-expanded`, 44 px on a coarse pointer, and its
  rows are in the page only while it is open. It is not `<details>`: Chromium fetched the
  italic face when a page holding a closed one was left, and the day makes no request
  (criterion 11; the harness caught it). In the page's order the folds come before
  "Another day", so Tab from the summary's sentence walks them first (criterion 9: it was
  one Tab). At 320 px a tag wraps inside its row.
- *Known and left*, from the build's review (its numbers, over 400 guessed days, not played
  in a test): a card is about three quarters of its checklist. A kept miss asked again on
  another day has every step of its question inside the earlier card about 74 times in
  100, and a day started straight after with "Another day" has about 15 questions in 100
  wholly inside a card just read (it was under 1). Reading the checklist is the practice,
  and no score is kept (criterion 11): that is why this is allowed, and a kept score would
  have to take it back. A day with every answer missed can have fourteen folds before
  "Another day" for a keyboard. Step numbers run 1 to n with no gap in all 21 checklists
  and nothing holds that: a gap would make "Steps 9 to 12" name a step that is not there.
- Held by `clinic_words_logic.mjs` (every setting of 1,600 questions answered every way,
  and one checklist made by hand) and `clinic_day_assert` section 1 and its keyboard day.

## The League (`/leaderboard`), "Starlane Duel" Phase 6 — LOCKED 2026-12-16
I approved it on 2026-12-16 ("Yes, build it") and it is built. I formed it the same day over
five rounds of questions and three rounds of looks:
- the sports-day track (too messy: the name plates);
- the Lumen Lab (too basic and boring);
- three futuristic concepts (Hyperlane, Starlane, Versus).

I picked Starlane's lanes and Versus's duel and asked for them as one designed screen. This
section replaces the sports-day proposal that stood here.

I revised it the same day after a fresh adversarial review (`.tmp/league/critique-duel.md`, 2
blockers, 17 should-fixes and 13 nits). Every finding is fixed here and in the mock, except
three, which are declined at the end with their reasons. The two blockers were real:
- the colours held only in Volt, Nova and Prism;
- the study maths ignored the league multiplier.

It supersedes **The League (LOCKED 2026-08-02)** on `competition`: the fifth pass ("STRUCK",
2026-08-04) and every amendment up to the cohort-wide board (2026-08-08). Each mechanic that
lock pins is named below as kept or changed. `main` keeps the old screen and the old lock. It
is built on the Phase 0 foundation as amended by **Full arcade (2026-12-14)**.

World map line (`docs/competition/roadmap.md`, row L): "Starlane Duel: you against the student
just ahead, every ship in its lane, the warp line is promotion".

The supporting files:
- Big idea: `.tmp/league/big-idea.md`.
- Mock: `.tmp/league/mock/duel.html`.
  - Views: `race`, `hold`, `safe`, `slip`, `small`, `prism`, `summit`, `early`, `monday`, `ember`,
    `ember-hold`, `ember-early`, `solar`, `solar-hold`, `loading`, `peek`, `replay`, `prize`,
    `held`, `filter`.
  - `&t=` freezes the opening; `&bevel=0` draws what Safari and Firefox get.
- Sheets: `.tmp/league/league-starlane-duel.png` (the look) and
  `.tmp/league/league-duel-states.png` (every state, old beside new).
- Fit check: `PAGE=duel.html node .tmp/league/measure.mjs <views> <sizes>`.

**What I answered.**
- *The goal.* A weekly reason to study, aimed at the middle and the bottom of the field. After
  opening it, a student should think "I can catch the next one", then go and earn.
- *What was wrong with the old screen.* It was a dead end, only the top three mattered, and it
  read as a plain list.
- *The race.* Fierce, in every lane. The first target is the student just ahead. Overtakes
  since my last visit are called out, and in the top three I defend my place against a threat
  alert. The phone's first view shows me, my target and the top three. Phone and laptop count
  equally.
- *Around it.* The whole cohort is a list beside the race. Monday replays last week, then gives
  the result. The gold key goes straight to Flashcards. Iris speaks as a race commentator, and
  Monday morning is "a clean grid, the first Lumen leads".
- *Feel.* Futuristic and like a game, not basic. Motion is big and showy.

**Job.** Show me the student I can catch next, how far away they are and roughly how much
studying that is, then send me to earn it.

**The one primary action: EARN IN CARDS.** One gold key goes to `/flashcards`, the fastest way
to earn, because tonight's deck is already chosen there.
- *Laptop:* the key is in my league card, beside the race.
- *Phone:* it sits under the race panel and sticks above the tab bar
  (`bottom: calc(var(--gm-tabbar) + 8px)`), so it is in reach at every height. On a short phone
  (see Layout) it is the standard size, not `--lg`. It is sticky only on phones: on a tablet or
  a narrow laptop window it stays in my league card, where it can never cover my lane.

**Gold** (`lumen-500`) fills or strokes only these:
- the key and the coin;
- the warp line, the faint zone paint past it and the warp tag's stroke and words;
- on the lanes past the line: the place tabs, the porthole rims and the engine flames (the ships
  themselves are silver);
- the duel's gap chip while I am chasing, and the thin core of the duel's seam;
- the cohort's medal 1;
- Solar's own hue, on its badge, its road chip and its result card.

**Only the key is raised** (the ink outline and the lip). Every other gold thing is flat, so
nothing else looks pressable: the gap chip is a flat readout, and the warp tag is a gold outline
on the night. An overlay (a student's card, the result) is its own view with its own single key.

**Direction: a cockpit display at night.**

*Why it is its own place.* Every other screen is a room:
- Home is Iris's sunlit lobby seen from a corner.
- The Tutor is one green chalkboard.
- Flashcards is a red-curtained stage at night.
- Check-in is an elevated station under a blue sky.
- The waiting room is a seafoam hall.
- The consult room is a dark blue lane.

The League is the only screen that is a game's display: one framed panel on a violet night sky,
in neon drawn with hard light. It is the only screen where the data is the picture.

- **Palette.** The night is brand-1000 mixed half and half with danger-900 (`--fx-night`): a
  violet that measures 286° (HSL) on screen, with plates at 273° to 282°.
  - It is never Consult's blue. The craft gate's colour probe fails any panel surface under
    270°.
  - Every colour is a token or a `color-mix(in oklch, …)` of tokens.
- **Two players, fixed colours, as in a fighting game.**
  - *Me:* the player blue (`brand-400`), in every league. My half, bar, ship, lane, pill, cushion
    chip and the panel's frame are all this blue.
  - *My rival:* magenta (`--fx-rival`), in every league.
  - *My league's own hue* lives only on its badge, the "League" label, the road, the cohort's
    league chips and the result card.
  - So in Solar my ship is never the zone's gold, and in Ember the cushion chip is never the
    threat's red. The Nova coral override is gone.
- **Hard light, never a glow.** Neon is a flat bright stroke with stepped rings of falling
  opacity (`0 0 0 6px hue 18%`, then 6%), an ink outline and a zero-blur lip. There is no blur,
  filter glow or gradient text.
- **Corners.** Chamfered corners use `corner-shape: bevel` inside `@supports`. Safari and Firefox
  get the rounded fallback, which is shot (`&bevel=0`) and reads the same.
- **The panel** has three decks, with a 3 px border in the player blue's light tint, its lip and
  two rings:
  1. the duel;
  2. comms;
  3. the starlane.

  On a phone it runs edge to edge.
- **The shell's HUD** gets a solid night plate on this screen, so the page never scrolls visibly
  under it.

**How much study a gap is.** A good 10-card round of Cards is 150 Lumens before the league bonus.
I measured it from the rules: 140 for an easy round, 190 medium, 240 hard, 20 for all wrong. But
the week's Lumens include the bonus: `update_profile` applies the division multiplier before
`weekly_tally`. So `leagueRound(division)` is `150 × multiplier`, rounded half-up as the server
rounds:

| League | Ember | Volt | Solar | Nova | Prism |
|---|---|---|---|---|---|
| One good round | 150 | 165 | 188 | 225 | 300 |

Iris turns a gap into rounds: "One good round of Cards could do it", "About 3 good rounds of
Cards could do it", and past ten, "Every round of Cards closes the gap". She says "could",
because the student ahead may earn too.

**1 · The duel: me against my rival.**
- **The split screen** is cut on a diagonal: my half in the player blue on the left, my rival's in
  magenta on the right. Halftone dots sit at the outer edges and action lines rush in. A white
  seam with a gold core runs between them.
- **The pilots** are each student's own Eyecon (`Eyecon`: their tile, else `iris.png`).
  - Each stands in a **targeting ring**, not a lit pedestal: a stroke in its side's colour, a
    dashed inner track and stepped outer rings.
  - The tile's grass patch is clipped away (the bottom 15.5%).
  - The rival is mirrored to face me.
- **The fighting-game HUD.**
  - *Left:* my name and "P6 · You" over a segmented Lumens bar, then "3,150 this week".
  - *Right:* my rival's name and tag, which is one of "P5 · Target", "P1 · Leader", "P4 · Behind"
    (past the line) or "P1 · Open" (Monday).
  - *The bars* are scaled to my league's leader.
  - *The tags* always show, even on a 640 px phone; only "this week" steps out there.
  - *The week clock* sits between them: "5d 04h · Ends Mon 00:00 SGT" (`msToWeekClose`,
    `countdownLabel`), with "SGT" dropped on a phone.
- **The VS** is extruded: white, a 7 px ink stroke under the fill, offset blue and magenta
  shadows and an ink drop.
- **The gap chip** under the VS is the number that matters, a flat readout tilted 4°:
  - "61 TO PASS" while I chase, gold;
  - "721 TO LEAD" when my rival leads the league;
  - "1 TO WARP" when I am on 0 and the zone still has an open slot (one Lumen puts me past the
    line);
  - "+670 CLEAR" with a shield while I defend, in the player blue;
  - "LEVEL" at a cushion of 0, with the threat on;
  - under threat, "+40 CLEAR" with a warning triangle, on red hazard stripes.

  The threat never depends on hue alone: the icon, the stripes and Iris's words all change.
- **My rival** is the pure `chase().rival`:
  - **Chasing:** the student just ahead. On 0, the lowest scorer (the ship I pass on the way,
    even when the chip says "1 TO WARP").
  - **Past the warp line:** nothing is at stake between the top P, so the rival is the **first
    student behind the line** (lane zone + 1, which is lane `promote_count + 1` once the zone is
    full), and the chip is my cushion over them.
  - **The top league:** at first place, the rival is 2nd and the chip is "+N clear", never red.
    Anywhere else, the student just ahead.
  - **Monday 00:00 (everyone on 0):** there is no rival. The right side is an open slot: an Eyecon
    in ink silhouette with a magenta outline and a "?", named "Anyone · P1 · Open", and the chip
    says "1 TO LEAD".
  - **A pool of 1:** no duel (see the states).
  - When the name is "Student" or appears twice in my league, the rival is "the student in 5th".
- **The rival's half is a button** that opens their card. A student reaches for that tap first.
- **The threat:** when the zone is full and the cushion is one good round in my league
  (`LEAGUE_THREAT_GAP = leagueRound`) or less, the chip, comms and my rival's lock turn red. It
  never fires between students past the line, at the top league's lead, or while the zone still
  has an open slot (nobody can push me out until it fills).
- **Ties** go to the name that sorts first as the server sorts it (`name.lower()`, code-point
  order), never `localeCompare`, which follows the browser's locale and files "Élise" before
  "Eve".

**2 · Comms: Iris calls the race.** A strip under the duel: Iris (exactly `brand/iris.png`) in a
ring, then one line.
- **What she says, in order:**
  - a gain and a loss since my last visit, both, the gain first: "You passed Jun Hao Lim, and
    Marcus Tay passed you! One good round of Cards takes it back.";
  - else a loss, with the way back: "Marcus Tay just passed you! One good round of Cards takes it
    back." (past the line it is neutral: "… passed you, but you're still past the warp line.");
  - else a gain: "You passed Jun Hao Lim! Next up: Marcus Tay, 61 to pass.";
  - else the chase:
    - "You're closing in! One good round of Cards could do it.";
    - on 0, "Start your engines! …";
    - with an open slot, "Start your engines! Your first Lumen puts you past the warp line.";
    - under threat, "Hold your line! Mei Xin Chua is 40 behind you.";
  - Monday: "A fresh week, a clean grid! The first Lumen leads."
- **"Just"** is said only when the device's snapshot is under 24 hours old. Older, she names the
  day: "Since Tuesday, Marcus Tay passed you! One good round of Cards takes it back."
- **The strip's tag.** On a laptop a vertical tag reads "Comms", or "Alert" in red under threat.
  On a phone the tag steps out (at 12 px it would touch the screen edge). There the threat shows
  as a red ring with a warning badge on Iris, and her line in bold.
- **Her line never truncates.** It takes up to three lines on a phone, and the fit is measured
  with three.
- **The other calls** are chips: on a laptop at the right of the strip, on a phone in my league
  card. Good news comes first: at most two "You passed …", then "+N more passed". A swap past the
  line is neutral.

**Overtakes since my last visit** come from the pure `overtakes(last, now, me)` over my league's
lane order.
- The device remembers that order and its time (`eyebot_league_seen` in localStorage: week,
  division, names, time). Nothing new is stored on the server, so each device calls a pass once.
- There is no call:
  - on a first visit;
  - in a new week;
  - after a change of division;
  - for a name that appears twice ("Student" included);
  - when I am not in the order.
- The order is saved only after the call has shown, and never from a filtered read.

**3 · The starlane: every student a ship in their own lane.**
- **My league's race.** One lane per student in my division, in the server's order
  (`leagueRanks` over the unfiltered read, so a tie keeps the server's name order). Lane n is
  rank n in my league.
- **The name column** is fixed on the left (280 px on a laptop, 138 px on a phone), so nothing
  collides. It holds:
  - the place tab (gold past the line, white on mine, magenta on my rival's);
  - the Eyecon;
  - the resolved name (the 2026-07-17 identity rule), ellipsised where the column runs out (the
    full name is in the duel, the cohort, the card and the screen-reader line);
  - this week's Lumens.

  On a phone the Lumens step out, because the cohort list carries them.
- **The lanes are read, not pressed,** so they do not look like buttons. The names sit flat on
  the night, and only my own lane has a pill, in the player blue, with a "YOU" tag. On a phone
  the tag takes the place of my Eyecon, which is in my ship's porthole.
- **The ship** is a side-view starship drawn in code, with the student's Eyecon in its porthole.
  - *Mine* is the player blue.
  - *My rival's* is magenta, with lock-on brackets.
  - *Ships past the line* are silver with a gold porthole rim and gold flames.
  - *The rest* are silver.
  - Its exhaust trail grows with its Lumens, in stepped bands, never a blur.
- **Where a ship sits** is the pure `lanePosition`, on one scale in Lumens,
  `S = max(cut, 10 × leagueRound)`. The cut is the last ship past the line.
  - **A gap under one round is never drawn longer than a ship** (asserted in `league_logic`).
    Early in the week, 25 Lumens can no longer look like the whole race.
  - **The warp line moves.** While the zone has an open slot, any first Lumen gets in, so the line
    sits right at the grid. It moves out as the leaders score, and it reaches 80% of the run once
    the cut passes ten rounds (mid-week in a normal week).
  - A ship past the line sits just beyond it, to scale, and is drawn wholly past it.
  - Nobody else reaches the line, and no lane is ahead of the lane above it.
  - **A ship on 0 waits on the grid:** a dashed start line, no place number, no trail, no flame.
  - With no line, every ship is drawn against the leader on the same floored scale.
- **The warp line is the promotion cut**, a dashed gold line with the faint gold zone past it.
  - Only a scorer is past it, so the zone holds lanes 1 to `min(promote_count, students above
    0)`.
  - The warp tag reads "Warp line · Top 3 → Solar". While the line sits near the grid, the tag
    starts at the line instead of centring on it.
  - The line exists only when there is a next league and a race. With no next league the tag
    reads "Top league · No warp line". A pool of 1 reads "Only ship in Nova · nobody moves up".
  - Because `promote_count = min(n − 1, 3)`, every pool of 2 or more has a student outside the
    zone.
- **My lane** is banded in the player blue and my rival's in magenta, the same colours as the
  duel's two halves. When the two lanes are side by side, a "VS" pin joins them.
  - While I chase, a dashed, hatched **intercept course** runs from my nose to my rival's slot.
  - It shows only where it is longer than a ship, so it never shrinks to a stray ring.
- **Which lanes show** is the pure `laneWindow`:
  - at most 9 on a laptop, 7 on a phone and 5 on a short phone (see Layout);
  - kept first: lanes 1 to 3, mine and **my rival's, always**; then ±1 and ±2 around mine; then
    lanes from the top until the limit;
  - each gap becomes a fold ("1 more ship", and at the foot "2 more in Volt, all in the
    cohort"); a fold that hides only ships on 0 says "3 more on the grid";
  - **on 0 Lumens**, my neighbours are only the alphabet, so the window keeps lanes 1 to 3, my
    target (the lowest scorer) and me;
  - **at Monday 00:00** the same rule runs over the server's alphabetical order, with no place
    numbers, so nothing claims a rank.
- **The head** reads "Starlane · Volt sector · 9 ships". Under 380 px the "Starlane" label steps
  out so the warp tag never overlaps it.
- The stars drift over the run only, never over the name column or the head.

**Beside the panel: my league card and the cohort.** Their frames are the player blue, like the
panel's.
- **My league card.**
  - *Head:* the league's letter badge and the "League" label in the league's own hue, "Volt",
    the "×1.1 Lumens" chip and the help button.
  - *Then:* "6th of 9 in Volt · #8 of 16 overall" (two labelled ranks, as in the 08-08
    amendment; "On the grid · 2 of 9 have scored" on 0). Under 380 px " of 16" steps out.
  - *The second line, in order:*
    - "Your first Lumen puts you in the top 3", when the zone is not yet full;
    - "Pass them and you're over the warp line", when my rival is the last past it;
    - "180 to the warp line. Solar pays ×1.25.", only within three rounds;
    - otherwise "After Marcus Tay: Mei Xin Chua, 491 to pass.";
    - in the top league, "Pass them and you lead Prism", or "N to take the lead in Prism" under
      the same three-round rule;
    - past the line, "Mei Xin Chua is the first ship behind the warp line."
  - *Below:* the five leagues as a road of chips, each in its own hue: passed, mine marked "You",
    the next marked "Next" and dashed, the rest dim. Each multiplier comes from
    `division_multipliers` and is never mirrored on the client. On a laptop the gold key follows.
- **The whole cohort**, as the 08-08 amendment made it.
  - *Rows:* everyone ranked by this week's Lumens, in fixed columns. Each row has:
    - the cohort rank as "#8", so it never reads as a lane's place;
    - a league chip in that league's hue;
    - the Lumens;
    - the movement mark (`arrowFor`; "today", because `rank_delta` counts from the day's first
      read).

    My row is in the player blue with a "You" tag. There are no promotion marks: that is the
    starlane's job, and the list has no other league's `promote_count`.
  - *Medals:* the cohort's top three wear medals 1, 2 and 3, claiming no promotion. They show only
    on an unfiltered list of three or more students, and only above 0. A student on 0 has "–" for
    a rank.
  - *Laptop:* the list scrolls inside its card and opens on my row.
  - *Phone:* it shows the top three, a fold, my row and two either side, then "Show all 16".
  - *Each row is a 44 px button* that opens the student's card.
  - *Role tabs:* "All 16 · OA 7 · OT 5 · PSA 3" narrow this list only. A student with no role
    (staff) counts only under All. The duel, comms and lanes always come from the unfiltered read.
    Filtered, the ranks renumber, the medals and the movement marks go (the server's movement
    is cohort-wide), and the header reads "OA · this week".
- **A student's card** opens from a cohort row or the rival's half of the duel. It is a fighter
  card:
  - their pilot on a ring in a magenta panel and a "P5 · Volt" tag;
  - their name, league chip, role, level and streak;
  - three stats: Lumens this week, overall rank, today's movement;
  - "61 to pass Marcus Tay", only for a student ahead of me in my own league;
  - a cream Close button.

  On a phone it is a bottom sheet.

**Monday.**
- **Monday 00:00 (everyone on 0).**
  - Every ship waits on the grid in the server's alphabetical order, with no place numbers, trails
    or medals.
  - The warp line sits at the grid: the first Lumens in go up.
  - The duel shows the open slot and "1 TO LEAD".
  - My league card says "9 ships in Volt · everyone on 0" and "Your first Lumen puts you in
    front."
- **Early Monday**, once a few have scored:
  - the scorers take numbered lanes, just past the line, and fill the zone only as far as there
    are scorers;
  - everyone else waits on the grid;
  - on 0 with an open slot, the chip says "1 TO WARP".
  - In a full early zone (the 45-ship Ember at 9 am), the chip is what passing the lowest scorer
    takes, "11 TO PASS", and the card says "46 to the warp line".
- **The result.** It is still once per student (`/api/league/result` and `/seen`, sealed on the
  server) and on the same two routes (`/homepage`, `/leaderboard`).
  - *Promoted or placed:* last week's real field flies again in about 3 seconds on the same lane
    renderer (`lanePosition` over last week's Lumens). Iris's final call names my finish ("Mei Xin
    Chua finishes 3rd in Volt!"), then the result card comes. Skip is always there.
  - *Everyone else* (most students, every week): the card comes first, with no forced replay.
    "Watch the replay" (cream) is there.
  - *The phone replay* runs edge to edge, centred in the screen, with no comms tag.
  - *The card:* my pilot on a ring, over light rays in the card's league hue, then an extruded
    stamp:
    - "PROMOTED";
    - "PLACED" in the top league's top 3;
    - otherwise **my finish, "6TH"**: never "held", which reads as held back.

    Then "Siti Hajar · 6th of 9 in Volt · 2,840 Lumens" and one forward line. On a promotion the
    line is "Solar pays ×1.25 on every Lumen. The new week has already started.", with the league
    chips Volt → Solar. Otherwise it is "A new week began Monday 00:00. Every ship is back on 0,
    and the top 3 warp up to Solar." Then the gold "To the grid".
  - The rays turn once, on a promotion only. Nobody is ever demoted, and no copy implies it. Under
    reduced motion the card shows at once.

**Backend: two additive fields, nothing else.** `GET /api/league/result` also returns `field`,
the final standings last week in the caller's own league, and `pool_final`, how many were
ranked in it at the close.
- **Rows:** each row is `name`, `rank_final`, `xp_final`, `outcome`, `is_you` and
  `avatar_config`. That is only what the board already shows:
  - names resolved by `_resolved_name`, as the board does (staff with no roster row and no chosen
    name read "Student", and an email is never a name);
  - the league, Lumens, rank and Eyecon;
  - who went up (the zone).
- **Scope:** only the caller's league and last week, both from the JWT `sub`: the caller's own
  `league_week` row gives the week and the division. There is no parameter, so the client cannot
  ask for another league or week.
- **Source:** the rows the rollover already writes (`get_league_week_all`), joined to
  `get_active_leaderboard_profiles` and `get_all_consent`, the board's own reads. Hidden
  students are left out and the list is sorted by `rank_final`. It is not capped: the rollover
  never splits a league, so a cap at `POOL_MAX` cut the bottom of a big Ember out of its own
  replay. Ranks keep their gaps.
- **`pool_final`** counts the ranked rows before anyone hidden since the close is dropped, so
  the card's "6th of 9" is the league as it closed. The review caught the card dividing by the
  field's length, which read "7th of 6 in Volt". Without `pool_final` the card drops " of 9".
- **Cost:** it is computed only after the "already seen" check, so ordinary page loads pay
  nothing.
- **Failure:** every failure is still a null result (or a result without `field` and
  `pool_final`), never a 500.
- **Tests first:** pytest is written before the code, one test each for:
  - the shape and the order;
  - hidden students left out;
  - staff and email-only names as the board shows them;
  - `is_you`;
  - the scope (another league's and another week's rows never appear, even when they exist);
  - a null result unchanged;
  - a failed read.
- No migration and no other route changes. The result query is never persisted to the device.

**Layout.**
- *Laptop (1240 px and wider).* The game shell's rail and HUD. Two columns: the panel
  (`minmax(0, 1fr)`) and a 352 px side column with my league card and the cohort. Narrower than
  that, the lanes' run would fall under 360 px (34 px at 900), so from 701 to 1239 px the screen
  is one column in the phone's order at laptop sizes, and the key stays in my league card.
  - **At 1440 × 900 every lane is in view.** The last lane ends at 861 px in `race`, and at
    889 px in the 12-ship `prism` and the 45-ship `ember`, where only the closing fold line falls
    below the screen.
  - **Under 820 px tall** the duel is 220 px instead of 272, and the lanes are 38 px. At
    1366 × 768 my lane is in view in every state. Measured: at most 749 px, in `early` and
    `monday`, where I am in the last lane.
- *Phone upright.* One column, in this order:
  1. the panel, edge to edge: a 250 px duel, comms, and lanes of 36 px;
  2. the sticky gold key;
  3. my league card, with the other calls;
  4. the cohort.

  **Short** is measured as the room left under the HUD, not the window's height. The HUD grows a
  row when it shows "save your streak", and that student, who hasn't earned today, is who the
  race is for. A ResizeObserver on the HUD keeps it current.
  - *Short* (room under 840 px): a 146 px duel with a compact HUD (the tags stay), 31 px lanes,
    at most five of them, folds of 18 px, and the standard key. Iris's line keeps its 1.3
    leading in every layout (Impeccable's floor; 1.25 failed the craft gate). Seven
    lanes need up to 831 px of room, so the old 760 px rule left my lane under the key at
    390 × 844 with the ticker showing.
  - *Tight* (room under 650 px): a 124 px duel with 90 px pilots, a slimmer comms strip with a
    28 px Iris, and 28 px lanes. Text stays at 12 px or more; names and the call stay at 14 px.
  - **Measured:** my lane, my rival's, the top three and the gold key are above the tab bar at
    390 × 844, 390 × 664 (Safari with its toolbars), 360 × 640 and 320 × 700, in 14 states:
    `race`, `hold`, `safe`, `slip`, `small`, `prism`, `summit`, `early`, `monday`, `ember`,
    `ember-hold`, `ember-early`, `solar` and `solar-hold`.
  - **The same holds with the streak ticker showing.** The tightest is 320 × 700 with the
    ticker, where the lowest of my lane, my rival's and the top three clears the key by 16 px.
    Nothing scrolls sideways.
- *Phone on its side.* Built from this lock, not mocked: the duel and comms in the left column
  with the key held to its foot, the lanes in the right.
- *Tablet.* The phone layout, one column.

**Motion: big and showy, on the compositor.**

*When it plays.* The full opening plays **once a day**. A later visit gets a 0.4 s settle (the
ships fade into place), and with an overtake call it gets the settle, then the swap and the call:
never the slam, shake or `clash` again. A refetch never replays anything, and any tap, scroll or
key jumps to the end.

The opening and the call are decided on the visit's first fresh read, never on the board the
device kept from last time. Until it lands (2.5 s at most), a full opening holds its first
frame and a later visit shows the kept board, settled and silent. A kept board from before this
week's Monday 00:00 SGT is never drawn as this week's race. The first paint is never the
finished frame followed by a blank.

*The opening, 3.4 s at most:*
- 0 to 0.5 s: the halves sweep in from the sides; the seam strikes down at 0.3 s.
- 0.4 to 1 s: the pilots land on their rings, mine first, and the HUD drops in.
- 0.8 s: the VS slams down from 2.8×; at 1.05 s the stage shakes once (5 px, 0.32 s).
- 1.1 to 1.9 s: the bars fill, as a cover sliding off the segments. At 1.5 s comms rises with
  Iris.
- From 1.15 s: the ships fly from the grid to their places, 0.8 s each, staggered 50 ms by lane,
  each as `translate` of its own run. Nine lanes land by 2.35 s.
- **With no overtakes:** the gap chip pops at 1.4 s, Iris's line shows at 1.6 s, then the lock-on
  (2.4 s), the intercept course (2.5 s) and the VS pin (2.6 s).
- **With overtakes:** nothing claims a place until the swaps land, because the lanes start in my
  last visit's order and would read as scrambled.
  - The place numbers, the gap chip and Iris's line wait.
  - At 2.4 s the ships that changed places slide between lanes (0.4 s). A ship crossing a fold
    fades in where it now is.
  - At 2.8 s the numbers, the chip and the line arrive, then the lock-on, the course and the pin
    by 3.35 s.

*Afterwards:*
- The stars drift (90 s a loop).
- My engine and my rival's burn at about 1 Hz (0.45 s each way), never faster than 2 Hz.
- The threat badge beats once a second.
- **Every idle loop stops** after 10 s, when the panel scrolls out of view, and when the tab is
  hidden.

*Rules:*
- Everything is `transform`, `translate`, `scale`, `rotate` or `opacity`.
- It runs at 24 fps or better at 4× throttle on a phone, measured with the loops running while
  the page scrolls.
- Nothing flashes, and the shake is once.
- Reduced motion gets the settled frame: no sweep, slam, shake, flight or loop. The call shows
  still.

**Sound.** Two new cues in `lib/sound.ts`, synthesised like the rest, with no audio files and a
peak no louder than `reward`:
- `clash`, a short low hit when the VS lands;
- `warp`, a rising sweep on a promotion and when the replay's top three cross the line.

These replace the whistle and cheer I asked for with sports day. The shell's tap stays on
controls. All of it sits under the one Game sounds switch and never carries meaning on its own.

**Accessibility.**
- *Reading order follows what you see:*
  1. a visually hidden h1 ("The League: Volt");
  2. the panel (labelled "Volt league race"): the duel's line, the clock, the rival's card
     button, Iris's line, then the lanes as a list;
  3. on a phone, the key;
  4. my league card (its title an h2);
  5. the cohort.
- *Hidden from screen readers:* the halves, lines, seam, corners, VS, bars, gap chip, rings,
  stars, trails, ships, pins and rays. The visible lane tags are hidden too, because each lane
  has its own line.
- *The screen-reader strings* (the build tests them in `league_logic`):

  | Where | String |
  |---|---|
  | The duel, chasing | "You, 3,150 Lumens, against Marcus Tay, 3,210: 61 to pass." |
  | The duel, defending | "You, 3,980 Lumens, ahead of Mei Xin Chua, 3,940: 40 clear." |
  | The duel, level | "You, 3,980 Lumens, level with Mei Xin Chua." |
  | The duel, an open slot | "You, 0 Lumens, against Daniel Ong, 25: 1 to warp." |
  | The duel, Monday 00:00 | "You, 0 Lumens. Nobody has scored yet: 1 to lead." |
  | The rival button | "Marcus Tay's card" |
  | A lane ahead of me | "5th, Marcus Tay, 3,210 Lumens, 61 to pass" |
  | A lane past the line | "1st, Aisha Rahman, 4,820 Lumens, past the warp line, 1,671 to pass" |
  | My lane | "6th, Siti Hajar (you), 3,150 Lumens" |
  | A lane behind me | "7th, Jun Hao Lim, 2,110 Lumens, 1,040 behind you" |
  | A lane on 0 | "Rachel Koh, on the grid" |
  | Iris | "Iris: " and her line |

- *The cohort list is the interactive list.* Movement is spelled out ("up 2 today", "new this
  week"), and the ▲ glyphs are hidden.
- *Announcements:* comms is the one live region (`role="status"`), announced once, so a threat
  is announced through it and never twice.
- *Focus and size:* focus rings show on the night and on the player blue, and every target is at
  least 44 px on a phone. The rival button's ring is inset 6 px.

**States covered.**
- *Chasing:* chasing (`race`), chasing into the zone, chasing for the lead (`summit`), slipped
  (`slip`), a mid-pack Ember (`ember`) and a Solar chase (`solar`).
- *Defending:* holding safe (`safe`), holding under threat (`hold`, `ember-hold`, `solar-hold`),
  level, and leading the top league.
- *Unusual pools:*
  - a 3-student pool, where two go up (`small`);
  - a crowded 12-student top league (`prism`);
  - a 45-ship Ember;
  - Monday 00:00 (`monday`);
  - early Monday with an open slot (`early`) and with a full zone (`ember-early`);
  - a hidden viewer: the panel's lanes only, with no duel, rival or call, and no invented
    position, as now;
  - a pool of 1: my ship alone and no duel, with Iris saying "You're the only ship in Nova this
    week, so nobody moves up."
- *Calls:* a first visit (no call), a gain and a loss together, a stale snapshot ("Since
  Tuesday …") and many overtakes ("+N more passed").
- *Loading:* the stage in the player blue, the clock frame, a neutral badge, five empty lanes and
  "Reading the grid…". No number, rival, zone, "You", league hue or call.
- *Error and empty:* an error (the error plate and retry only, never a fake board) and an empty
  cohort.
- *Overlays and filters:*
  - a filtered cohort and a student's card;
  - the help sheet ("How the League works", not mocked). It explains P and # ("P is your place
    in your league, # is your place in the whole cohort"), and that "to pass" is one more than
    the gap when the name order breaks the tie;
  - the replay, the promoted card and the finish card.
- *Renderers:* 320 × 700 and the rounded fallback (`&bevel=0`) are shot.

**Kept, each with its test.**
- The weekly reset, Monday 00:00 SGT: `msToWeekClose`, `countdownLabel` (`league_logic`).
- The cohort-wide board, a league chip on every row, and the two labelled ranks
  (`league_assert`).
- The five leagues and the payload's multipliers. The five-league hue gate (a spread of at least
  210°, and no two within 60° unless 0.15 apart in luminance) is re-measured.
- Promotion and the top league (`promote_count`, `nextDivisionName`, `nextRungPayoff`).
- `arrowFor`: "New" is not "held".
- Staff show as the board shows them (`_resolved_name`, unchanged).
- Zero-Lumen students are included and sorted last. Hidden students hold no slot.
- The result shows once, on the same two routes.
- The empty, loading and error states.

**Changed.**
- *Deleted:* the podium (the cohort's top three wear medals in the list), and the row gauge
  (the ship's position replaces it).
- *Promotion state:* the per-row gold promotion state becomes the warp zone.
- *The chase:* it targets the student just ahead, then the line or the next student
  (`computeChase` gives way to `toPass` and the new `chase`). The cushion and the threat are
  measured against the first student out, in one good round of my league.
- *Moved:* the arena tint moves to my league card's badge and label and the road. The panel and
  the cards are the player blue. The trophy road becomes the chip road in my league card.
- *The Monday result:* it becomes a replay and a result card that leads with the finish.
  Students outside the top three see the card first.
- *New:* the gold key, the duel, comms with the overtake call, the threat, the lanes and ships,
  the opening, the fighter card and the two sounds.
- *Reads:* a role tab now means two reads, `useLeaderboard()` and `useLeaderboard(role)`. Both
  query keys exist today.

**Considered and declined.**
- *Fixed lanes all week* (Monday's starting order), so that position alone shows rank:
  - Ember holds most of a 40 to 60 student cohort, so fixed lanes cannot fit a 9-lane window
    without reordering the lanes anyway.
  - The student just ahead could be many lanes away, which breaks the first target.
  - Rank-ordered lanes are legible, and they are the race, not a list, because each ship sits to
    scale and the call shows the overtakes.
- *A real blurred glow* for the neon. It is the obvious way to say "futuristic", but it breaks
  the house rule and the craft gate's compositor check, and stepped hard light reads as neon
  without it.
- *Pressable lanes.* A phone lane cannot be a 44 px target without pushing my lane under the key.
  The rival's half of the duel and the cohort list open the card instead, and the lanes are drawn
  flat so they never look pressable.
- *Short names in the lanes* ("Marcus T."), which the review proposed so that names never cut
  mid-word. A given-name-plus-initial rule gives wrong initials for family-first Chinese names
  ("Tan Jia Hui") and Malay patronymics ("Nur Aisyah Binte Rahim"). The lanes ellipsise the real
  name instead, and the laptop's name column is now 280 px, so most names fit there in full.
- *The gap to the line on the finish card* ("1,140 from the warp line"). For the bottom of a
  45-ship Ember it would be a large, discouraging number on the one card everyone gets. The
  finish and a forward line do the job.
- *A pool of 1 pointing its duel at the cohort list.* A league of one has no race. The cohort
  list beside it already carries everyone else.

**Art.** Everything is drawn in code: the split screen, halves, seam, VS, HUD, rings, ships,
trails, warp line, zone, stars, medals, rays and stamp. The only images are Iris, the students'
own Eyecons, the Lumen coin and the shell's HUD art. There is no generated art.

**Files.**
- New:
  - `components/league/` (screen, duel, comms, lanes, league card, cohort, student card, help
    sheet, replay and result card);
  - `styles/league.css` (scoped `.gm[data-screen="league"]`);
  - `/leaderboard` in `GAME_SCREENS`;
  - the two cues in `lib/sound.ts`;
  - the `field` in `tools/api/routers/student.py`, with its pytest.
- `league.ts` moves under `components/league/`, keeps its pure functions, and gains
  `lanePosition`, `laneWindow`, `toPass`, `chase`, `overtakes`, `leagueRound` and
  `LEAGUE_THREAT_GAP`.
- Deleted once built:
  - `aurora/screens/Leaderboard.tsx`;
  - all eight of `aurora/components/leaderboard/` (the result card replaces `LeagueResult` in
    `AppShell`);
  - `aurora/leaderboard.css` and its `@import` in `styles/index.css`;
  - `tests/_league_shot.mjs`.
- `hooks/useLeaderboard.ts` stays, and so do `brand/tiers/*.webp`, which Home's league shield
  and the nav use.

**Acceptance criteria.**
1. **One h1, one gold key.** One h1 on the screen. Exactly one gold key per view (an overlay is
   its own view), and on the screen it goes to `/flashcards`.
   - No other gold fill over 24 px except those listed under Gold (asserted).
   - Only the key has the raised outline and lip.
   - On a phone the key never sits under the tab bar.
2. **The lane window.** The lanes show only my league's students, in the server's order; lane n
   is the nth of them.
   - At most 9 lanes on a laptop, 7 on a phone and 5 on a short phone.
   - Mine and my rival's are always among them, and each fold says how many it hides.
   - On 0, the window shows lanes 1 to 3, my target and me (`league_logic`).
3. **The lane scale.** `lanePosition` uses one scale, `max(cut, 10 × leagueRound)`.
   - A gap under one round is never drawn longer than a ship.
   - The line sits at the grid while the zone has an open slot, and at 80% once the cut passes
     ten rounds.
   - The top P sit past the line, nobody else reaches it, no lane is ahead of the lane above it,
     and a ship on 0 waits on the grid.
   - `league_logic` covers a cut on a low score, an early Monday with an open slot and with a
     full zone, and a 45-ship Ember.
4. **The zone.** It holds lanes 1 to `min(promote_count, students above 0)`, so there is no ship
   past the line on an all-zero Monday.
   - The line exists only with a next league and a pool of 2 or more. The top league and a pool
     of 1 say why there is none.
   - A ship on 0 has no place number and no medal.
5. **The rival.**
   - It is the student just ahead (`toPass`, ties going to the name that sorts first), or the
     lowest scorer when I am on 0, or the first student out when I am past the line.
   - At first place in the top league it is 2nd.
   - On 0 with an open slot the chip says "1 TO WARP". On Monday 00:00 there is no rival and the
     chip says "1 TO LEAD". A hidden viewer gets no duel.
   - The card's second line follows the order above, under the three-round rule (`league_logic`,
     ties included).
6. **The threat.** `leagueRound` is `150 × multiplier`, rounded half-up (150, 165, 188, 225,
   300).
   - The threat fires only past the line with the zone full, against the first student out, at
     a cushion of one round in my league or less. It is tested at round − 1, round and round + 1
     in Ember and in Prism.
   - It never fires between students past the line or at the top league's lead.
   - The chip (icon and stripes), comms and lock agree with it, and a cushion of 0 reads "LEVEL".
7. **Overtakes and the call.** `overtakes` reports every swap involving me and nothing else.
   - It is silent for duplicate names, an unknown me, a first visit, a new week and a new
     division.
   - Iris names a gain and a loss together, the gain first. A lone loss always has its way back.
     "Just" appears only under 24 hours.
   - The chips show good news first, at most two gains, and a swap past the line as neutral.
   - The stored order and time are written after the call shows, and never from a filtered read.
8. **The cohort.** Unfiltered, it lists `entries.length` rows (on a phone, the top three, my
   neighbourhood and "Show all").
   - Each row has a "#" rank and a league chip, in fixed columns, and is a 44 px button.
   - Medals appear only with three or more students and above 0. There are no promotion marks.
   - Filtered, the ranks renumber, the medals go and the header names the role.
   - On a laptop the list opens on my row.
9. **Role tabs.** A tab never changes the duel, comms, the lanes, the rival, the threat or the
   call (asserted across tabs).
10. **The clock.** It counts to Monday 00:00 SGT, on a laptop and a phone.
11. **Error and loading.** An error shows only the error plate. Loading shows no number, rival,
    zone, "You", league hue or call.
12. **Staff rows.** A staff row reads as the board shows it: in the lanes, the duel, the cohort
    and the replay.
13. **Fit.**
    - At 1440 × 900 every lane is in view; at 1366 × 768 my lane is in view in every state.
    - At 390 × 844, 390 × 664, 360 × 640 and 320 × 700, my lane, my rival's, the top three and
      the gold key are above the tab bar in the 14 measured states (asserted in the harness, with
      Iris's line at its longest).
    - The intercept course never crosses the warp line.
14. **Colour.**
    - The five league hues pass the hue gate.
    - The player blue, the rival's magenta, the threat red and the zone gold are each at least 60°
      apart, or 0.15 apart in luminance.
    - Every tag's, chip's and plate's text passes AA on its own fill, measured on the text: the
      place tabs, the gap chip in all its states (the stripes included), the warp tag and the
      movement marks on my row.
    - No panel surface measures under 270° (HSL).
15. **Text.** Text is 12 px or more.
    - No-wrap labels (the place tabs, the HUD tags, the chips, the clock, the warp tag, the folds,
      the tabs, the key, the call chips) fit at 320 px and leave room for Linux font metrics.
    - Names may ellipsise, and only data text may carry `data-ct-answer`.
16. **The craft gate** passes on `race` and `hold` on a laptop, and on `race`, `monday` and
    `ember` on a phone, with `league.css` and `components/league/` in CRAFT_SOURCES. Five
    Impeccable rules are waived, each with `data-impeccable-ignore` (or a disable comment) on
    the narrowest element:
    - `ai-color-palette` on the league root, the night scene and the ceremony dialog. The violet
      night and the rival's magenta are this lock's palette, and the rule reads them as an AI
      gradient, as it read the Flashcards stage.
    - `all-caps-body` on the lanes block. The folds and the warp tag are mono caps by design,
      and two of them run past the rule's 30 characters ("2 more in Volt, all in the cohort").
    - `text-overflow` on the cohort names, which this lock lets ellipsise.
    - `nested-cards` on the week clock: it is a readout plate on the art, not a card.
    - `bounce-easing` on the pilots landing and the gap chip's pop: the slam is this lock's
      motion.

    The panel's visually hidden lines sit at its centre, not its edge, because the slop scan
    counted a 1 px screen-reader line against the panel's border as text touching it.
17. **Motion.** The full opening plays at most once a day, lasts 3.4 s at most and is skippable.
    - A later call plays only the settle, the swap and the call.
    - No place number, gap or call shows before the swaps land.
    - It is compositor-only, at 24 fps or better at 4× throttle on a phone, with the loops running
      while scrolling.
    - Idle loops stop after 10 s, off screen and in a hidden tab.
    - Nothing flashes, the flames stay under 2 Hz, the stage shakes once, the rays turn once, and
      reduced motion shows the settled frame with no loop.
18. **Iris.** She appears only on comms (and on the replay's final call). Her line never
    truncates: it takes up to three lines on a phone, and the fit is measured that way.
19. **The replay and the result.** The replay uses the server's `field`, leaves hidden students
    out and can be skipped. Outside the top three the card comes first and leads with the finish.
    - With reduced motion it goes straight to the card.
    - The result still shows once, on `/homepage` and `/leaderboard` only, and never says anyone
      went down or was held.
20. **pytest covers `field` and `pool_final`**, written before the code:
    - the shape and order;
    - no cap: the caller ranked 41st of 45 is in the field, and `pool_final` counts a student
      hidden since the close;
    - hidden students left out;
    - names as the board shows them;
    - `is_you`;
    - scope to the caller's own league and week from the JWT (rows from another league or week
      never appear);
    - a null result unchanged;
    - no 500 when a read fails.
21. **Accessibility.** The screen-reader strings match the table above (tested).
    - Decoration is `aria-hidden`.
    - Comms is the one live region, announced once.
    - The rival button and every cohort row reach their card.
    - An axe run on `race`, `hold`, `monday` and the result card finds no serious or critical
      issue.

**Carried lessons.** The old lock's still apply:
- Measure text, not boxes.
- A colour probe must parse `color(srgb 0–1)` and `#rrggbbaa`.
- An opacity is invisible to a contrast probe.
- A 1.5 px border snaps to 1 px.
- Sweep the wide-short and narrow-tall viewports.

The mocks and the review added these:
- **390 × 844 is a screen, not a viewport:** Safari leaves about 390 × 664, so fit is measured
  there.
- On a tied Monday the server order is alphabetical, so lanes, medals and neighbours there
  would be lies.
- A threat must be measured where something is at stake, in that league's own Lumens.
- A sticky key must clear the tab bar, not the viewport.
- **A colour model proven in one league must be shot in all five.** A league hue on "me" broke in
  Solar (gold) and Ember (red), so the player takes one fixed colour.
- **A scale pinned to the cut lies early in the week:** 25 Lumens looked like a week's work.
  Floor it at ten rounds.
- **A label that fits at 390 px can overrun at 320 px.** Shoot 320 before claiming it.
- **An opening that starts from last visit's order must hold back the numbers** until the swaps
  land, or the first frame is a scrambled list.
- A `translate` keyframe composes with the element's `transform`: animate `translate` from
  `0`, not from the static offset.
- A selector in the phone query can outrank a later, more specific overlay rule. Pin the
  overlay's pilot with `[data-side]`.

**Out of scope.**
- Every other backend route and the league rules (multipliers, `promote_count`, the rollover,
  the rank snapshot).
- A server-side "last seen" (the call is per device).
- A weekly history archive and pool splitting.
- New art.
- The shell's HUD plate on other screens (this lock gives the HUD a plate only here).

## 404, error and empty states, "After hours" — BUILT 2026-12-28
Built under my general go-ahead of 2026-12-24 ("continue everything … take full autonomy"). I
was shown the mock and have not commented on it, so this is **not my sign-off on the drawing**: the
look stays open to my changes until I say otherwise. I formed it over four rounds of
questions; the mock went through one fresh adversarial review (6/10), and every blocker and
should-fix it raised is fixed. The built screens went to a second reviewer who had not seen the
work, then to another as new to it each time what the last one found was fixed: 7.5/10, 7.5/10,
then **8/10** with no blockers. The bar to ship was 8. A few of the last one's wording notes went in
after that score and were not scored again: the check-in crash's line, Iris's lines on Home and at
check-in, and the streak sheet's gold RELOAD. So did the paint the craft gate asked for the first
time it audited these screens: flat colour with white or ink over it where doors, walls and floor
light had coloured gradients, darker lit signs, tinted lettering on the dark ones, and no outline
on a sideways phone's red tag.

**Where it lives.** `frontend/src/components/lost/` (`lostModel.ts` holds every word and rule),
`frontend/src/styles/lost.css`, `src/app/not-found.tsx`, the three `error.tsx` boundaries and
`src/app/(lost)/`. The gates are `lost_logic.mjs`, `lost_assert.mjs` and seven craft-gate states.
**To take it out**, revert its one feature commit: no table, endpoint, image or stored setting
came with it.

World map line (`docs/competition/roadmap.md`, row E): "Iris lost in the corridors". The clinic
after closing: one dark corridor, one lamp, and a door for every place in the app.

**Why it is unlike every other screen.** It is the app's only corridor, its only one-point
perspective, and the only place lit by its own doors. Home is a warm wood lobby, the Tutor a
classroom, Cards a crimson stage, the waiting room pale seafoam, the consult navy panels, the League
plum space, check-in a sunny platform and the staff room cork.

The supporting files: `.tmp/corridors/` holds `inventory.md` (every state today, with its copy),
`big-idea.md`, `brief.md`, `critique.md`, the mock (`mock/lost.html`) and the before and after sheets
(`old-vs-new-laptop.png`, `old-vs-new-phone.png`).

**Job.** When something is missing or broken, a student knows within three seconds what happened,
whether their work is safe, and the one thing to press. Today a wrong link silently lands on Home,
a crash prints the raw error on a blank page, and ten smaller failures each look different.

**The one rule.** The door tells the truth:
- *no room*: the link is wrong;
- *a dark door*: it did not load;
- *a lit door with a sign on it*: it loaded, and there is nothing in it yet;
- *every light out*: the screen itself crashed.

**What I answered.** The corridor is After hours; the tone is Arcade (dark plate, red ribbon, stroked
title, gold key); a failed load turns its own door dark; a crash is a power cut with the HUD still
up; an empty state is a lit door with a sign; motion is lively; Iris walks when lost and waves when
found; the 404's doors can be tapped as well as its keys; the staff room gets a calm paper version.

**The pieces.**
1. *The corridor* (whole screen): the 404 and the crash. Five doors in their places' colours, each
   with its tab's own art in the window, one lamp, Iris in the pool.
2. *The door card*: a screen whose main read failed or came back empty (waiting room, League,
   consult). One door of the corridor, and Iris. Empty: the lamp is on. Failed: the lamp is out, the
   walls are dark, and her torch is the only light, so the two never look alike.
3. *The slip*: one part of a screen failed and Iris already stands there (Home's quests, check-in,
   the deck wall, the streak sheet). The dark door, her torch shone in from outside the picture, and
   the words: one Iris a screen.
4. *The signal pill* (offline): it takes the streak pill's place in the HUD row, so it can stay up
   for minutes and never covers a control. A page with no HUD (check-in, the 404) gets a strip in its
   own row above it, for the same reason.
5. *The staff note*: a white note taped at one corner of the cork, in plain words, with a blue key.
   No corridor, no arcade title, no Iris.

**Iris.** The walking pose raises a thumb, and a thumbs-up beside POWER CUT! is wrong. So a lost Iris
carries a torch, drawn in code over that hand; the raster is untouched. Every scene is drawn in code
from the art already in the app: no new image and no paid call.

**Behaviour.**
- *404, signed in:* gold CONTINUE HOME, then Cards, Patients, Tutor and League. The doors are the
  same five links for a pointer, hidden from the keyboard and screen readers so nothing is read
  twice. Pointing at a key or a door swings that door open. It stands outside the shell, so it has
  no HUD or tab bar: the keys are the way back. *Signed out:* only Home's door is lit, and the one
  key is SIGN IN. An unknown `/admin/…` link gets the staff note, for staff; anyone else
  signed in gets the corridor, like any other wrong link. A signed-out visitor to an unknown link
  under `/homepage/`, `/cases/` or (since 2026-12-29) `/admin/` is sent to sign in first:
  `src/proxy.ts` does that before any page is chosen.
- *Crash:* the boundary sits inside the shell, so the HUD and tabs keep working. The screen never
  shows the error's own message; it shows a short code, and the console logs the same code with the
  full error. RELOAD reloads the page, which also clears a stale chunk after a deploy. Outside the
  shell there are no tabs, so a blue key is the way out: GO HOME, or on check-in the SKIP TODAY it
  always offers, because check-in stands in front of every other screen and would shut a student out.
  That page says it was the check-in that broke, and that skipping can cost the streak.
- *Failed load:* the sentence comes from `apiErrorMessage()`: what failed, what is safe ("Your
  Lumens are safe."), then "Reload the page to try again."
- *Which door, decided by what the server said:* a patient the tiers have not opened (403) is a lit
  door marked Locked, with "Back to patients", because no reload would change it. The leaderboard
  answers 200 with nobody in it when it cannot read the cohort; with no multiplier ladder in the
  body that is a failed read, so the League's door is dark. The streak sheet says it is loading
  until the read has really failed.
- *Unknown is never zero:* while the pool has failed, the waiting room's LED board reads dashes for
  waiting and seen, not 0.

**States covered.** 404 signed in and out; student crash; staff 404 and crash; root crash; waiting
room failed and empty; League failed and empty; consult failed and patient not found; quests,
check-in, decks and streak sheet failed; offline on, off, and outside the shell; reduced motion.

**Acceptance criteria.**
1. No unknown link redirects in silence. The 404 names the problem in one sentence and offers one
   gold key, signed in or out.
2. No error's own message ever reaches the screen, for students or staff.
3. Every failed state says what failed and offers a reload; every empty state never says "failed".
   A failed read is never drawn as empty, or as a zero.
4. At most one gold key a view. Where the screen already has one (Home's PLAY, Cards' START), RELOAD
   is blue. A sheet is a view of its own: the streak sheet's RELOAD is gold.
5. Iris never gives a thumbs-up in a failure, and there is never a second Iris on a screen.
6. The 404's three end doors show whole, with their signs, at 1440x900, 390x844, 740x360 and
   667x375, and all five doors hit-test to themselves. A door that cannot show whole is left out. The
   two side doors are slivers in perspective, so each one's link is a flat strip standing over it, at
   least 44 px wide at every size; on a phone they also go without a sign. Each room's key carries a chip of its door's colour.
7. The primary key is in view without scrolling at those four sizes. One exception: on an upright
   phone the deck wall's slip sits under Tonight's deck, whose START is in view.
8. The four scenes run at 24 fps or better with the processor slowed 4x. Nothing flashes more than
   three times a second. With reduced motion nothing loops, drops or swings.
9. The League's card keeps every surface past 270 degrees, as the League's lock asks.
10. Code-drawn art only, and text in the craft scale at 12 px or more, meeting WCAG AA.

**Amends, by name.**
- *Waiting room:* on a failed or empty pool the clinic signs, eye chart, search and call-in counter
  leave, because there is nobody to pick; the LED board and the consult-room door stay (on a sideways
  phone the card has the room to itself). On a phone the counter used to cover the card.
- *Flashcards:* when the deck list fails, the lone Review mix poster leaves the wall; Tonight's deck
  beside it is already that deck. "The review mix still plays" stays.
- *The League:* the error plate and the empty plate become its door card, in the League's own violet.
- *Check-in:* when the question fails, Iris says "The lights are out. Try a reload." instead of
  asking which gate, and on a laptop the gates stand shut with their lights out. Offline, the four
  answers, the gates and SKIP TODAY go grey and she says "Wait for signal, so it counts!". A tap is still tried, because
  a browser can be wrong about being offline; one that cannot be sent says it did not count. On a
  sideways phone the line gives the offline strip its place. On a phone with no gates up (loading, or failed) her bubble takes its own room in
  the column, because it used to reach up over the board; and each stop on the line is 4 to 8 px
  taller, because the foot of every "IR 7" sign was cut off. On a sideways phone the gate row lay
  over the sound key and took its taps; the key is above it now, and with no gates up Iris, SKIP and
  the key stand beside the board.
- *Home:* while the quests are down Iris keeps waving, because her idle pose has its thumb up.
  Her greeting gives way too: "Not your fault. Reload!", and offline "No signal. Saved work is
  safe." Offline, CLAIM gives up its gold and the chest reads "Needs signal"; a tap on either is
  still tried.
- *The game shell:* the streak pill gives way to the signal pill while offline.

**Unchanged.** The Tutor's failed reply on the board; the waiting room's own "no match" notes for a
search or a lens; the staff room's empty lists; the Eyecon Studio; the OSCE submit error, which is
deliberately not a reload. No backend change.

## Virtual Patients / OSCE Station — LOCKED 2026-06-25
Living Eye selection plate (photoreal cross-section + fundus inset, calibrated pins).
Station: light two-pane CaseSession (checklist ‖ consult, independent scroll), strict
in-order gating (stationGate.ts — only current step unlockable), Moderate-merged
checklist rows, allied-health handover framing (Findings & clinical impression /
Recommendation & escalation — OA/OT/PSA do not diagnose or prescribe).
- **Type-scale + density refine (2026-07-13, user-directed: "enlarge all words in osce
  activity and osce selection, reduce white space significantly")** — CSS-only in
  `aurora.css`, criterion changed: *type scale + spacing density* (structure/gating/
  handover framing untouched). Both OSCE screens read **bigger and denser**: selection
  (`.aurora-cases*`) enlarged page/journey/tier/patient-card type + atlas readout + pin
  labels; activity (`.aurora-station*`) enlarged station title/HUD/patient header/
  checklist phase+step rows/consult bubbles/pane titles/grade card/tray chips/handover
  form/`.aurora-s100-*` debrief — with page/card/step/thread padding, gaps and margins
  trimmed throughout. The shared `.aurora-eyebrow` bump is **scoped** under
  `.aurora-cases`/`.aurora-station` so no other screen changes. **Acceptance when
  refining**: visibly larger type on both screens, WCAG-legible, **390px no-overflow
  preserved** (aurora + station harness assert it); no structural/behavioural change.
- **Filter by topic (2026-07-19, user-directed: "add a filter by topic in virtual patients,
  blends and matches seamlessly")** — criterion changed: *the eye plate is no longer the ONLY
  filter (ricoe C4)*. A quiet horizontal **topic chip-row** (`.aurora-topics` /
  `.aurora-topic-chip` in `aurora.css`, wired in `Cases.tsx`) sits under the journey head as a
  second entry point, driven by the existing role-aware topic-set taxonomy (`set_key`/
  `set_label` + `/api/cases/topics`) — no backend change, no new categories. The plate and the
  chip-row are **mutually exclusive — one active lens at a time** (`caseFilter.ts`, unit-tested):
  picking a topic clears the eye-region and vice-versa. Structure otherwise untouched (difficulty
  tiers, plate/pins, card layout); replaced dead CSS from a prior reverted topic-dropdown attempt.
  **Acceptance when refining**: chips reuse the card-chip/reset-pill tokens, single scrolling row
  (never a wall), 390px no-overflow preserved, mutual exclusion holds (aurora harness asserts).
- **Premium finish, "refine in place" (2026-07-22, user-directed: "make the entire virtual
  patients activity page more sleek and seamless and premium … can be improved way more")** —
  criterion changed: *material finish & craft only* (elevation, radius scale, spacing rhythm,
  motion easing, pane-header alignment, hairline/scrollbar/type finish). The colourful
  warm-patient / cool-examiner identity and **every existing animation are KEPT** — this is the
  chosen "Refine in place" option, NOT calming or reducing the vibrance. CSS-only in
  `aurora.css` (`.aurora-station*`): scoped `--st-*` tokens give all three `.aurora-station-card`s
  ONE glass recipe (concentric radii, layered ambient+contact shadow + a lit top highlight, the
  gradient border retained but thinned to 1px / lower-opacity), the aside patient block gains a
  divider so the three pane-heads align on one baseline, one `--st-ease` drives every transition,
  empty consult/EyeBot panes centre their hint, scroll panes get thin scrollbars, counters use
  tabular numerals. **Acceptance when refining**: (1) one shadow+border+radius recipe across the
  three cards; (2) pane-heads aligned (triptych tops not ragged); (3) 4/8 spacing at ≈today's
  density, **390px no-overflow preserved**; (4) all signature animations still run (mesh, ring
  spin, title flow, reveal shimmer, tick pop, current pulse); (5) tabular numerals + thin
  scrollbars; (6) WCAG-legible, no structural/behavioural change, all test hooks intact, station
  + rotate-gate + aurora asserts green. **Out of scope**: checklist gating/order, the two-pane
  structure, the handover form / debrief flow & copy, the warm/cool colour split, adding/removing
  any animation, backend/API.
- **Clarity, recall & transparency (2026-07-29, user-directed + Branda feedback)** — criteria
  changed: *(1) checklist interactivity — tap-to-tick REMOVED, the checklist is a read-only
  instrument; (2) information disclosure — upcoming steps and the case topic are progressively
  revealed rather than shown at load; (3) attentional state — panes carry an explicit
  active/inactive treatment driven by `data-turn`.* Drivers: students were ticking rows
  instead of doing the work and could not tell where to act; Branda reported the sidebar
  revealed the diagnosis and the tick-boxes replaced recall. The organising split is
  MECHANICS made LOUD (turn spotlight + badge, `?` help on both surfaces, 3-beat first-run
  coach-mark, stuck-valve) vs CLINICAL CONTENT made EARNED (masked future steps, topic hidden
  until the debrief). Turn badges name the CHANNEL only, never a step. New pure modules
  `stationMask.ts` / `stationTurn.ts` / `stationHelp.ts` (unit-tested in CI) own the rules.
  **Acceptance when refining**: checklist rows are never interactive; no future step's action
  text appears in the DOM; `data-turn` matches the gate step; turn badges never contain a step
  number or clinical action; the case `topic` never renders in `.aurora-station-hud` or
  `.aurora-station-mt` before the debrief (the patient's own words may mention it — that is
  not a leak); a student can never dead-end when /observe misses a step; 390px no-overflow
  preserved; station + rotate-gate + aurora asserts green. **Out of scope**: gating order, the
  triptych structure, the warm/cool identity, the handover flow, the two-scheme grade.
- **Help density & briefing frequency (2026-07-29, user-directed: the `?` popup "is too long
  winded and no one is gonna read all that"; the walkthrough "must be on every session and
  look way better and intriguing and aesthetic")** — criteria changed: *(1) help density —
  the `?` card is FOUR one-line facts per surface, not a document; (2) walkthrough frequency
  — feature-first-run becomes every-open; (3) walkthrough register — a page dialog becomes a
  cinematic stage.* The old `?` ran seven ~45-word sections (~330 words) and the coach-mark
  fired once ever behind `eyebot_station_coach_seen`. Now `StationCoach` → **`StationBriefing`**
  with **no storage key at all**, four beats (checklist · patient · EyeBot · handover) that
  **auto-advance every `BEAT_MS`** over a near-black stage while the spotlit pane stays lit;
  `?` becomes a five-second glance whose primary action is **"Replay the walkthrough"**.
  Playing every time is paid for with escapes: hover pauses, any click/key hands over control
  permanently, a blurred tab holds, reduced motion drops auto-advance to manual, and
  Skip/Escape/clicking the stage leaves in one action (WCAG 2.2.2). `shouldAutoAdvance()` in
  `stationHelp.ts` owns that rule and is unit-tested. **Acceptance when refining**: no
  "seen"-flag may gate the briefing (station_assert reloads and expects it back); every help
  body ≤110 chars and ≤400 per surface; exactly four sections per surface and four beats; the
  card never overlaps its own spotlight and never leaves the viewport (placement is
  below → above → **beside**, since full-height panes fit neither above nor below); the stage
  dim measures ≥0.75 alpha while the anchored scrim stays transparent — both are
  load-order-fragile (the old tour's styles shipped after `aurora.css`, so station spotlight
  overrides need doubled selectors); the anti-spoiler rule still holds — no help text or beat names a
  clinical action. **Out of scope**: the first-login tour, the `/cases` surface's
  own walkthrough (it has none — `?` only), gating order, the two-scheme grade.
- **Beat cadence (2026-07-30, user-directed: the walkthrough is "too short, flash by before i
  can read finish")** — criterion changed: *`BEAT_MS` 2600 → 5200.* Nothing else moves: still
  four beats, still every-open, still the same escapes. 2600ms was set to keep a veteran from
  being held hostage, and it did — but it priced a beat at "read one line" when a beat is a
  title *plus* a line (~19 words) and the eye must also travel to the spotlit pane and back.
  A veteran now leaves via Next → / Escape (one action, already required above) instead of the
  timer being tuned for them. **Acceptance when refining**: `BEAT_MS` stays in 4.5s–7s
  (`station_help_logic.mjs`); the rail's CSS fallback `var(--beat-ms, …)` and
  `station_assert.mjs`'s auto-advance timeout (one beat + slack) both track the constant —
  a stale fallback silently desyncs the rail from the timer it is meant to read out.
- **Dual-source steps (2026-08-04, user-reported: "check allergy … just states examination
  performed, doesn't show if got allergy or not, and checklist says check emr / ask patient,
  but needs to be both")** — criterion changed: *a manual chip is no longer always the WHOLE
  step.* A checklist row that needs a patient-facing half the panel cannot supply
  (`examination_actions.dual_kind` — `"ask"` for the two drop checklists' CRITICAL allergy row,
  `"identity"` for the hygiene-fused row below) has that STEP in the chip's `also_ask_steps`,
  and the chip is only its **panel half**: it marks itself half-done (amber,
  `data-half="record"`, ◐, disabled) without ticking, while the consult supplies the rest via
  `/observe`. Consequently a dual step is the one manual step that does **not** lock the
  patient composer and is **not** hidden from the examiner — locking it made the step
  impossible to finish, and hiding it made a critical step untickable (×0.6 safety cap)
  forever. `lib/dualStep.ts` owns the AND and is unit-tested; both halves may arrive in either
  order. **Amended 2026-08-04 (all-checklist sweep)**: dual-ness is per **STEP**, not per chip,
  and the panel half is whatever finishing that chip means. "Perform hand hygiene **and**
  confirm the patient's identity…" (Amsler #1, Ishihara #1, both critical) ticked on the
  hygiene click alone, and hand hygiene RECURS at step 13 from the same merged chip — a
  per-chip flag would strand that ordinary step waiting for an identity confirmation nobody
  will ever say. Its panel half is also an **assessed technique**, so it is recorded when the
  typed technique is confirmed, not on the click (`quick: false`), and the hint names the
  *kind*'s outstanding half. **Acceptance when refining**: the half-done state is explained in
  words, not colour alone (`[data-testid="dual-hint"]` names the OUTSTANDING half for that
  kind, ≤110 chars, no step number, no clinical content — the anti-spoiler rule still holds);
  the panel half alone never ticks a dual step and the consult half alone never does either;
  an ordinary step sharing a merged dual chip still ticks on its own; the composer stays live
  while a dual step is the gate; the amber survives the pane's blue chip override (assert the
  **settled** computed colour — `.aurora-pchip` transitions `background`, so a one-shot read
  measures the transition and fails a working rule); every case whose checklist has the
  allergy row carries an authored `history.allergies` (`test_allergy_record_authored.py` fails
  closed). **Out of scope**: which steps are manual vs verbal otherwise, gating order, the
  two-scheme grade, the skip valve's own semantics.
- **A chip reveals only what it performs (2026-08-04, same sweep)** — criterion changed:
  *`reveal_text` is no longer whatever keyword the step text happens to contain.* A finding
  belongs to the chip that produces it (`examination_actions.FINDING_LABELS`), so
  "Check doctor's order for **visual acuity**…" no longer hands over the VA at step 1, and
  "Print out 4 Maps **Cornea** Topography" no longer shows the slit-lamp findings. 110 of 167
  reveals across the 140 stations were such leaks. **Acceptance when refining**: the sweep in
  `test_reveal_source.py` stays green (no chip reveals a family it is not mapped to, in any
  checklist), the performing chips keep their reveals, and a new finding family must be mapped
  deliberately — an unmapped one reveals nowhere. A chart-side reveal that is not an
  examination finding (the allergy record) comes from authored case data, and an unauthored
  field reveals **nothing** rather than implying a clinical negative.
- **The grade is 40/30/30, and the grader marks to a COMPETENT standard (2026-08-04,
  user-directed: "40 30 30 … include checklist as the 40", "make the osce scoring lenient but
  still reasonable and constructive, right now it is very hard to pass even for the trainers
  who tested the app")** — criterion changed: *the two-scheme grade above is SUPERSEDED* (the
  three amendments that list it as out of scope predate this). **Checklist coverage 40** ·
  Consultation & Technique 30 · Clinical Judgement & Safety 30, all still emitted by
  `station_score.py`, which owns the formula — the debrief renders three cards off `*_max` +
  `breakdown`, never its own arithmetic. Coverage is **plain**: a critical step is one step
  here and is punished a second time, and only a second time, by the ×0.6 gate on Judgement. A
  case with **no** resolved checklist awards the full 40 — a data gap must not cap a student at
  60. Two causes were fixed, not one: dropping the checklist to zero (2026-06-26) meant a
  student needed 6/10 from the grader on all four domains to reach the 60 pass line, and
  `rubric_prompts.py` anchored only HIGH (8-10) and LOW (1-4), so the whole 5-7 band was
  undefined and ordinary competent work drifted to the low anchor. Trainers could not pass
  their own stations. Every domain now carries a **COMPETENT PASS (5-7)** anchor written as a
  pass, and the prompt sets a competent-not-perfect standard and resolves a between-bands
  performance **upward**. There is exactly ONE verdict vocabulary — `station_score._verdict`
  on `score_100`. The grader's own `overall_feedback` sentence banded the raw /40 on its own
  Excellent/Good/Satisfactory scale, so it disagreed with both `score_100` and the
  `total_score` shipped beside it; it was never rendered anywhere and was deleted end to end
  on 2026-08-04.
  **Acceptance when refining**: the three buckets always sum to the headline `score_100`
  (`test_station_score_breakdown.py`) and coverage is worth exactly 40 at the /submit boundary
  (`test_checklist_in_score.py`); leniency never dissolves the bottom of the scale — every
  domain keeps a LOW anchor awarding 0-4, a missed red flag stays low, and the scope-of-practice
  and "do not infer" guarantees hold (`test_rubric_calibration.py`). Note that **skipping a step
  now costs marks** (`skipped_steps` are subtracted from `performed` at the endpoint), and a tick
  is partly AI-driven — verbal steps auto-tick via the `/observe` examiner. **Out of scope**: the
  60 pass line, the 85/70/60 verdict bands, `total_score = round(score_100 × 0.4)`, the ×0.6
  safety cap, and the Lumens reward curve.
- **The session record: truthful, and loud about what didn't happen (2026-08-04, user-reported:
  "i only did 15/16 but it stated i completed all checklist steps … when student dont know or
  cannot complete checklist item red and exclamation mark the entire point in the activity page
  and report")** — criteria changed: *(1) the downloaded report's LEDGER outranks its PROSE;
  (2) "Missed or lacking" may never be empty; (3) an unfinished step is an alarm, not a
  footnote; (4) the report is a print-first document, not a styled web page.* The debrief was
  free text nothing checked, so a station with a step outstanding could be congratulated on
  completing every step while the one column the student came for read "— none —".
  **`sessionExport.ts` rebuilt**: masthead + inline-SVG score ring (SVG survives a print with
  background graphics off; a conic-gradient does not), an **at-a-glance ledger** of four tiles
  computed from the record and placed above anything a model wrote, a **bucket-agnostic** grade
  section (`ScoreBucket[]` — the report renders whatever the grade is made of and hardcodes no
  weighting, so a re-weighting is a change at the caller alone; the 40/30/30 amendment above
  landed through it as a third entry in `CaseSession.scoreBuckets()`, with no change to the
  report), pace, coach debrief, phase-grouped
  checklist, transcript appendix. New `stationTimer.paceRead()` reads the clock CROSSED WITH
  coverage — the same elapsed time means "excellent" on a full checklist and "an unfinished
  station" with steps outstanding. New `stationMask.stepMark()` owns the glyph rule for both
  surfaces. Backend `tools/cases/coaching_truth.py` (pure, unit-tested) strips a completion claim
  the ledger contradicts and synthesises a grounded "Missed or lacking" line when the model
  returns none — never a restatement of an unticked row, since the report already prints every
  one of those. **Acceptance when refining**: the performed-of-total count is computed from the
  checklist data and appears above the coach block; no document may read as full coverage while
  `done < total` (`session_export_logic.mjs` + `test_coaching_truth.py` assert both); "Missed or
  lacking" is never `— none —`; every not-done row carries `!` **and** words (`NOT DONE` /
  `unable to complete` / `not performed`) as well as red, so nothing is lost to a mono print or
  to anyone who can't separate the two reds; the report stays self-contained (no external asset
  fetch) and prints A4 with **zero horizontal overflow at the 711px content box**; a case with no
  `estimated_minutes` degrades to the bare elapsed time rather than inventing a verdict.
  **Out of scope**: the grade formula and its weighting, gating order, the two-pane structure,
  the handover flow, the skip valve's own semantics.

- **A step must be reachable in the channel it actually needs (2026-08-06, user-reported:
  "for items that are manual, for example bring patient to doctor for follow-up, they are not
  listed in the manual panel, and when i try to complete the step in convo panel, checklist
  impossible to tick, i want it to be only in manual panel")** — criterion changed: *`kind`
  is no longer "manual if the label is on the allow-list, verbal otherwise"; a step's channel
  must match what performing it physically requires.* `kind` DEFAULTS to verbal, so a
  physical step lands there silently, and the consequence is terminal: `/observe` grades the
  student's words **to the patient**, and no sentence to a patient constitutes walking them
  to the doctor or demonstrating a tonometer's features. The only way past was the skip
  valve, which is subtracted from the score — a guaranteed lost mark for work the student
  really did. `test_action_panel_completeness` only ever asserted a step had *a label*, never
  that its channel was survivable, so all of this passed. Four shapes were stranded:
  **Doctor to examine** (7 cases), **Demonstrate knowledge** (26, assessed against the
  examiner and so `quick: false`), **Select intervention** (9, split out from "Learning
  barriers" — identifying a barrier is conversational, choosing the intervention is not),
  and the big one below. **Acceptance when refining**: `test_physical_steps_are_never_verbal_only`
  and the all-checklist sweep beside it stay green; a new physical shape adds a marker there
  rather than being discovered by a student losing a mark.
- **Identification is DUAL, and it is 117 of 155 cases (2026-08-06, same report: "not limited
  to my listed examples")** — criterion changed: *the dual-source rule above had two shapes;
  it has three, and the third is the app's most common CRITICAL step.* "Identify the correct
  patient … and check the patient's identity **against medical record/EMR** using at least 2
  identifiers: Patient Name, …" names both channels exactly the way the allergy row does —
  you cannot read a chart by talking, and you cannot get a patient's name off a chart by
  reading it — but it ticked from the consult alone, so the EMR half was never once required
  of anybody. Now `dual_kind` returns `"identity"` for it (a RECORD token **and** an
  identity-check token, so "Introduce self … and verify the patient's identity", which names
  no chart, stays plain verbal), the chip is `quick` (one click reads the record; the
  ASSESSED half is the question, graded by `/observe`), and it reveals the chart identifiers
  from authored case data — an unauthored patient reveals **nothing**, the same fail-closed
  rule as the allergy record. The hazard this creates is the mirror image of the bug:
  `_CHART_CONDITIONAL_LABELS` exists because an identify step naming no chart would become a
  manual-**only** chip, which locks the patient composer and makes asking impossible.
  **Acceptance when refining**: `test_no_identify_chip_is_ever_manual_only` and
  `test_identify_patient_stays_visible_to_the_examiner` stay green — a dual step excluded
  from `examiner_excluded_steps` is 117 cases pinned to the ×0.6 safety cap forever, and one
  excluded from `panelOnlySteps` is 117 cases whose patient half cannot be done at all.
- **The spotlight follows the OUTSTANDING half (2026-08-06, user-reported: "the spotlight to
  convo panel and manual panel is not accurate or responsive")** — criterion changed: *`turn`
  is a function of the gate step AND, on a dual step, of which half is still owed.*
  `stationTurn` took `manualSteps`, which deliberately EXCLUDES dual steps, so a dual step
  fell through to `"patient"` — dimming the EyeBot pane that holds the chip the student still
  owes (inaccurate), and never changing when a half landed, because the answer never depended
  on either half (unresponsive). Now: neither half → `data-turn="both"`, which matches none
  of the dimming selectors so both panes stay lit and pulse in their own identity colour;
  record half in → `"patient"`; asked half in → `"eyebot"`. `lockComposer` is **returned by
  `stationTurn`** rather than inferred as `turn === "eyebot"`, because a dual step now
  produces an eyebot turn and locking there would make the half the student owes impossible.
  **Acceptance when refining**: `SKIP_AFTER` keeps a `both` entry (a missing one reads as
  `attempts >= undefined` → the way out is never offered and the student is stranded on the
  one step shape with two ways to go wrong); the badge still names the CHANNEL only; both
  panes carry the badge on a dual turn; station_assert proves the spotlight MOVES in both
  orders and that the composer survives the eyebot turn.
- **The technique grade marks competence, not recall (2026-08-06, user-reported: "some
  procedures that require steps are too strict and hard … not realistic for student to list
  down all 7 steps of hand hygiene, so if student just types something like 7 steps hand
  hygiene they should be able to get the full marks")** — criterion changed: *"strong"
  stops meaning "recited every model point".* Three edits, all in `action_model_answer.py`:
  (1) naming a CURATED standard covers all of it (`_STANDARD_NAMES`) — a fixed protocol is
  learned by name, and only curated standards can be claimed this way, so a case-specific
  rubric answer still has to be described; (2) a `Step N:` prefix is stripped before
  salience, since the scaffolding made every point of a numbered protocol two tokens harder
  to cover; (3) `strong` is `_COMPETENT_RATIO` 0.6 of the points, never fewer than one —
  the same calibration the 40/30/30 amendment applied to the AI grader, which had left the
  longest model answers the hardest stations. `_EXAMINER_SYSTEM` gets the matching clause for
  the conversational side (enumerated sub-items are guidance for the assessor, not a script).
  **Acceptance when refining**: leniency never reaches the bottom of the scale — "I washed my
  hands" is still not a technique, `"7 steps"` is not a skeleton key for an unrelated
  procedure, and the examiner's three EVIDENCE guards (never on mention, never on a "would",
  never because the PATIENT said it) survive verbatim; a `strong` verdict with a point still
  missing NAMES it rather than claiming full coverage.
- **A completed patient stops being in the way, and stops paying (2026-08-06, user-directed:
  "when student finish the virtual patient case, make sure that it is listed at the
  bottom/last with a tick badge and grey off to signify completed, and their second attempt
  does not earn them lumens … if not student can just farm the same case over and over
  again")** — criterion changed: *the journey is difficulty tiers alone; it is now difficulty
  tiers **then** a trailing Completed section.* `CaseInfo.completed` was already computed for
  the tier gate at `GET /api/cases` and thrown away. `journeySections` (pure, unit-tested)
  pulls passed cases OUT of their tier into a ticked section at the very bottom — greyed and
  desaturated, never disabled, because replaying one is good practice. On the wallet side the
  per-case high-water mark alone still paid the DELTA, so scraping a 60 and returning for a
  100 was a second payday on one case; a case the student has **passed** now pays 0
  permanently, with the high-water mark still governing everything before a pass.
  **Acceptance when refining**: "completed" means **passed**, not "attempted", in BOTH places
  and through the same `_row_passed` predicate — a card reading "Completed" while the wallet
  still pays is the farm this closes, and greying a *failed* attempt (or refusing to pay for
  the eventual pass) would punish the student who most needs to go back in; a locked case is
  never completed; no patient is lost by the regrouping (`caseFilter_logic.mjs` asserts the
  set is preserved); the state is carried in WORDS as well as colour.
  **Out of scope**: the reward curve itself, the forfeit penalty, the tier unlock gate.

## Branding / Selena surfacing — LOCKED 2026-07-06 (ricoe §6.6)
**Amended 2026-07-11 (Mono-logo lock)**: the EyeBot **mark** in this lockup (and in
`BrandSplash`) is now the **mono `<Logo>` glyph** — solid black on light / white on dark, no
colour, no halo — NOT the mascot. `dark` now also flips the EyeBot mark to white. The living
Iris **mascot** is unchanged wherever it's a *character* (Home greeting, the Tutor
dancing-Iris video below, reply bubbles). Criterion changed: *what serves as the mark*
(mascot → mono corporate mark); wordmark + divider + SNEC layout unchanged. The mascot-mark
idle/halo below is retired for this lockup.

**Direction**: the **EyeBot + SNEC co-brand lockup** appears on *every* page. The shell rails
carry it; the rail-less / immersive surfaces (Tutor landing + conversation, Flashcards,
daily Check-in) each render their own complete lockup — a **lone SNEC mark is never a
lockup**. The canonical lockup is `CoBrand.tsx`: the **living EyeBot mascot mark** (the
Selena/Iris one-eyed mascot, `/brand/iris.png`) + "EyeBot" wordmark + hairline divider +
SNEC mark. The mascot mark is **alive** — a subtle CSS-only idle (gentle breathe + a
breathing Gemini-gradient halo), frozen to a faint static halo under reduced motion. The
brand mark is always the **default** Selena, never a student's customised avatar (matches
the Tutor reply-avatar rule, ricoe A3). `dark` inverts the (white-bg) SNEC mark on dark
surfaces.
- **Acceptance criteria when refining**: every rail-less surface renders BOTH an EyeBot
  mark and a SNEC mark (a full lockup); the mascot mark has a tasteful idle that freezes
  under `data-motion=reduce` / `prefers-reduced-motion`; the Tutor landing lockup reads
  native to the "Mono + Electric" ivory surface (no bolted-on chip); WCAG-legible, no
  layout shift, 390px-safe.
- **Waving Selena on the Tutor landing (2026-07-06)**: the Tutor greeting (`TutorLanding`)
  shows a **waving Selena** above the hello. It MUST be the **same `iris.png` mascot as the
  Home greeting card** — identical look (Caleb, 2026-07-06: the flat vector `<Selena>` engine
  looks nothing like the homepage raster; use the raster) — given a **whole-image wave** (a
  tilt burst pivoting near its base, `transform-origin: 50% 92%`) + a gentle bob, with a
  floor shadow to ground it (`.tl-iriswrap`/`.tl-irisfloor`/`.tl-iris`, keyframe
  `tl-iris-wave`). It's the **default** mascot, never a student's custom (matches ricoe A3 /
  the reply-avatar rule). CSS-only; **frozen** under reduced motion. (The layered-vector
  `<Selena>` engine stays the customisation/preview renderer — it is NOT the branding mascot.)
- **Out of scope**: Login (mono `<Logo>` mark only — see the Login lock amendment). The
  **logo → animated Selena hero raster** was delivered as its own brief (see the "Animated
  Selena hero logo" lock, 2026-07-07); the mono rail + favicon logo (now the refined eye
  glyph, see the Mono-logo lock) is preserved.
  Uniforms excluded (ricoe §2).
  No redesign of any locked surface; the convo-header eye avatar keeps its own charging-
  ring/blink life.

## First-run Selena onboarding — LOCKED 2026-07-06 (ricoe §7)
**The tour in front of it is "Bring it into focus" (2026-12-29).** This lock keeps the Studio gate.

**Direction**: a student who has **never customized** their Selena (`avatar_config` null →
`GET /api/avatar` returns `customized: false`) is routed **once**, on their first authenticated
visit (after check-in), into the existing gamified **Selena Studio** in a **`welcome` mode**
(`/studio?welcome=1`) — "Meet Selena … let's make her yours". The gate lives in `CheckInGuard`
(the same chokepoint as the check-in gate; students only, never staff, exempts `/studio`). Saving
(or **Skip for now**) returns to home; both set a local `eyebot_selena_onboarded` flag so the gate
never nags again, and a save flips `customized` server-side (the real source of truth). An **"Edit
Selena"** entry lives on the **leaderboard** thereafter (Profile already links Studio; the home
greeting-card entry was **removed 2026-07-10** — see the Home greeting-card simplification refine).
- **Acceptance criteria when refining**: null-avatar student is redirected to `/studio?welcome=1`
  once; a customized student (or one who skipped) is **never** redirected (show-once invariant —
  regression-tested for the repeat case); the gate never loops on `/studio` and never blocks staff
  or the check-in flow; Save/Skip in welcome mode return to `/homepage`; the Edit-Selena entry
  (leaderboard) routes to `/studio`; WCAG-legible, 390px-safe.
- **Out of scope**: the Studio builder itself (locked, gamified one-per-page — reused as-is); the
  paid 3D portrait (fires on save as today); staff.

### AMENDMENT 2026-07-13 — Eyecon rename + MANDATORY first-login + instant preview + surface restriction
Supersedes the criteria above (skip flow, `eyebot_selena_onboarded`, Profile Studio link,
"Edit Selena" leaderboard entry) and the *Custom Selena surfaces* lock.
- **Rename**: the customizable avatar is **Eyecon** (not Selena) across the student-facing product —
  component/file names (`<Eyecon>`, `EyeconStudio`, `EyeconLogo`, `EyeconBadge`,
  `EyeconGreetingLoop`, `EyeconMenu`), CSS classes (`.eyecon-*`, `.hm-eyecon*`), test-ids
  (`eyecon-logo`), and all user-visible copy. Intentionally kept as legacy (user-invisible): the
  Supabase `selena-avatars` bucket, the `greeting-selena.*` loop binaries, `/api/avatar` + the
  `avatar_config` column, and Python-side comments.
- **Mandatory & unskippable**: the first-run gate now keys off **server truth only**
  (`avatar.customized === false`) — the local skip flag is deleted. A student who hasn't created
  their Eyecon is forced into `/studio?welcome=1` and **cannot reach any feature page** until they
  **Save** (the only exit). There is **no "Skip for now"**.
- **One-time / locked**: once `customized === true`, `/studio` redirects to `/homepage` — the
  Eyecon is created exactly once and can **never** be re-customized (dev-always mode exempt). **All
  "Edit Eyecon/Selena" entry points are removed.**
- **Instant preview + vibrant Studio**: every tap updates the hero live (last-touched feature tile
  swaps in; colour axes light a ring + body/eye/blush hue echo), fixing "no response / shows
  default". `<Eyecon>` gains a **representative-tile fallback** so a saved look shows customized even
  without the paid render. Studio styling is a **vibrant warm "sunset arcade" character-select**
  (scoped `--st-*` palette, conic hero frame, chunky tiles, springy pops) — explicitly **no
  kart/racing/Mario motifs**; reduced-motion aware; 390px-safe.
- **Surfaces (restricted)**: the customized Eyecon appears **only** in (a) the **home top-right
  button** (opens a popover: Change password + Log out) and (b) the **leaderboard**, plus the
  **nav-rail chip** as **display-only** (no navigation). The **Profile screen + `/profile` route are
  removed**; staff change-password/sign-out live on the Console rail. The Home greeting stays the
  **default brand mascot**, never the custom Eyecon.
- **Acceptance when refining**: uncustomized → forced/unskippable welcome Studio, blocked from
  dashboard/features; no Skip control; customized → `/studio` redirects home; a tile tap swaps the
  hero `<img src>`; home button opens the popover; leaderboard renders the fallback tile from
  `avatar_config` and carries no Edit control. Regression-tested in `frontend/tests/eyecon_assert.mjs`.

### AMENDMENT 2026-07-14 — Eyecon Studio is a fixed PRESET LIBRARY (no layered customization)
Supersedes the *builder* interaction above (per-axis steps, colour swatches, layered compositing,
"one of N combos"). From my brief ("create a long, expanded library of preset Eyecons…
they click the one they want and that is their Eyecon, fixed, no customisation… use what you
already generated in past sessions, do not regenerate").
- **Library, not builder**: `/studio` is now a single scrollable gallery of **every pre-rendered
  character tile already committed** under `frontend/public/avatar/tiles/<category>/<id>.webp`
  (~103 across outfit · topper · glasses · mouth · eyeShape · lashes · accessory), grouped by
  category, plus a leading **Classic** (the default mascot). The student taps **one**; that is their
  Eyecon. **No mixing, no colour/shape/axis pickers, no regeneration** — the tiles are the ~105 paid
  renders from past sessions, reused as-is.
- **Storage = a portrait ref**: a pick saves `avatar_config.portrait = "<category>/<id>"` (JSONB,
  **no migration**), validated **fail-closed** against the `PORTRAIT_TILES` catalog in
  `tools/avatar/parts.py` (rejects unknown ids, path traversal, non-strings). Categories may be
  prop-only (`glasses`/`lashes`/`mouth`) with no compositor layer art — the ref carries them anyway.
- **Render**: `<Eyecon>` renders `config.portrait` as one baked `/avatar/tiles/<ref>.webp` image;
  absent ⇒ it composites the axes as before (backward-compatible — old composite configs still work
  on the home button + leaderboard, which pass the full `avatar_config` through unchanged).
- **Kept from the prior lock**: the mandatory unskippable first-run welcome gate (Save is the only
  exit), the one-time re-customization lock for students (staff may re-open), and the restricted
  surfaces (home button + leaderboard). `PORTRAIT_TILES` is kept in lockstep with the committed
  files by `tests/avatar/test_portrait_tiles.py`.
- **Acceptance when refining**: `/studio?welcome=1` shows the gallery (>50 tile cards); tapping a
  card swaps the hero to that baked image and arms Save; Save persists `portrait` and the pick shows
  on the home button + leaderboard. Regression-tested in `frontend/tests/eyecon_assert.mjs` (C).

### REFINE 2026-07-14 — "Eyecon Studio" arcade restyle + edit-anytime + merged roster + save→home
Refines the presentation and the re-editing rule of the preset library above;
the storage model, fail-closed validation, and mandatory first-run welcome gate are **unchanged**.
- **Criterion changed — "Library" → "Studio" wordmark**: the header/copy is renamed **Eyecon Studio**
  (no longer "Eyecon Library"), set as a beautifully-designed **Bricolage** wordmark (hot sunset
  gradient + gold 3D underprint + shimmer + twinkle) with a fun, high-energy pitch that emphasises
  *having fun while learning*.
- **Criterion changed — one merged section, no category headers**: the per-category `.lib-head`
  headers are **removed**; every character (Classic + all ~103 tiles) lives in **one** `.lib-grid`,
  headed by a big in-your-face **"Choose your fighter"** rally line (`.lib-rally`) + a short kicker.
- **Criterion changed — fill the width**: `.studio-wrap` widens to `min(1360px, 100%)` and the body
  is a desktop two-column **character-select** (sticky `<Eyecon>` preview `|` full-width roster), so
  the roster fills the side whitespace; single-column and 390px-safe on phones.
- **Criterion changed — edit ANYTIME (supersedes the one-time lock)**: re-editing is now **unlimited
  and free** (client-composited tile, **no paid render**). The `CheckInGuard` student re-customization
  bounce is **deleted** — any authenticated user (students included) may re-open `/studio` anytime; the
  **only** gate left is the first-run welcome force. Every user gets an **"Edit Eyecon"** entry in the
  home popover (`EyeconMenu`). *(This reverses the "created exactly once / all edit entries removed"
  clause of the AMENDMENT 2026-07-13.)*
- **Criterion changed — save → home**: **every** save (first-run or a later remix) briefly celebrates
  then routes straight to `/homepage` (was: only welcome-mode returned home).
- **Acceptance when refining**: header reads "Eyecon Studio"; a single `.lib-grid` with **no**
  `.lib-head`; a customized student can open `/studio` and is **not** bounced; the home popover shows
  "Edit Eyecon" → `/studio`; save routes to `/homepage`; the first-run welcome gate + no-skip still
  hold; WCAG-legible, 390px-safe. Regression-tested in `frontend/tests/eyecon_assert.mjs` (A/B/C/D/F).

### REFINE 2026-07-28 — roster cull + one rename (my call)
Refines **only the contents of the roster**; the Studio's presentation, storage model
(`avatar_config.portrait`), fail-closed validation, and first-run welcome gate are **unchanged**.
- **Criterion changed — "~103 tiles across outfit · topper · glasses · mouth · eyeShape · lashes ·
  accessory"** → **83 tiles across outfit · topper · mouth · eyeShape · lashes · accessory**. The
  whole **`glasses` category is retired** (all 15 spectacles), plus `mouth/laugh`, `mouth/ooh`, and
  `lashes/cyber|glam|natural` (lashes keeps butterfly + feathery). The art is **deleted**, not
  merely delisted, so a delisted look can never render.
- **Criterion changed — no two roster labels read alike**: `accessory/sparkles` is renamed
  **`accessory/fairyDust`** ("Fairy dust"). Humanized it sat beside `eyeShape/sparkle` ("Sparkle")
  as two near-identical labels on two different characters. The rename runs through **both**
  catalogs in `parts.py` (the compositor axis and the portrait tile), the prompt phrase in
  `portrait.py`, and both art files (`tiles/` + `overlay/`) — `tests/avatar/test_tiles.py` couples
  the axis ids to the tile filenames, so a half-rename fails the suite.
- **Prop-only categories** are now `lashes`/`mouth` (was `glasses`/`lashes`/`mouth`).
- **Stale saved picks**: a student holding a retired ref keeps `customized: true` and falls back to
  the default mascot (`_resolve_config` logs `avatar_config_corrupt`) — never a broken tile. They
  can re-pick anytime; the Studio is edit-anytime.
- **Acceptance when refining**: the gallery still shows >50 cards; no spectacles, "Laugh", "Ooh",
  "Cyber", "Glam" or "Natural" card anywhere; exactly one "Sparkle" label. Guarded by
  `tests/avatar/test_portrait_tiles.py` (`test_retired_looks_are_gone`,
  `test_sparkles_renamed_so_labels_are_distinguishable`, plus the catalog↔disk parity test).

## Selena preview renderer — raster-composite, LOCKED 2026-07-07 · SUPERSEDED 2026-07-08
**Superseded 2026-07-08** by *Custom Selena surfaces* (below): client-side raster compositing
was removed (`renderSelena.ts` deleted, seamless-custom spec) — a student's look is now ONE
transparent AI render, and the **Selena Studio** became a **loadout** builder (the **hero** shows
only the saved render or the default mascot; picks dock as **tiles** in a **tray**; Save fuses a
new render). The original raster-composite direction is retained below for history only.
**Direction**: the instant `<Selena>` preview is composited **on top of the real homepage
raster** (`/brand/iris.png`), not drawn as flat vector — my non-negotiable
("identical to the selena in the homepage", 2026-07-07, after rejecting two vector looks).
The raster is the SVG base layer; customizations apply as scoped recolors + sticker overlays:
bodyColor = hue/sat/gamma filter with the eyeball repainted from the original (sclera and
highlights stay true), irisColor = the same tint clipped to the measured iris circle,
eyeShape = body-matched lids clipped to the eyeball, mouth = skin patch over the baked smile
plus a drawn mouth, everything else = remapped sticker overlays (`renderSelena.ts`).
- **Acceptance criteria when refining**: the DEFAULT config renders pixel-identical to the
  Home greeting mascot (it IS iris.png — default lashes are `none` to match); every axis id
  in the backend registry stays handled (typed-Record parity guard must compile); recolors
  keep the painterly look (whites stay white, pupil stays black — gamma, never linear);
  overlays stay anchored to the measured raster geometry (eye centre ≈ 234,234 in the 512px
  source); free/instant/deterministic — no AI in the preview loop.
- **Out of scope**: the paid per-config 3D portrait (D12, unchanged — still swaps in after
  save); the D11 curated sprite library (largely superseded by this: the base already IS the
  3D art; revisit only if extras need painterly treatment).

## Custom Selena surfaces (LOCKED 2026-07-08 · amended 2026-07-10)
A student's Selena is ONE AI render of the whole look — transparent, anchored to
iris.png — shown by the raster-only `<Selena>` component. No client-side part
compositing anywhere (vector stickers over the raster were rejected as ugly,
2026-07-08). Every fallback path is the default `/brand/iris.png`. The custom
render is shown in **Selena Studio + the leaderboard**; brand surfaces
(SelenaLogo, CoBrand, splash, rails, favicon, login) stay the DEFAULT mascot.
Spec: docs/superpowers/specs/2026-07-07-selena-seamless-custom-design.md.
- **Amended 2026-07-10 (come-alive spec)**: the **greeting card now hosts the
  DEFAULT living mascot for every student** (CSS-alive `<SelenaLogo>`; an optional
  baked **Veo** loop swaps in when installed via `<SelenaGreetingLoop>`), **not**
  the custom render (my call, 2026-07-10, "greeting Selena default from now
  on"). `GreetingHero` no longer takes `portraitUrl`. The custom render is
  unaffected on Studio + the leaderboard; all other brand surfaces unchanged.

## Animated Selena hero logo — LOCKED 2026-07-07 (logo→raster brief)
**Direction**: a **living Selena mascot logo** on three hero surfaces — the Home
greeting, a new full-screen **Splash/loading** screen, and the **CoBrand** lockups —
driven by CSS choreography over **3 paid Nano-Banana-flash pose frames** (`wave`,
`cheer`, `groove`) anchored to `iris.png` (`reference=True`), plus the existing
`iris.png` reused free as the `rest` frame. The component is `<SelenaLogo>` (two
stacked rasters: rest + one pose that cross-fades on a beat) with a live CSS
"EyeBot" wordmark — never baked into a raster. The **mono Spark-Eye** mark
(`Logo.tsx` / `icon.svg`) stays **unchanged** in the rails + favicon / PWA icon;
**Login** stays untouched.
- **Flash can't emit alpha** (D12): poses render opaque on flat chroma-green
  (`#00B140`) and are keyed to transparency + normalised to 512² by a **dev-only**
  PIL pipeline (`tools/brand/keying.py`) so they register with `iris.png`. Fallback
  if a pose halos: place it on a soft circular chip (as the OSCE faces do).
- **Motion** (CSS-only, frozen to static `rest` under reduced motion): Home = calm
  bob + a ~9s wave beat; Splash = continuous groove; CoBrand = restrained breathe +
  a rare ~12s cheer-blink. A missing/failed pose degrades to the calm rest mascot.
- **Approved prompt contract** — flash (`gemini-3.1-flash-image`), `reference=True`:
  > "The same one-eyed EyeBot mascot as the reference image — a soft, rounded,
  > hairless teal-and-cream character with a single large friendly eye and a calm
  > gentle smile, identical proportions, colours, and rendering to the reference.
  > `<pose line>`. Full body centered, plain flat solid chroma-green (#00B140)
  > background, soft even lighting. No text, no border, no watermark, no extra
  > characters."
- **Acceptance criteria when refining**: every surface reads identical to homepage
  `iris.png` (rest IS iris.png); poses keyed + 512²-normalised so swaps don't jump;
  all motion freezes to static rest under `prefers-reduced-motion` / `data-motion=reduce`;
  wordmark is live text; mono Spark-Eye rails + favicon and Login unchanged;
  WCAG-legible, 390px-safe, no layout shift. Regenerate a pose with
  `python tools/brand/generate_poses.py --generate --only <id>` then `--install`.
- **Out of scope**: rails / favicon / PWA icon (mono stays); Login; flipbook
  sequences; any new API/DB/runtime AI; the student-customisation `<Selena>` preview
  renderer (unchanged).

## OSCE patient faces — LOCKED 2026-07-07 (ricoe §8 paid art)
**Direction**: every OSCE virtual patient shows a warm, **semi-realistic** archetype face in
the consult pfp (`PatientChat`) + the station patient card (`CaseSession`), **deterministically
mapped** from the case's patient demographics — never a per-patient unique render. A curated
library of **26 faces** keyed by ethnicity × gender × age-band (+ 2 children), generated once via
**Nano-Banana flash** and committed as static `.webp` under `frontend/public/patients/`. The
classifier (`tools/patients/archetypes.py`) is the single source of truth; the cases API serves the
face path on `CasePatientInfo`; the pfp **falls back to the generic talking-head SVG** when a face
is absent (nothing depends on the asset existing).
- **Archetype axes**: ethnicity {Chinese, Malay, Indian} × gender {male, female} × age-band
  {young 18–39, middle 40–59, senior 60–74, elderly 75+} = 24 adults, + `child_boy`/`child_girl`
  (age < 16, ethnicity-agnostic) = 26. Ambiguous/Eurasian names default to Chinese (SG's largest
  group), logged — a conservative, default-safe heuristic, never a wrong guess that crashes.
- **Style**: warm, softly-rendered semi-realistic portraits — photo-like, dignified, plain
  warm-neutral background, head-and-shoulders, front-facing; **not** hyperreal, **not** cartoon.
  Culturally appropriate dress renders naturally (tudung, songkok, batik, sari).
- **Approved prompt contract** (recorded per the generated-imagery standing rule) — Nano-Banana
  flash (`gemini-3.1-flash-image`), `reference=False` (patients are NOT the Iris mascot):
  > "A warm, semi-realistic portrait of {a/an [elderly] `<Ethnicity>` Singaporean `<man|woman>`
  > in their `<age>`} / {a Singaporean `<boy|girl>` around eight years old}, friendly approachable
  > expression, soft even studio lighting, plain warm-neutral background, head-and-shoulders,
  > facing the camera, dignified and natural. Softly rendered photorealism — not hyperreal, not a
  > cartoon. No text, no border, no watermark."
- **Rendering**: circular pfp, `object-fit: cover` + `object-position: center 30%` (biases the crop
  to the face for both landscape and portrait renders); **static** (OSCE lock — no motion); graceful
  SVG fallback.
- **Acceptance criteria when refining**: every case resolves to a registered archetype (coverage
  test); face served on `CasePatientInfo`; dignified + demographically plausible + culturally
  appropriate; WCAG / 390px-safe; SVG fallback intact. Regenerate individual faces with
  `python tools/patients/generate_faces.py --generate --only <ids>` then `--install`.
- **Out of scope**: per-patient unique faces; SNEC clinical uniforms (excluded until specified);
  the logo→Selena raster (separate deferred brief); any animation on the face.

## Generated imagery standard — STANDING
Medically and anatomically correct AND beautiful; accuracy baked into prompts; SNEC
staff wear SingHealth blue scrubs with orange trim (pure-orange collar, no gap, plain
sleeves); user confirms before any paid generation; approved prompts get recorded in
the feature's brief here.

## The League — LOCKED 2026-08-02 (supersedes "vibrant & seamless" 2026-07-13)
On `competition` it is superseded by **The League (`/leaderboard`), "Starlane Duel" Phase 6**
above (LOCKED 2026-12-16). This lock still governs `main`, which keeps the old screen.

My verdict: the board "does not look good at all compared to world class and award winning games…
feels just like a stale and boring placeholder game feature". The audit found the failure is
**structural, not cosmetic**: nothing was at stake below rank 3 (27 of 30 students read a list
they could not act on), there was no time axis, the podium raised #1 by twelve pixels, and the
privacy opt-out was **unreachable** (`useSetLeaderboardPrefs` exported, imported by nothing).
Direction chosen from mockups: a **Duolingo-style weekly league, PROMOTION-ONLY** — never
demote, because the cohort is named and supervisor-visible — with a **"Beam" podium**.

**The stage.** A deep cool ramp (`#10132A → #04050C`) lit warm from above and cool from below
left. Top→bottom: division ladder + SGT countdown + **the stakes line** + **"How the league
works"** · the chase · the Beam · role filter · the league list with the promotion line.
Backend: migration 016 + `tools/gamification/league.py`.

### REFINED 2026-08-03 — all three rules changed, by name

My verdict: the board is **"too dark and flat with no layers"**, the podium is **"too simple… I want
it flamboyant"**, and **"the league tiers are unclear and do not make sense to users"**. Each
complaint traced to a rule the 08-02 pass set deliberately, so each rule is superseded rather
than quietly ignored. The originals are kept below so the trade being made stays visible.

1. ~~ONE LIGHT SOURCE — only `.bm-ray`/`.bm-pool` emit.~~ →
   **FOUR PLANES, TWO TEMPERATURES.** One emitter with surfaces at `#101016` on a `#07070A`
   page is a **4% luminance step** carrying a 1px hairline and no shadow — not a dark theme,
   an *unlit* one, in which nothing sits on anything. Every raised surface now takes the
   elevation pair (`--surf-1/2` gradient + `--rim` top highlight + `--cast` shadow), plus a
   stage floor (`.bm::before`), a vignette (`.lb-climb::after`) and a star field. Warm key
   light above, cool indigo fill below-left: temperature contrast is the cheapest depth cue
   there is and it costs no extra accent.
2. ~~ONE ACCENT — division by luminance, never hue.~~ →
   **HUE IS IDENTITY, BUT ONLY ON THE METALS.** This rule *was* the tier bug: a Silver rung
   painted gold is a contradiction the reader must resolve before the ladder says anything.
   Divisions and podium places now wear their real materials (`Metals.tsx`). Gold everywhere
   **else** still means the mechanic — promotion line, your row, the chase — so the two
   languages never collide. Green climb arrows stay semantic.
3. ~~SCALE IS THE ARGUMENT.~~ → **SCALE, PLUS ORNAMENT.** The ratios are unchanged and still
   asserted numerically (portrait **1.7×** 108/64, plinth **2×** 132/66, 112/56 on phones) —
   but three rectangles and a numeral is a *diagram* of a podium. Plinths gained lit trapezoid
   top faces (`.bm-top`), metal bevels and floor reflections; the champion gained a crowned
   laurel, a masked sunburst, a one-shot shine and drifting embers.

**Second pass, same day** — "make sure white space is reduced, and entire leaderboard page
should be more flamboyant". The flamboyance had stopped at the podium and the page was spending
whitespace in the wrong axis:
- **The dead axis was HORIZONTAL.** A 660px column on a 1280px screen left ~300px of empty
  margin either side *while reading cramped vertically*. The column is now **760px**, and
  **830px** at `(min-width: 860px) and (min-height: 640px)` — height-guarded because 932×430
  phone-landscape also clears 860px wide and 164px plinths do not fit a 430px screen. The
  plinths are `fr` units so they widen for free; their heights are told (**164/82 desktop**,
  still exactly 2×).
- **Vertical rhythm tightened throughout**: root gap 18→12, `.bm` padding 34/32→18/22, plinth
  margin 26→18, list gap 8→7, promotion line 14/12→10/8. `.dv-help` was a full-width 44px bar
  even when shut — it is now a `fit-content` pill that only becomes a panel when `[open]`.
- **Flamboyance is page-wide, not podium-only.** Title and chase number are **struck gold**
  (a three-stop gradient clipped to the glyphs — `background-clip:text` kills `text-shadow`, so
  the glow is a `drop-shadow` filter), the eyebrow wears flanking rules, ranks ride **struck
  discs** (gold-tinted inside the promotion zone, solid gold on your row), the promotion line is
  a **struck banner** rather than an outline, and the current rung + your row **breathe** on
  `::after` layers so neither restates its element's own shadow stack.
- ⚠ **A stale screenshot reads exactly like a no-op change.** Mid-pass a render looked
  completely unaffected while the built CSS provably contained every new rule. `_league_shot.mjs`
  now prints computed values (column width, text-fill, disc width, plinth height) alongside the
  png, so "did it apply" is a fact and not a judgement about an image.

**Also locked by this pass:**
- **The tiers must EXPLAIN THEMSELVES.** Five distinct metals, earned/current/locked all
  legible without colour alone (✓ badge, "You are here", inline `Lock`), a **stakes line**
  naming the cut *and* the destination, and a `<details>` covering weekly scoring, the Monday
  SGT close, no-demotion and all five divisions. `league_assert` checks all four on CONTENT —
  a vague sentence would still render, so an existence check would pass while failing the
  reader.
- **The laurel is tangential, not radial.** Leaves lie ~62° off radial along a visible stem
  arc. The first attempt pointed them outward at even spacing and rendered a **sunflower**.
- **Nothing on the stage may ROTATE its own box.** A rotated square reports a bounding box
  1.41× its width, which escapes a 390px viewport and fails the overflow sweep even under
  `overflow: hidden` — clipping stops the paint, not `getBoundingClientRect()`. The sunburst
  spins on `.bm-burst::before` (pseudo-elements are invisible to `querySelectorAll`) inside
  the clipping `.bm-fx` layer, so the guarantee is real and not merely unmeasured.
- **Podium metals are pitched darker than the ladder's.** A literal silver (`#FFF`/`#C4CFDD`)
  out-reads gold at podium scale, and the champion losing a brightness contest to the
  runner-up is the exact failure the 2× plinth exists to prevent.

### REBUILT 2026-08-03 (third pass) — the STAGE, not the degree

My verdict after both passes above: **"leaderboard design is still horrendous"**. Rather than guess a
third time, I settled the direction: **go light, match Aurora**.

**Read the evidence, not the adjective.** Two passes had both answered a dark board by *adding*
— first elevation, then gold. The first report said "too **dark** and flat"; that was read as
*unlit* and answered by keeping the black stage. It meant too dark. The League was the one
student route that looked like a different product.

Rules superseded **by name** (the 08-02 and first-08-03 rules above are now historical):

1. ~~THE BLACK STAGE / FOUR PLANES, TWO TEMPERATURES.~~ → **THE AURORA CANVAS.** The pearl
   Gemini gradient used by `/cases`, white cards, one two-step elevation ladder
   (`--lift-1/--lift-2`). The base ends in a **solid colour** so the theme is measurable:
   `league_assert` reads `.aurora-main`'s `backgroundColor` and requires luminance **> 0.7**.
   A trailing gradient computes to transparent and makes the check vacuous.
2. ~~STRUCK GOLD TITLE AND CHASE NUMBER.~~ → **GOLD IS A FILL, NEVER TEXT.** `#F5C542` on white
   is **2.2:1**. Gold survives as fills (plinth fittings, promotion band, ladder rail); every
   gold *word* uses `--gold-ink: #7A5206` (~6:1). Pinned: the harness samples six informational
   text styles against **the surface each actually renders on**, resolved by walking to the
   nearest opaque ancestor — measuring everything against the page base is wrong in both
   directions (it fails `--ink-3` on a white card at 4.25:1 where it really renders 4.8:1).
   The title carries the **Gemini** gradient, not gold: environment = Gemini · division = its
   metal · promotion = gold · you = Gemini. On the old board the title, chase, plinth, all 27
   scores, crown, chips and promotion line were one colour, so none of them ranked.
3. ~~PODIUM METALS PITCHED DARKER THAN THE LADDER'S.~~ → **THE BLOCK IS A PALE MATERIAL WITH
   METAL FITTINGS.** Filling a 300×164px plinth with `#E8B02F` makes the loudest thing on the
   page a mustard slab — it was the ugliest element on *both* rejected boards, and it is what
   "answer 'too simple' by saturating harder" produces. The face is a light metallic wash
   (`--mw-hi/--mw-lo`); full-strength metal is confined to the top face, the base bar, the
   numeral and the champion's ring/crown/laurel — fittings, landing on a person, not a wall.
4. ~~SCALE, PLUS ORNAMENT.~~ → **SCALE, PLUS STRUCTURE.** Ratios unchanged and still asserted
   (portrait **1.7×**, plinth **2×** — 164/82 desktop, 132/66, 112/56 phone). But the plinths
   sat **6–8px apart**, which is a bar chart. `gap: 0`; `.bm-figure` carries its own padding;
   only the block's **outer** corners round. `league_assert` measures both seams (≤1px).
5. **The header is one card, and it is budgeted.** Eyebrow + title + five crest boxes + meta
   row + stakes + help pill + chase + label was **eight centred islands, ~430px** before a
   single rank. Now a title and one standing card, with the ladder as a **connected track**
   (crests threaded on a rail filled to `--dv-step`) — five bordered boxes read as five
   buttons. The redundant eyebrow and the "Silver division" line are gone: the lit rung is
   labelled and says "You are here". Pinned as a **chrome budget** — `.bm`'s top offset from
   `.lb-climb` must stay **≤330px** at every viewport (was 391–437).

⚠ **Nothing absolutely positioned above a plinth may overlap the figure.** `.bm-top` protrudes
upward by its negative `top` and paints *after* `.bm-figure`, so `.bm-plinth`'s `margin-top`
must exceed that protrusion (**20px**, 24px desktop). At 10px the metal band clipped the
descender off the champion's thousands comma and **9,800 rendered as "9.800"** — which in a
country where `.` is the decimal separator reads as nine-point-eight. Diagnosed only by
clipping to the element at 5× device scale; at page zoom the tail is sub-pixel and *every*
screenshot looks fine, which is why three earlier hypotheses (font, `tabular-nums`, optical
sizing) all survived a casual look and were all wrong.

**Also locked** — each of these is a defect this rebuild fixed, so re-breaking one is a
regression, not a restyle:
- **ZERO baked raster on the stage.** Pure CSS + inline SVG; `bg.webp` + `ped-{gold,silver,
  bronze}.webp` are DELETED. Their overlays were pinned to the art by percentage, so every
  regeneration drifted names and score chips off their plinths. The harness fails on any
  `background-image: url(…)` under `.lb-climb` or on `.aurora-main`.
- **Podium DOM order is 1 → 2 → 3**, painted 2-1-3 by CSS `order`. The old DOM was literally
  2-1-3, so screen readers announced second place first.
- **The promotion line** is drawn only on the **unfiltered** board — `promote_count` describes
  the whole division, so a role-filtered line points at the wrong student.
- **"No snapshot" ≠ "no change".** A student with no prior daily snapshot gets `·`, never `—`.
- **NO visibility panel — removed on request 2026-08-02.** The "Your visibility" card (hide-me
  switch + display-name field, `BoardSettings.tsx`) is gone from the board, and with it the
  only client for `POST /api/leaderboard/prefs`. `useSetLeaderboardPrefs` was deleted rather
  than left exported-and-unimported, because *that* shape is what hid the d711e74 regression
  for weeks — a dead hook makes a missing feature look present.
  **What this costs, stated plainly:** the board is now everyone-by-default with **no in-app
  opt-out** on a named, supervisor-visible cohort. A student already flagged
  `leaderboard_hidden` in the database stays hidden and now sees a ladder with no row of their
  own and no explanation — `you_would_be_rank` still arrives in the payload and nothing renders
  it. **Backend deliberately untouched**: the endpoint, `leaderboard.would_be_rank`,
  `tests/api/test_leaderboard_prefs.py` and the hidden-student filter all still work, so
  restoring the control is a UI job, not a re-implementation.
  **When refining**: `league_assert.mjs` asserts the panel's ABSENCE. If it is ever meant to
  return, delete that check in the same commit that restores it — and restore the
  after-the-flip guarantees too (own standing stays visible, a failed save says so), which
  lived in the now-deleted `leaderboard_privacy_assert.mjs`.
- **NEVER relax the unconditional `leaderboard_hidden` filter.** `rank_entries` drops hidden
  rows for *everyone including the student themselves*, and that lack of exceptions is what
  makes the opt-out provable.
- **ZERO baked raster survives the 08-03 refit.** Every new ornament is a gradient,
  a `repeating-conic-gradient` or an inline path — the crests, laurel, crown, medals and lock
  are all SVG in `Metals.tsx`. `league_assert` still fails on any `background-image: url(…)`
  under the stage, which includes SVG **data URIs**, so ornament must be real elements.
- **Two type families** (Bricolage display + `--font-body`), tabular numerals on every number.
  Bungee/`--font-arcade` is gone — an arcade face was the loudest reason it read like a
  placeholder.
- **No `background-attachment: fixed`** (mobile-Safari scroll jank); the star field is a
  composited `position: fixed` layer instead.
- Motion frozen under BOTH `prefers-reduced-motion` and `html[data-motion="reduce"]`.
  390px-safe, phone-landscape tier, all touch targets ≥44px.
- **The Monday ceremony** shows **once per closed week, server-side**
  (`student_profiles.league_result_seen_week`), mounted from `AppShell` on an **allowlist**
  (`/homepage`, `/leaderboard`) so it can never interrupt a timed station or deck.

**Deleted**: `BoardSettings.tsx` + `leaderboard_privacy_assert.mjs` + `useSetLeaderboardPrefs`
(the visibility panel, removed on request — see the bullet above), `Podium.tsx`,
`LeaderboardHeader.tsx`, `LeaderboardRow.tsx`, `crests.tsx`,
`leaderboard/tiers.ts` (lifetime XP tiers/rings — division carries prestige now; `splitPodium`
moved into `league.ts`), `leaderboard_logic.mjs`, `leaderboard_mobile_assert.mjs` (every one of
its assertions was registered to the deleted art; `league_assert.mjs` covers the same device
matrix). `public/brand/tiers/*.webp` is paid art orphaned by this change — **flagged, not
deleted**. Gates: `league_logic.mjs`, `league_assert.mjs`, `aurora_assert.mjs`.
Spec `docs/superpowers/specs/2026-08-01-leaderboard-league-design.md`, plans
`2026-08-01-league-backend.md` + `2026-08-02-league-frontend.md`.

### REBUILT 2026-08-03 (fourth pass) — the GENRE, not the palette

My verdict on the light board above: **"the leaderboard page frontend is still horendous, very
obvious ai slop, and did not seem like a game leaderboard."**

**Measured before touching anything** — the second half of that sentence was literally true:

| viewport | first ranked row began at | ranked rows visible |
|---|---|---|
| 390×844 phone | y ≈ **700** | **1**, half-cut |
| 1280×900 desktop | y ≈ **790** | **1**, half-cut |

Three passes had tuned ornament and then palette on a page whose ranks were below the fold. A
ladder screen where you cannot see the ladder is not a leaderboard; a stack of soft white
rounded cards with 5 % shadows on a four-stop pastel mesh is the house style of every generated
dashboard. **Light stays** (that call was right, and it is measured). Everything else changed.

Rules superseded **by name** — the four numbered rules of the third pass are now historical:

1. ~~THE AURORA CANVAS, AS A CARD STACK.~~ → **ONE BOARD ON A QUIET FIELD.** The canvas drops
   from four radial tints + a fixed drifting bloom to **one tint over a solid**. The list is a
   **single surface**: one radius, one border, one shadow, `overflow: hidden`, rows separated
   by a 1px rule with **no gaps and no per-row card chrome**. Pinned: every seam between
   `.lg-list > li` must be ≤1.5px, and a row's own `border-radius` must be `0px` with
   `box-shadow: none`.
2. ~~THE PLINTH IS A PALE MATERIAL WITH METAL FITTINGS / SCALE PLUS STRUCTURE.~~ → **THE PODIUM
   IS DELETED.** The 1.7× portrait and 2× plinth were held to the pixel across three passes —
   the wrong thing, measured precisely. Three cream plinths and three identical mascots cost
   **~380px** to say what a metal rank plate and a crown say inside a 56px row. **Ranks 1-3 are
   the first three rows**, wearing struck gold/silver/bronze plates, with the crown on rank 1.
   `splitPodium` is gone; the list starts at rank 1. Pinned: first `.lg-rk` reads `"1"`, plates
   are on exactly ranks 1-3, exactly one crown and it is on rank 1.
3. ~~THE HEADER IS ONE CARD, BUDGETED AT 330px.~~ → **THE TIER BAND.** The head is made of the
   division's **own metal** — climbing visibly re-skins the top of the page, which is the
   reward five identical white cards could never pay. Crest, tier name, trophy-road pips, and
   one readout strip carrying the chase and the clock. The stakes paragraph and the "How the
   league works" pill are **off the default view**; the rules live behind a **(?)** in a sheet.
   Budget is now **≤250px to the first ranked row**, plus a floor on rows visible without
   scrolling (**≥7** on a ≥700px-tall viewport, ≥3 on a landscape phone).
4. ~~THE PROMOTION LINE.~~ → **THE PROMOTION ZONE.** A hairline with a caption mid-list is a
   footnote. The cut is a filled gold **region** at the top of the board, headed by its own
   label (`PROMOTION ZONE · TOP 7 ADVANCE TO GOLD`) and ended by a struck 4px bar with **no
   caption** — the mechanic is a place you can be, not a sentence you read.

⚠ **Sample metal as PAINT, never as a data attribute.** The old "five distinct metals" check
read `data-metal` off five list items and would have passed just as happily on five identical
grey dots. It now compares five computed `backgroundColor`s, and earned/current/locked are
required to differ by **size and opacity**, not by hue alone.

⚠ **A gradient-only background makes a contrast probe vacuous.** `.tb-head` and `.lg-zone`
declare a solid `background-color` *under* their sweep (the **darker** stop, the conservative
case for dark ink) or the probe walks past them to the page and measures nothing.

⚠ **The sticky you-bar must clear the bottom bar, and a higher z-index does not do it.** At
390×844 `bottom: 18px + safe-area` put it at 776-826 while the nav occupies 788-844:
`elementFromPoint` at the bar's own centre returned a nav link *while the bar held z-index 40
over the rail's 30* — different stacking contexts. It now sits on `--bar-h`, the shell's single
source of truth (already includes the safe-area inset, absent on desktop). Pinned by **hit
test**, not by z-index. The old harness only counted the bar; it never tapped it.

⚠ **"Off-screen" must mean off-screen to the READER.** The dense board puts rank 12 at y=817 in
an 844px viewport — 49 % visible to an `IntersectionObserver`, 0 % visible to a student because
the nav covers it. The observer carries `rootMargin: 0 0 -96px 0`. The you-bar is now tested in
**both** directions (appears when away, retires after jumping back).

**Kept from the third pass, unchanged and still pinned**: light canvas (base luminance > 0.7,
stack ends in a solid); **gold is a fill, never a glyph** (`--gold-ink #7A5206`, ~6:1) sampled
against the surface each style actually renders on; hue is division identity **only** (band +
top-three plates), gold everywhere else means the mechanic; **zero rasters**; no
`background-attachment: fixed`; motion frozen under both reduce signals; ≥44px touch targets;
the unfiltered-only promotion zone; "no snapshot" ≠ "no change"; no visibility panel; the
Monday ceremony's server-side show-once.

**Deleted**: `Beam.tsx`, `DivisionStrip.tsx`, `ChaseStat.tsx`, `Laurel`/`Medal`/`Lock` from
`Metals.tsx`, `splitPodium` from `league.ts`, and every `.bm-*` / `.dv-*` rule. **Added**:
`TierBand.tsx`, `RulesSheet.tsx`. Gate: `league_assert.mjs` — **115 assertions**, of which the
podium's DOM-order / 1.7× / 2× / seam checks are replaced by the geometry ones above.

### REBUILT 2026-08-04 (fifth pass) — "STRUCK": the OBJECTS, not the layout · **THIS IS THE LIVE LOCK**

My brief: *"i want the leaderboard page to have a podium, and everything in the page upgraded to a
world class game standard (not like the current ai slop)"*. Rather than guess a fifth
time, I settled the direction: **bright arcade** — Clash Royale / Brawl Stars /
Duolingo — over dark esports, broadcast sports, and trophy-road. **Light stays** (asked and
answered in the third pass, and it is measured).

**Rule 2 of the fourth pass — "THE PODIUM IS DELETED" — is broken deliberately and on request.**
It is not quietly ignored: the deletion was *correct about the geometry* (three cream plinths and
three identical mascots cost ~380px and put ONE half-cut row on a 390×844 phone) and *wrong about
the ceremony*. So the stage returns under a **budget instead of an argument**, and the pass-4
ratio pins (**1.7× portrait, 2× plinth**) are deliberately **NOT** restored — those were held to
the pixel across three rejected passes, which is what precise measurement of the wrong thing
looks like.

**Direction.** The canvas was never the problem. Every OBJECT was flat — 1px hairlines at ~10%
ink, 4–6% blurred shadows, pastel fills, smooth washes — and that combination *is* the house
style of a generated dashboard, which is why four passes of re-colouring and re-arranging could
not shake the word "slop". Every object on the page is now **struck**, from one recipe:

1. **A dark defining outline** in `--mat-ink #2A1F3D` — a warm near-black violet, never grey and
   never `#000`. Grey on a coloured fill reads as a CSS border; this reads as painted plastic.
   This single token does more work than everything else combined.
2. **A hard lip**: an offset `box-shadow` with **zero blur**, plus a second shadow at the same
   offset carrying the outline as **spread** — so the keyline wraps the lip's side crescents
   instead of stopping where the box does. Blur may describe the ground; never an edge.
3. **Hard-stop fills** (`17%` → `17.01%`). A gradient easing across a whole box is a wash.
4. **A lit top edge + dark base**, inset — one key light from above, which is what makes the lip
   read as thickness rather than as a drop shadow.
5. **A drawn floor** (`.pod-floor`). Objects that float are why three plinths read as a chart.

**THE LIP LADDER — exactly four depths**, so "material everywhere" cannot collapse into "the
whole page is buttons". A fifth object gets a lip only if another gives one up:

| tier | lip / outline | objects |
|---|---|---|
| structural | 5px / 2.5px | `.lg-list` `.tb` `.pod-block` |
| medallion | 3px / 2px | `.pod-face` `.lg-face` `.sheet-face` (`.lb-filter` left 2026-08-05) |
| pill | 2px / 1.5px | `.lg-rk` `.lg-score` `.lg-mv[up\|down]` `.tb-help` `.lg-you` `.tb-pip` |
| flat | none | `.lg-row` `.lg-item` `.lg-cut` `.lg-zone` |

**`.lg-row` stays flat — gate-pinned, and correct**: the ladder must never compete with the
objects riding on it. Its material is carried by the **five struck objects inside** each row
(rank token, movement pill, avatar medallion, name, score pill) plus a **machined groove**
(2px dark channel + a lit inset return) between rows. A 9%-alpha hairline instantiated 27 times
across half the viewport was the largest single surface exempting itself from the recipe.

**Acceptance criteria when refining** (all gated in `league_assert.mjs`):
- **≥8 ranks legible without scrolling** on a ≥700px-tall viewport, ≥6 on a landscape phone —
  counted as **podium places + list rows**, because a podium place is a rank you can read.
  Measured **9** at 390×844, **9** at 1440×900, **8** at 1366×768. Chrome above the first rank
  ≤250px. `league_assert` sweeps the shared device matrix **plus a local 1366×768 laptop**, added
  when desktop went back to one column — see "STACKED AGAIN" below.
- **Plinth mass, both bounds** (added by the retune below): the champion's block is **≥0.78× its
  own figure stack** (≥0.6 on a landscape phone), and **no block is taller than it is wide**.
- The podium holds **exactly ranks 1–3**, **DOM order 1-2-3**, **painted 2-1-3**, champion's
  plinth tallest, three **distinct metals sampled as PAINT**, exactly one crown and on 1st.
- The ladder **resumes at rank 4**; stage + ladder together render every rank **exactly once**.
- **Material is measured, not assumed**: computed `border-width ≥2px` and a **zero-blur offset
  shadow** on `.pod-block`, `.lg-list` and `.tb`. This is the check that would have failed all
  four rejected passes.
- The promoted set is **ranks 1..promote_count as the UNION** of stage and ladder, and the stage
  carries the promotion marking it sits inside (a gold lip).
- Both podium **and** promotion zone are **withheld on a role-filtered view** — a filtered top
  three are the best of that ROLE, whose real ranks may be 1, 3 and 6.
- An **underfilled stage is no stage**: below 3 entries everyone goes in the list.

**Also locked by this pass** — each is a defect it fixed, so re-breaking one is a regression:
- ⚠ **The podium's top face is drawn INSIDE the block's own box** (`top: 0`, `clip-path`
  trapezoid). Every protruding version needs `overflow: visible`, which fights the champion's
  sheen needing `overflow: hidden` — so the champion, *and only the champion*, silently loses
  its 3D face. Inside the box both are free, and "nothing is absolutely positioned above a
  plinth" becomes true **by construction** rather than by checking at 5× device scale (which is
  how `.bm-top` clipping a thousands comma into `9.800` was found).
- ⚠ **Gold splits by JOB, and the split is load-bearing.** `--gold-ink #7A5206` is 6.9:1 on
  white but **3.0:1 on the gold fill**. Any glyph landing on gold uses `--ink-on-gold #3A2600`
  (6.7:1). One token for both is exactly what makes 2.2:1 gold lettering plausible.
- ⚠ **A gradient has no `background-color`, so white-on-it is measured against the PAGE.**
  `.lg-you` was white on `var(--gemini)` — 3.56:1 against its own `#4285F4` head, and invisible
  to the probe. It is now a solid `--you-blue #1A56C4` (6.6:1). Same rule made
  `.lg-item[data-promo]` a **solid** `#FFF6E0` instead of a gold wash over white.
- ⚠ **`margin-inline: -1.25px`** on `.pod-block` — half the outline — so adjacent 2.5px outlines
  **overlap into one seam** instead of doubling to 5px. Three plinths 6–8px apart is a bar chart.
- ⚠ **The you-bar must track a student on the STAGE too.** `youRef` is a ref **callback**, not a
  `RefObject`: the tracked element is an `<li>` or an `<article>` depending on rank, and those
  two cannot satisfy one invariant `RefObject<T>`. Tracking only rows silently stops following
  the half of the cohort most likely to scroll the board.
- ⚠ **PHONE-LANDSCAPE is TWO COLUMNS** (band + filter + stage left, ladder right), every query
  carrying a **height** term. At 844×390 stacked, the list starts at y≈321 and shows **zero**
  rows — an outright fail. A wide-and-short viewport has horizontal room a single column throws
  away. *Desktop was two columns too until the same day's second retune put it back to one — see
  "STACKED AGAIN" below. That reversal does NOT reach this tier and never should: here the split
  is the difference between six rungs and none.*
- ⚠ **The role-filter class names are load-bearing**: `league_assert` clicks
  `.lb-filter .lb-chip:has-text(...)` and a rename crashes the run. Restyled in place as a
  segmented switch, never renamed.
- ⚠ **A filter-count assertion can pass before the click lands.** `aurora_assert` filtered on OT
  (4 of 7) — which equals the unfiltered row count once the podium takes three out of the ladder.
  It now filters on **OA (3)** and asserts **podium + rows together**.
- **No sunburst.** A masked `repeating-conic-gradient` ray fan at 13–16% alpha is the pass-2
  ornament returning under a new name, at an alpha too low to read as anything but a smudge.

**Kept from earlier passes, unchanged and still pinned**: light canvas (base luminance > 0.7,
stack ends in a solid); every gradient surface also declares a solid; hue is identity **only** on
the band and the podium, gold elsewhere means the mechanic, green means upward movement; **zero
rasters**; nothing rotates its own box; no `background-attachment: fixed`; motion frozen under
both reduce signals; ≥44px touch targets; the unfiltered-only promotion zone; "no snapshot" ≠ "no
change"; **no visibility panel**; the unconditional `leaderboard_hidden` filter; the Monday
ceremony's server-side show-once; two type families and **no novelty arcade face**.

**Added**: `Podium.tsx`, `PLACE_METALS` + a heavier `Crown` in `Metals.tsx`, `splitPodium` back
in `league.ts`. **Removed**: the list's `data-place` metal plates and its crown (the stage owns
place ornament now). `public/brand/tiers/*.webp` remains paid art orphaned since 2026-08-03 —
still flagged, still not deleted.

#### RETUNED 2026-08-04 — plinth mass and the desktop cap (a refinement *within* this lock)

My verdict on the shipped board: *"the plinths look too small, make them bigger, too much white space
in the page"*. Direction, material and layout are unchanged; **one acceptance criterion changed
and one was added**, both stated before the code moved:

- **Changed**: "measured 16 at 1440×900" → **15**. The stage grew and bought that rung with it.
  The ≥8/≥6 floors are untouched, and every tier still clears them (9 · 9 · 9 · 15 · 18).
- **Added**: **plinth mass, two-sided**, now gated per viewport in `league_assert`.

**Why the previous numbers were wrong.** The gate checked that the three blocks *step down* —
and they did, at every tier — but three blocks can step down perfectly and all three still be
trays. The bound that was missing is the block against the **figure standing on it** (portrait +
name + score). Every version I rejected sat at **0.5–0.63×**; a 76px block under a 124px
figure reads as a shadow under a head no matter how it is finished. They now measure
**0.89× at 390×844, 0.81× at 360×800, 0.67× on a landscape phone** (nav-constrained, and the
honest trade there is a shorter stage rather than a lip clipped by the floating nav) and
**1.29× on desktop**, where the champion's block is 219×200 under a 155px figure.

⚠ **The other bound is real and was hit while fixing this one**: a block **taller than it is
wide** stops being a plinth and becomes a tower, and that is exactly the shape you drift into if
you size the stage to fill leftover page instead of to fit its own figure. Desktop stops at
200px under a 219px column for that reason and not because the space ran out.

**The white space was the desktop cap, not the layout.** A 1000px board on a maximised 1920
window is **920px of empty page — wider than the ladder itself**. That finding stands. Its remedy
— widening the two-column board to 1340px with a 560px left column, pinning the stage
`position: sticky`, and anchoring the you-bar right over the ladder — **was undone hours later**
when the layout went back to one column. All three existed to serve a left column. See below.

#### STACKED AGAIN 2026-08-04 — desktop is ONE CENTRED COLUMN (a second refinement, same day)

My brief: *"i want the layout to be like the old one"*, chosen from a stated fork against the
alternatives. "The old one" is the **pre-4th-pass shape**: podium on top, ladder directly
beneath, one centred column — still the shape of every phone tier, so **desktop now differs from
a phone only in size**. The two-column split bought 15 visible ranks against 9; what it cost was
a board that did not look like a leaderboard, and that was the wrong trade.

**Deleted with the grid, and do not bring them back on their own**: the sticky stage (in one
column it would pin the podium over the ladder it is supposed to sit *above*) and the
right-anchored you-bar (the base rule already centres it correctly over a centred board).

- **Board 760px** — wider than the 640 the smaller tiers use, because a maximised window has room
  to spare; nowhere near 1340, because here the ladder **is** the page rather than one of two
  columns. **A centred column at 760 still leaves ~340px of margin at 1440 and ~580 at 1920, and
  that is the price of the shape, not a defect to engineer away.**
- ⚠ **The stage is capped NARROWER than the board it stands on** (`width: min(520px, 100%)`).
  Stretched across the full column the champion's block is ~294px wide — a 2:1 slab that reads as
  a bar chart's tallest bar, which is the failure the whole STRUCK pass exists to prevent. Cap
  the **stage**, never grow the blocks: block height is the one thing the ladder pays for.
- ⚠ **`width`, not `max-width`.** `.lb-climb` is a **flex column**, so cross size comes from
  `align-items: stretch` — and `max-width` + `margin-inline: auto` (or `align-self: center`,
  identically) **cancels the stretch and drops the stage to shrink-to-fit**. That shipped a 261px
  stage with **103×132 blocks: a champion taller than it is wide**, i.e. the exact tower the mass
  bound above forbids. The mass gate caught it — the first time one of these checks failed on a
  regression introduced *in the same session* rather than a known one.
- ⚠ **TWO HEIGHT STEPS on desktop, not one size.** Stacked, the stage and the ladder share a
  column, so **viewport height is the entire ranks budget** — a pixel of plinth is a pixel of
  rung. ≥620px tall gets the compact stage (champion 203×108, rows 56); ≥860px gets the full one
  (203×118, rows 58). At 64px rows a 1440×900 window landed on **exactly 8** — the floor with
  zero slack — so 6px of row height buys the 9th back without touching a plinth.
- ⚠ **`league_assert` now sweeps a local 1366×768 laptop.** It is the most common laptop and, once
  height became the budget, the board's tightest real case: 1440×900 is 132px taller, which is two
  whole rungs, so it stopped representing anything. The first stacked build measured **7 ranks**
  there — under the floor — while 1440×900 looked fine.

#### A TIER NOW PAYS 2026-08-04 — the division multiplier, and THE ARENA

My brief: *"what does each tier mean? can it be a multiplier for lumens earned in all activities?"*
plus *"make the background… fun and loud but still matches beautifully"* and *"make every element
bigger to avoid white space, podium can be bigger"*.

**What a tier meant before: nothing but a bracket and a badge.** It decided who you were ranked
against and what colour the band was. The honest answer to the question was that the ladder had
no mechanical consequence at all — so it has one now.

**THE ECONOMY.** `DIVISION_MULTIPLIERS = [1.0, 1.1, 1.25, 1.5, 2.0]` in
`tools/gamification/league.py`, applied at the ONE place any Lumen is credited
(`tools/profile/update_profile.py`) rather than at the four award sites, because four sites is
four chances to drift and the drift is silent — XP still lands, at the wrong rate, and no screen
says so. All four tallies (`xp`, `xp_today`, `xp_week`, `coins_earned`) spend the same scaled
`gain`; three of four scaled would give a student a weekly rank and a level that disagree.

Why multiplying is safe here, and where it would not have been — check all three before touching it:
- A student is ranked only against their **own** division, and everyone in a division shares its
  multiplier, so **the weekly race is untouched**. It rewards the tier you already hold; it
  cannot help you reach the next one.
- **Promotion is by RANK, never by score**, so no multiplier buys a promotion.
- The **staff console does not compare raw XP** between students, so a multiplied Lumen never
  distorts a supervisor's read of who practised more. ⚠ Re-check that the day any analytics work
  starts ranking on `xp`.

- ⚠ **Only EARNINGS scale.** `apply_division_bonus` passes penalties through untouched. A forfeit
  is −30 flat at every tier; running it through the same multiplier would mean the better you do,
  the more one mistake costs you — the exact inverse of a reward. Gated.
- ⚠ **Rounds half-UP, not `round()`.** Python's `round` is banker's rounding (`round(4.5) == 4`,
  `round(5.5) == 6`), so a 5-Lumen chat award and a 3-Lumen one would round by different rules for
  reasons no student could be told.
- ⚠ **The streak bonus is computed INSIDE `update_profile`**, not passed in — it is the one award
  that could silently escape the multiplier, so the scaling is applied to the SUM.
- ⚠ **The client never mirrors the ladder.** `division_multiplier` (scalar) and
  `division_multipliers` (the road) both ship in the leaderboard payload from the same list in the
  same request, so they cannot disagree with each other or with what the server actually pays. A
  hard-coded copy in the rules sheet would drift the first time the economy is retuned — silently,
  because a wrong multiplier still renders.
- **Surfaced twice**: a gold `×N` chip in the tier band (a reward nobody can see is an accounting
  detail) and the full trophy road in the rules sheet, with the viewer's own rung marked and the
  forfeit carve-out stated — it is the first question the multiplier invites.

**THE ARENA.** The canvas was "quiet on purpose" and is now loud on purpose, but the loudness
**means something**: the field wears **your own division's metal** — Silver a cool steel field,
Gold amber, Diamond cyan — so climbing re-skins the whole screen rather than one card. That is
the existing "hue is identity" rule spent on the largest surface in the app, not a fourth colour
system. Four layers: a white **spotlight** behind the stage, a metal **wash** from the top,
**diagonal 135° stripes** at ~7%, and a metal-tinted **light solid base**.
- ⚠ **Still not a dot grid** (the Figma/Notion tell) and **still not a sunburst** (the pass-2 ray
  fan, banned). Stripes are parallel and uniform: a surface, not an explosion behind the champion.
- ⚠ **The stack must END IN AN OPAQUE LIGHT SOLID** or every white-on-canvas glyph measures
  against nothing — the contrast probe walks to the nearest ancestor with alpha > 0.92.

**BIGGER.** Board 800/880 (was 760), stage 620 (was 520), champion block **242×132** (was
203×118), band and row type up throughout. ⚠ **Width is the free axis and height is not** — every
pixel of block height comes straight out of the rungs, so "make everything bigger" is spent on
width first and on block height last. The first attempt at this tier used 140px blocks and cost
the 9th rank; the 8px came back off the block, not off the board.

#### THE LANE AND THE GAUGE 2026-08-04 — where the white space actually was

My brief: *"make all page elements space out more aesthetically and avoid white spaces at the sides,
background and all cards should be more game like (addicting)"* — the **third** report of side
whitespace on this surface. The two answers before it were both about the COLUMN: widen the cap,
then declare the margins "the price of the shape". Both were wrong, and screenshotting the board
at 1920 before touching anything is what showed why.

**THE COMPLAINT NAMED TWO FIELDS OF WHITE, AND THE BIGGER ONE WAS INSIDE THE BOARD.** At 1440 the
name ended at x≈520 and the score pill began at x≈1046: **62% of every rung was blank**, and at
1920 it was worse. The board looked narrow because its ROWS were empty. Nobody had measured a row
before — three passes of layout argument about the page margins, over a defect one `Range`
measurement finds in a second.

- **THE GAUGE** (`.lg-bar`) — each rung's weekly Lumens against the division leader's, drawn in
  that dead middle. It earns its place three times: it fills the gap, it is the only element on
  the page that gets **better** with more width (so widening the column is now a gain instead of a
  spreadsheet risk), and it turns 27 sorted numbers into a staircase you read at a glance.
  ⚠ **NO NEW HUE.** Graphite by default, **gold inside the promotion zone**, **Gemini blue on your
  own row** — the three meanings the ladder already has. A gold bar on every row would have
  diluted the one colour that means "this is the cut".
  ⚠ It needs an **explicit 6th grid track**. Auto-placed into an implicit `auto` column it
  collapses to 0px, because it has no content — built, invisible, and silently green.
  ⚠ Off below 700px. A 368px phone rung has no dead middle; `rowFill` measures 14-21% there.
- **THE LANE** — the flanks are a *treatment* problem, not a width problem. 520px of 7%-alpha
  stripe reads as unpainted page whether it is 520px or 340px. So the board runs down a lit lane
  and the ground either side is a deeper surface with a hard lit edge facing in: the file's own
  recipe (dark edge, lit return, hard-stop fill) at page scale.
  ⚠ **Two pseudo-elements on `.aurora-main`, not one gradient.** A single background places its
  stops in %, so the lane would stretch and the keylines drift off the board at every size.
  `max(0px, calc(50% - var(--lane)/2))` pins them to a fixed 1400px lane, and self-disables.
  ⚠ **Gated at 1600px, and that gate is NOT redundant.** At a 1440 field the arithmetic yields a
  20px wall, which reads as a rendering artifact at the screen edge. It shipped once and was
  caught in the screenshot. Walls earn their keep at ~100px.
  ⚠ **Nothing horizontal may be painted there.** `.aurora-main` does not scroll — a floor line or
  a horizon would sit still while the ladder slid past it.
- **Board 860 / 920 / 1180** (was 800/880), with a new `≥1500 × ≥620` step. Keyed at 1500, not
  1600, so it meets the 920 tier with no gap: between them a 1590px window on a 920px board fails
  the ribbon floor. **The stage does NOT scale with it** — past ~700px the champion is a 2:1 slab.
- **THE RHYTHM IS GROUPED, NOT FLAT** — one identical gap between band, filter, stage and board
  gave four blocks equal weight, so the head stopped reading as a head. Now 6/14/12 on a phone,
  7/17/15 on desktop, and **the stage buys its own air through its own margins** because a flex
  column has exactly one gap. ⚠ Funded, not free: the gaps grew and the top padding paid it back.
  1366×768 sits **on** the 8-rank floor with zero slack and can pay for nothing.

**THE PILL RUNG WAS 1.5px AND RENDERED AS 1px.** Chrome snaps a used border-width to whole device
pixels, so at DPR 1 every "1.5px" outline on this page WAS the hairline the recipe bans —
`getComputedStyle` reports `1px`. The four smallest, most-repeated objects on the board were the
ones still built the rejected way, which is much of why the ladder kept reading flatter than the
stage however often the stage was retuned. **The rung is 2px; the ladder differentiates by LIP
DEPTH (5/3/2/0), which is an offset and does not snap.**

Six more places the file broke its own recipe, all found by auditing it against its own header:
`.lg-score` wore a **grey** 1.5px border (×27, the flattest object on the board) · `.lg-you` had a
lip and **no outline** · `.lg-mv` used α-0.45 edges (a hairline that happens to be dark) ·
`.lg-face` had the dark base and **no lit top edge** while its twin `.pod-face` had both ·
`.lg-cut` used a **blurred** shadow on the most consequential pixel on the board ("blur may
describe the ground; it may never describe an edge") · `.tb-crest` and `.tb-pip` wore α-0.3 lips.

**THE PRESS IS THE LIP COLLAPSING TO ZERO.** `.tb-help`, `.sheet-close`, `.lr-go` and `.youbar`
already sank when touched; the twenty-seven rows, the three figures and the role chips did
nothing at all. ⚠ Spent on the OBJECTS riding a row, never on `.lg-row` — it is gate-pinned to
`radius: 0 / shadow: none` and has no material to animate. ⚠ The lift is behind
`@media (hover: hover)` or it sticks after a tap and leaves one row permanently raised.

**Four new bounds in `league_assert`, and they pull against each other on purpose:** a rung's dead
middle ≤34% · the board ≥58% of the field (banded 1360–2000px, because above that the honest
answer is furniture, not a 1500px rung) · the rhythm ordered rather than pinned · every struck
object's outline ≥2px, opaque and dark. Plus a **1920×1080 viewport**, without which the ribbon
bound tests nothing: at 1440 an 880px column already covered 61%, so every viewport in the matrix
passed a check aimed at the one it came from. *Precise measurement of the wrong DEVICE.*

#### ARCADE 2026-08-04 — one edge, a field that is not grey, and a podium that PAYS

My brief: *"the cards and elements are not spaced out nicely (positioning is pivotal), and i want to
have a more variety of pop of colors in this entire page, design currently is decent, and make
sure only podium will be able to promote tiers, and make the lumens multiplier more obvious,
instead of just in the question mark popups. Must be an addictive gamified leaderboard design."*

**"Design currently is decent" is the load-bearing half of that sentence.** The STRUCK recipe,
the lip ladder, the podium geometry, the plinth mass bounds, the ranks budget and the light
canvas all stay. **Four criteria change, and each is named here rather than quietly overwritten.**

**1. ⚠ THE FIELD IS FIXED — this BREAKS "the arena wears your own division's metal" (pass 5).**
On request, and the rule was the direct cause of the complaint: **Silver's metal IS grey**, so
the largest surface in the app desaturated at the tier most of the cohort sits in, and four of
five divisions rendered a pale wash. Identity moved down a layer rather than disappearing — the
metal **wash** still tints the top of the page, and the band, plinths, road and crest are all
still cast in it, so climbing still re-skins the screen. The field is now a warm `#FFFBF4` base,
**five radial blooms** (coral, cyan, violet, green, marigold) and **four-hue candy stripes**.
- ⚠ **Still light** (luminance measured **0.968**, floor 0.7), still ends in an opaque solid,
  still not a dot grid, still not the banned pass-2 sunburst.
- ⚠ **`background-repeat` carries one value per layer — EIGHT now.** Miscounting silently tiles
  a bloom across the page.
- ⚠ **The first build of this was measurably light and visibly PASTEL.** Bloom alphas went
  .22 → .42 and stripes .055 → .10 only after a screenshot, because "the numbers pass" and
  "it reads as vibrant" are different claims and the gate can only make the first one.

**2. ONE EDGE.** Measured before anything moved, which is the only reason this did not become a
sixth argument about margins: at the top tier the page stacked an **1148px band, a ~470px centred
filter, a 700px stage and an 1148px ladder** — four widths on four centres, with ~224px of dead
flank either side of the stage. `.pod-deck` is a new **full-width struck platform**; `.lb-filter`
is a full-width strip with the chips left and the cohort count right. Gated: the four stacked
blocks agree on both edges within 1.5px (**measured ±0/0**).
- ⚠ **THE BLOCKS DO NOT GROW INTO IT.** Past ~700px of stage the champion is a 2:1 slab. The
  deck widens; `--stage-w` is an explicit grid TRACK, because a percentage width inside an
  `auto` track sizes against a track that is sizing against it — that is the 261px shrink-to-fit
  this file already records once.
- ⚠ **The deck's caption row is FUNDED**: the ladder's cut is withheld whenever the podium holds
  the whole promoted set (~28px back against ~24px). **The stage never takes height it has not
  paid for.**
- ⚠ **`rhythm.stacked` had to change with it.** It read `list.left < pod.right - 1`, which a
  full-width deck makes true on the two-column tier too. It is now `list.top >= pod.bottom - 1`
  — "the list starts below the stage", which is what the name always meant.
- ⚠ **The chips needed `min-width: 44px`, not just `min-height`.** They were `flex: 1 1 0` in a
  stretched pill, so width was never the binding dimension; in the strip they shrank to **38px**.
  A 38×44 target passes a height check and fails a human.

**3. COLOUR ON THE OBJECTS.** A vivid canvas behind 27 identical graphite gauges is still a grey
ladder — the flattest object on a page is the one drawn most often. **Role is identity**, the same
licence the band has to wear a metal: OA violet `#5B3BC4`, OT teal `#0E6C80`, PSA pink `#B32B54`,
worn by the filter chips, the `.lg-role` tag and **the gauge fill**. Plus the Forge's ember on
`.lg-streak`. ⚠ **This amends the gauge's "NO NEW HUE"** rule: graphite is now the *fallback*,
you-blue still wins, and gold is **retained** for the underfilled board. Fill only — never an
outline, never a lip — so role can never out-shout the gold that means promotion.

**4. ONLY THE PODIUM PROMOTES.** `promote_count` → `min(n - 1, 3)`. Only divisions of **13+**
change (the old rule already paid 3 for pools of 4–12). At 30 students that is 10% mobility
against Duolingo's 23% — a slower climb, bought deliberately for a much heavier podium, a trade-off
I made on purpose.
- ⚠ **The payload never zeroed at the summit.** `close_week` has always refused to promote out of
  Diamond, but the live board sent the pool's raw count — so a Diamond board drew a promotion cut
  and gold podium lips for a promotion that cannot happen, and the client had no way to know
  (`promotionLineIndex` documents "the top division promotes nobody" as a null case reachable
  only via a 0 it was never sent). Found while giving the stage a banner that says the count out
  loud, **which is what turned a quiet wrong marking into a written lie**.
- ⚠ **The cut is drawn once.** Withheld at index 0, where the deck states the same boundary in
  words a few pixels above. It still draws when the podium is withheld — below three entries
  `splitPodium` refuses the stage, so the promoted rank has nowhere to be but a row. **That case
  is now a gated scenario**, without which the zone, the line and the gold rows would keep their
  CSS and lose their gate: paint nothing ever measures again.
- ⚠ **`test_hidden_student_holds_no_promotion_slot` silently lost its teeth**: 16 and 17 both pay
  3 now, so it could no longer tell a counted hidden student from an uncounted one and would have
  passed forever while testing nothing. It keeps a 3-student cohort where the `n-1` guard bites.

**5. THE MULTIPLIER IS THE REWARD, not an accounting detail.** A two-line `×1.1 / LUMENS` module
(medallion rung — the chip it replaced was **44×22 = 968px²** and passed every check on the page;
gated at ≥1700px², measured **80×53.5** on desktop), the five pips become a **labelled road**
(`×1 · ×1.1 · ×1.25 · ×1.5 · ×2`), and the readout carries the **hook** — `Promote → Gold pays
×1.25`. All three read `division_multipliers` off the payload; a constant here would drift the
first time the economy is retuned, silently, because a wrong multiplier still renders.
- ⚠ **`.tb-pip` keeps painting its own metal.** The five-metals gate samples it as PAINT, and a
  fill moved onto the new label child would pass on five grey pips.
- ⚠ **The road is off below the desktop tiers, and its gate is guarded on the LAYOUT.** A 932px
  landscape phone is wider than 700 and runs the two-column tier, whose 356px left column is the
  one head that provably cannot afford five labels.
- ⚠ **The phone head made the NAME pay, which the lock forbids.** The module grew ~10px and the
  pip outline 5, and "Silver League" ellipsed to "Silver L…". The gaps gave back 16px and then
  **`.tb-league` was dropped on phones** — of those two words only one carries information the
  reader does not already have, because this page IS the league.

**Changed measurement, stated rather than buried**: **390×844 now shows 8 ranks, not 9.** Every
tier still clears its floor (9 · 8 · 9 · 10 · 8 · 9 · 12 against ≥8 / ≥6), and recovering the 9th
needs a whole 56px row, not the 8px of padding that was available. 1366×768 remains **on** the
floor with zero slack and can still pay for nothing.

**Also fixed, each a defect this pass found in the harness itself**: `.tb-clock` and `.lg-zone`
were still in the contrast sweep after both stopped rendering there — a probe pointed at nothing
reports nothing wrong. The five objects this pass ADDED joined the sweep at the same time,
because a new coloured word that nothing measures is how a 2.2:1 label ships.
⚠ **Two new regexes shipped broken through a scripted edit**: a template literal turns `\b` into
a **backspace escape**, and a Python rewrite left a raw `0x08` byte in another. Both "passed"
by matching control characters — `cat -A` is what found them.

**Gate**: `league_assert.mjs` — **292 assertions**, plus six new bounds (one edge · the deck is
struck · the banner names count and destination · module area · the road's five labels · the
gauges' role hues) and a new underfilled-stage scenario.
Spec `docs/superpowers/specs/2026-08-04-league-arcade-pass-design.md`, plan
`docs/superpowers/plans/2026-08-04-league-arcade-pass.md`.

#### THE DEAD MIDDLES 2026-08-04 — the same report again, and the cell nobody swept

My verdict on the ARCADE build: *"you only changed the colors and look, but cards and elements are
still crammed and not displayed clearly and maximising the huge laptop space screen, positioning
is lacking. and eg: top 3 promote to gold is cut off and not displayed clearly"*

**They were looking at a viewport this file had no entry for.** Measured from the screenshot and
reproduced: **~1489×838** — a 1080p laptop at 125–133% Windows scaling, the most common desktop
viewport there is. It is **wide but SHORT**, so it fell below the `min-height: 860px` step *and*
below the old `min-width: 1500px` step, landing on the **smallest board the desktop range can
produce**: 860px on its own 1489px field, **57.8%**, straight through this lock's own 58% ribbon
floor. Both reported defects lived in that one breakpoint cell. Third time: **a bound that cannot
fail on the reported device is not a bound.**

**1. THE FLANKS MAY NOT TOUCH THE STAGE.** `.pod-banner` was a `white-space: nowrap` pill in a
`1fr` track beside a fixed-width stage, and a nowrap pill sizes **itself**: 188.5px of pill in a
**134px** track at 1440 and **154px** at 1366, so ~22–32px of "…to Gold" drew **under the second
plinth** and ~13–23px poked out through the deck's own border. It happened on **every window
under 1500px**. Both flanks are now **two-line modules** (label over value, plus a third line
each — "Nobody drops", "Monday, SGT") which **cannot overflow by construction**, and they moved
to `align-self: center`, which is also what lets them stand next to a 700px stage instead of
hovering beside it.
- ⚠ **The viewport-overflow sweep could never have caught this.** It tests the *viewport's*
  edges, and a pill hidden behind an opaque plinth is inside them. The new bound measures real
  overlap against `.pod` and escape from the deck's padding box, at **0px tolerance**.
- ⚠ **The two sub-lines are DESKTOP lines.** On the phone caption row the flanks share ~350px.

**2. THE ELASTIC TRACK WAS THE WRONG ONE, in three places.** This is the whole "crammed at the
edges with nothing in between" report, and it is one mistake repeated:

| object | elastic track was | measured void | now |
|---|---|---|---|
| `.lg-row` | the name block (`1.4fr`) | 250–400px inside **every** rung | name capped at **232px**, the **gauge** takes `1fr` |
| `.lb-filter` | neither — both ends pinned | **527px** at 860, **843px** at 1180 | chips grow under a per-tier cap; each states its **own count** |
| `.tb-readout` | the chase, left-aligned in it | ~680px at the top tier | a struck **leader groove** ties the chase to the hook |
| `.tb-pips` (≥1400) | the pips, `justify-content: center` | ~280px of band either side | the road **spreads** across its track on a filled **rail** |

- ⚠ **`minmax(a, Npx)`, never `max-content`, on the name track.** Every rung is its own grid, so
  a content-sized name column is a **different width per row** and 27 gauges stop sharing a left
  edge. A fixed cap is identical on every row by construction.
- ⚠ **The gauge's MINIMUM stays 70px.** The landscape phone shares that rule and its ~450px
  column overflows the row by 2px at 90 — clipped, not visible, so nobody finds it later.
- ⚠ **The cap that was protecting against "spreadsheet rows" was protecting the wrong thing.**
  Its reasoning ("a rung wide enough to strand its name at x=200 and its score at x=850") was
  true *only while the name was elastic*. With the gauge elastic, width buys a longer **reading**
  — so the desktop caps rose: **860→980**, **920→1060**, the wide tier re-keyed **1500→1400**
  (1180), and a new **≥1700 tier at 1320**.

**3. TWO FACTS THAT HAD NO HOME, given the space that was empty.** Filter chips carry their own
counts (`All 20 · OA 7 · OT 7 · PSA 6`) — captured from the **unfiltered** payload and remembered,
because `role` narrows `entries` server-side. The strip's other end now says **what the ranking is
of**, which nothing outside the (?) sheet ever said. ⚠ **Two wordings, one per tier**: at 390px
the chips cannot afford counts, so that end keeps the pool size; both spans always render, because
an element that only exists at some widths only gets *checked* at some widths.

**4. `.tb-league` was still ellipsing, at 430×932 and in landscape.** The earlier fix keyed it at
`max-width: 420px` and measured 102px of box against 116px of text one breakpoint up. Now `≤520px`
**or** the landscape-phone tier — that tier is short, not narrow, so its width tells you nothing
about the head's actual space.

**Measured after**: flank↔stage overlap **0.0px on every viewport** (was 22–32px *under a
plinth*) · lens dead middle **843px → 10px (1%)** on desktop, ≤28% on phones · board share
**72 · 82 · 79 · 69 %** at 1366 / 1440 / **1489** / 1920 (was 63 · 64 · **57.8** · 61.5) · ranks
**9 · 8 · 9 · 10 · 8 · 9 · 9 · 12**, every tier still clearing its floor.

**Gate**: `league_assert.mjs` — **347 assertions**, plus a **`short-wide` 1489×838** viewport and
two new bounds (**no flank may touch the stage**, 0px tolerance; the **lens strip's dead middle**
on the rung's own 34% budget). Both were **mutation-verified**: reintroducing the nowrap pill on
the old 920px board fires the flank bound at **30.8–40.8px**, and reverting the chips fires the
lens bound at **48–51%**, against **0.0px / 1%** on the shipped build.

**⚠ The contrast sweep caught one of this pass's own additions the moment it joined.** The chip
counter declared an **alpha** background, and a probe walks up to the first element that DECLARES
a colour — so on the selected chip it read past the 92%-white pill to `--mat-ink` and reported a
genuinely-13:1 label as **1.00:1**. The pixels were fine; the *declaration* was not, and the same
arithmetic in reverse is exactly how an unreadable label ships. **Both surfaces are opaque solids
now** (the composites the alphas produced, frozen), which is this file's existing rule — the same
one `.pod-clock` already carries. `.pod-banner-sub` went **3.8:1 → 6.7:1** for the same reason.
The sweep now covers **20 text styles**, up from 17.

#### THE BUDGET, SPENT 2026-08-05 — the gap was never the gap, and two axes are free

My verdict on the DEAD MIDDLES build: *"cards and elements still crammed together in laptop version
(space out silver league card, all/oa/ot/psa card, podium card, 4th place card, with each other),
and enlarge the eyecon badges on podium. and make the elements in podium card bigger to prevent
white space."*

**1. THE GAP WAS MEASURED, GROUPED, ASSERTED — AND NEGATIVE.** Every struck object on this board
ends in a zero-blur offset shadow *with a spread*: `.tb` carries `0 6px 0 3px var(--mat-ink)`, so
**9px of outlined lip is painted below a border box that `getBoundingClientRect` reports as ending
at its border**. The column's rhythm was `6 / 15 / 13` of layout, which is **−3 / 10 / 4 of
visible space** — the band's lip and the filter's top edge were *overlapping*, and the harness's
own rhythm check called the column correctly grouped because it was subtracting the wrong two
numbers. Same failure this lock has recorded twice about the wrong *device*; this one is the wrong
**quantity**.
- The gate now computes an **optical** gap — next card's border box minus the previous card's
  painted bottom, counting only **zero-blur** layers (a soft cast shadow is depth, not an edge) —
  and floors the tightest at **3px** on desktop. Shipped: **4/12/9 · 5/13/11 · 7/17/15** by tier.
- ⚠ **A lip is part of the object, not part of the gap.** Anywhere in this app that spaces struck
  cards, the layout gap must be read as `gap − (offset + spread)`.

**2. A THIRD HEIGHT STEP, because the budget is the design.** On this page every vertical pixel is
a rank: `league_assert` fails under **8 ranks visible**, so the stage may only grow into slack that
actually exists. Measured before touching anything — the 8th rank ended at y=737 and the scroller
ends at (viewport height − 8):

| viewport | slack, before | tier it was on |
|---|---|---|
| 1366×768 | **22.7px** | compact |
| 1280×800 | 54.7px | compact |
| **1489×838** — the reported window | **92.7px** | compact |
| 1536×864 | 49.5px | compact |
| 1440×900 | 85.5px | full |

**Both of the viewports a 1080p panel at 125% scaling produces** — the commonest desktop setup
there is, in either width — were on the *small* stage holding 50–93px of unspent budget, because
the full-stage step was keyed at `min-height: 860px`: drawn just under the one tall machine the
matrix happened to contain, not at the height that can pay for it. Re-keyed to **≥830**, plus a
new **≥900** step for windows that can afford more still.

| | ≥620 (768, 800) | ≥830 (838, 864) | ≥900 (900, 1024, 1080) |
|---|---|---|---|
| optical gaps | 4 / 12 / 9 | 5 / 13 / 11 | 7 / 17 / 15 |
| badge rings 1/2/3 | 71 / 69 / 69 | **95 / 85 / 85** | **109 / 97 / 97** |
| plinths | 108 / 92 / 78 | 124 / 100 / 84 | 136 / 112 / 94 |
| flank module | 181×118 | 189×160 | 189–259×184 |
| slack left | 12.7px | 26.2px | 34.6px |

**3. THE STAGE'S HEIGHT IS THE CHAMPION'S COLUMN — so 2nd and 3rd are free and he is not.** +1 of
`--face` on place 1 is −1 from the ladder, and the mass floor (`block ≥ 0.78 × its own figure`)
drags the plinth up behind it. The same pixel on 2nd or 3rd costs **nothing** until their column
reaches his — 234px under a 277px champion at ≥830 — which is where their badge and plinth growth
comes from at zero cost.
- ⚠ That asymmetry is a standing invitation to spend "make the badges bigger" on the two cheap
  ones and end up with **the crowned portrait as the smallest of the three**. New bound: the
  badges must step down `1 > 2 ≥ 3`, ordered rather than pinned.
- ⚠ **1366×768 gives the champion's badge back** and takes the separation instead. It clears the
  floor by ~13px, the gap is charged three times down the column, and between the two things
  asked for the separation was named first and costs a third as much. Stated rather than hidden.

**4. THE FLANKS WERE MADE UN-CLIPPABLE AND THEN LEFT CONTENT-SIZED.** The pass before this one
fixed the overflow and stopped: each module was a **142×74 pill adrift in a ~197px track beside a
283px stage** — 28% of its width and 74% of its height empty deck, which is the white space that
got reported. **Both of its axes are free**: the track is `1fr`, and the deck's row is sized by the
stage, so a flank grows in either direction for nothing. Now `width: 100%` under a 264px cap with
a per-tier `min-height`, `column-gap` 8→16, and type at 21/25/28px. New bound: **≥85% of its own
track and ≥40% of the stage's height**.

**Measured after**: ranks **8 · 8 · 8 · 8 · 8 · 11** across the desktop matrix, every tier still
clearing the floor · optical gaps **−3/10/4 → 5/13/11** at the reported window · champion badge
**71 → 95px** there, 2nd/3rd **67 → 85** · plinths **108/82/66 → 124/100/84** · flanks **82%/27%
→ 100%/58%** of track and stage · board share unchanged at **72 · 79 · 82 · 69 %**.

**Gate**: `league_assert.mjs` — **407 assertions**, plus a **`five-four` 1280×1024** viewport and
three new bounds. 1280×1024 is here for a **code path, not a device**: every wide entry in the
matrix is ≥1400, so `--stage-w: 620px` inside a 1060px board — what *every* 1024–1399px window
≥830 tall renders, with the tightest flank tracks on any desktop tier — was reachable by nobody.
⚠ It is **not** the ranks-budget case: slack rises with height *inside* a step, so a height step's
binding member is its **shortest** window (1489×838 for ≥830, 1440×900 for ≥900), both already in
the matrix. All three bounds **mutation-verified** by reintroducing the defects together: flank
fill fires at **49–82%** against the 85% floor, the badges at **95/105/105**, and the rhythm at
**6/15/13 layout / −3px optical**.

#### THE FOURTH DEAD MIDDLE 2026-08-05 — the fix was right and was keyed one tier too high

A refinement *within* the lock above, and it changes exactly one of its criteria: **which object
owns the head's elastic track**, at **≥1024** instead of only at **≥1400**.

The pass above found the band stranding the same way the rung did and fixed it — but only inside
`@media (min-width: 1400px)`. Below that key `.tb-name` still sat in the `1fr` track, so on a
**1366×768 laptop — the most common desktop viewport there is — 365px of a 914px head was
nothing at all**, between the division name and the first plate of the trophy road. **40% of the
band.** The pips huddled against the multiplier chip at the far right. Fourth time for this one
mistake, and the first three are all recorded above: *the elastic track was a left-aligned text
box, not the object that looks better wider.*

`grid-template-columns: auto minmax(0, max-content) minmax(min-content, 1fr) auto auto` plus the
spread road and its filled rail now start at **≥1024**; the ≥1400 tier inherits them and renders
**pixel-identically to before** (125.8px, 11% — verified, not assumed).

**⚠ THE OLD RULE'S SAFETY ARGUMENT WAS WRONG, and moving it down is what exposed that.** It read
*"`max-content` on the name is safe only here: this tier starts at 1400px"*, and *"this way the
NAME ellipses first, which is the correct thing to lose"*. **Measured, it does not.** A
`max-content` track is maximised **before** an `fr` track expands, so a 36-character name took
515 of 914px and squeezed the road to **183px — under the five plates' own 252px minimum**, which
drew them **straight through the multiplier chip**. Not an overflow (they never reach the band's
edge, so an escape check cannot see it), and not visible either, because every object in the head
is opaque. **The floor belongs on the ROAD, not on the name**: `minmax(min-content, 1fr)` inverts
it, because the name track's base size is 0. Same pathological name now ellipses and the road
holds at **256.9px**. Width was never the safety; the *give-way order* is.
- ⚠ **The margin is real but it is not the guarantee.** `division_name` is a clamped index into
  five server constants (`league.py`), so the worst case that can actually arrive is
  **"Platinum" at 191px against ~560px of track**. That is why this is safe at 1024. The floor is
  why it stays safe if that ever stops being true.
- ⚠ **The landscape-phone tier is NOT a candidate and was not touched.** Its ~356px left column
  cannot afford five labels — the lock above records two failed attempts at widening it, and the
  `min-height: 620px` key keeps it out by construction.

**Measured**: head dead middle **365.6px → 86.9px of a 914px head (40% → 10%)** at 1366×768 and at
1024×700, **401.3px → 95.8px of 990px (41% → 10%)** at 1280×1024; with the longest name the server
can actually send, **36% → 8/9%**. Unchanged above: **11%** at 1440×900 and 1489×838, **13%** at
1920×1080. Phones untouched — 9% at 360, 16% at 390, 12% in landscape — so the budget below passes
them on **geometry, not on an exemption**. The road under pressure holds at exactly its own
minimum (**256 / 275.6px** against 252 / 272) with the name ellipsed, and **0px of collision and
0px of escape on every cell measured**.

**Gate**: `league_assert.mjs` — **424 assertions**, up from 407, and the two new ones run on every
viewport in the matrix:
- **the band's dead middle**, on the rung's own 34% budget — the third object to carry it, which
  is the point: this mistake is not an incident, it is the one this layout keeps making;
- **nothing escapes the band**, at 0.5px. `.tb` sets `overflow: hidden`, so this failure is
  **invisible on screen** — the road is simply cut off at the band's edge — while
  getBoundingClientRect sees it leave. The viewport sweep cannot help: an object escaping the
  band is still inside the window. Same blind spot as the flank drawn under a plinth.

Both **mutation-verified**, and the dead-middle one twice over: it fires at **40% / 41%** both
against a re-injected pre-2026-08-05 head *and* against a real bundle of the old CSS (a stale
server answered one run — the numbers it produced are exactly the baseline's, which is as honest
a mutation as could be asked for). A road wider than its band fires the escape bound at
**501.5px / 433.3px**. On the shipped build: **10% / 0.0px**.
- ⚠ **That stale server is also the warning.** Running `league_assert` by hand against a `serve`
  session skips the script's own `require_alive` guard, and a dying server reports a **false RED**
  the same way a stranger's build reports a false green. Check the server before *and* after a
  hand-run, or run it through `start-harness.sh`.

**⚠ The two viewports this change is visible on are `laptop` 1366×768 and `five-four` 1280×1024**
— the 914px head and the 990px one. Both were already in the matrix (the entry above added the
second one hours earlier, for the stage rather than for the band), which is the only reason this
could be measured before and after rather than argued about. **Everything ≥1400 renders
pixel-identically**, because the rule it used to own now reaches it by inheritance.

#### THREE CARDS 2026-08-05 — the head is one object, and the column is re-cut around it

My verdict on the shipped board: *"combine top 2 cards silver league and role filter into 1 and make it
seamless, and restructure the positioning of cards and elements in the page accordingly"*. A
refinement *within* the lock, changing **two** of its criteria by name:

- **Changed**: the lip ladder's **medallion** rung loses `.lb-filter`. It is `.pod-face`
  `.lg-face` `.sheet-face` now. A rung **giving an object up** is always safe — the ladder's rule
  bounds additions — and nothing was promoted into the space.
- **Changed**: the rhythm criterion. *"The band and its filter sit closer together than the filter
  sits to the stage"* is retired, because the pair it compares no longer exists. It is replaced by
  **the seam** (below), which asserts the same grouping structurally instead of inferring it from
  a ratio between two gaps — and the old form had already passed on a build where those two cards
  **overlapped**.

**The strip renders inside `.tb`, under `.tb-readout`, as a third full-bleed row.** `TierBand`
takes it as `children`; the state stays in `Leaderboard.tsx`, because `role` is the query key
`useLeaderboard` runs on and threading five values through the band to render markup it does not
own is a worse coupling than a slot.

**⚠ EVERY BOUNDARY THE STRIP USED TO DRAW IS DELETED, not restyled to look joined.** That is what
makes "seamless" structural rather than a set of numbers to keep in sync: no radius (the card's
`overflow: hidden` + 16px clip supplies the corners), no side or bottom border, and **no lip**. A
hard lip is how every object on this page says *"I end here"*; a strip that merely sits flush but
keeps its 3px one paints that mark across the middle of a card, in the one place nothing ends.
What is left is the same `border-top: var(--mat-out)` `.tb-readout` already used, so the head is
**three panels behind one keyline** — metal identity, white instrument, grey control tray. The
tray keeps `--chip-mid #EDF1F8` rather than deepening to `--chip-lo`: every contrast value on it
was certified against that surface, and `#DCE3EE` puts the unselected chip at 4.67:1 against a
4.5:1 gate.

**The column is three objects now, so its spacing was re-cut rather than inherited.** The merge
returned a whole gap plus the strip's own two borders; all of it went into the two gaps that are
left instead of into having more of them. **Optical** (layout minus the lip that paints below it):

| tier | before (band/filter/stage) | after (head/stage) |
|---|---|---|
| ≥1024 ≥620 (1366×768) | 4 / 12 / 9 | **10 / 8** |
| ≥1024 ≥830 (1489×838) | 5 / 13 / 11 | **13 / 11** |
| ≥1024 ≥900 (1440×900) | 7 / 17 / 15 | **17 / 13** |

The tightest **visible** gap on the laptop goes **4px → 8px**, and the two cards that were 4px
apart are one card. Slack over the 8-rank floor is **13.7 / 25.2 / 37.6 / 161.6 / 217.6px** across
the desktop matrix — the laptop *gains* a pixel over what it shipped with, which is why 17px is
what that tier uses where the taller steps use 20 and 22.

- ⚠ **ABOVE > BELOW, and it is bounded now.** `.pod-deck`'s own CSS has claimed since 2026-08-04
  that *"above > below is what makes it read as a stage rather than as the next card down"* — the
  top three and rank 4 are one ranking, so the ceremony belongs to the board beneath it. **Nothing
  checked it, and all three desktop tiers had drifted the other way** (17 above, 18 below). A
  comment is not a constraint.
- ⚠ **`.lb-filter` left the one-edge bound**, and that is not a weakening. Its edges are the
  band's *padding* box now — inset by exactly one border-width, which that bound reads as a
  disagreement. What it is inset from is checked far more tightly by the seam.
- The landscape-phone tier's `grid-column` list drops it too: it is a row inside `.tb`, not a grid
  item of the column.

**⚠ THE FOURTH DEAD MIDDLE WAS INSIDE THE STRIP, AND ITS OWN GATE READ 1%.** A merge makes two
objects agree that never had to before: the lens row sits directly under `.tb-readout`, which is
the *identical* shape — a left object, a right readout, slack between — and which has tied its
two ends together with a 2px groove since 2026-08-04. The lens row left ~400px open. Worse, the
`lensFill` bound said the strip was **1% empty**: `.lb-chips` is `flex: 1 1 auto`, so the GROUP's
right edge sits 10px from the readout while its last **chip**, clamped by `--chip-cap`, is 400px
away. **Fifth instance of measuring the box instead of the ink** on this page (`.lg-nm`,
`.tb-name` and the two flanks are the others).
- `.lb-filter:has(.lb-count) .lb-chips::after` — same material as `.tb-chase::after`, no new hue
  and no new element. It takes exactly the leftover because flexbox freezes a `max-width`-clamped
  item and redistributes to the rest, and `:has()` keeps it from drawing a rule to nowhere when
  there is no readout to reach.
- The bound now measures **from the last chip** and against **what the connector does not span**:
  `empty = gap − ::after width`, on the same 34% budget. Shipped **~1%** of `gap ≈ 400px`;
  mutation-verified by removing the connector, which fires at **36%**.

**Gate**: `league_assert.mjs` — **433 assertions**, up from 424. **THE SEAM** is measured four
ways, because "seamless" is four things that can break independently: the strip is **nested** in
the band (not a sibling styled to look adjacent); it starts **0px** below the row above it; it
reaches **both** inner edges (±0px); and it draws **no radius and no outer zero-blur shadow** of
its own. The non-stacked tier now reports the rhythm separately, because a green line reading
*"the column runs 11/−387.4px"* is how a reader learns to stop reading the green lines.

**Mutation-verified in three builds**, one per failure class: the lens as a **sibling** (fires on
all 9 viewports), the lens with a **6px margin and a 999px radius** (`toRowAbove` 6, `insetL/R`
+12/−12, `radius` 999 — every input observably off its passing 0), and the lens keeping its **3px
lip** (fires the deepest branch on all 5 desktop viewports). The rhythm order fired at **19 above
/ 23 below**. On the shipped build: nested, 0px, ±0/0px, no radius, no lip.

#### BIGGER, AND MEASURED 2026-08-05 — the third "bigger" on one card, and the void was VERTICAL
> *"enlarge the podium card and everything inside the card"* — a refinement **within** the ARCADE
> lock. Nothing is restyled: the same objects, the same material, the same recipe, larger.

**THE CARD IS ALREADY AS WIDE AS THE PAGE.** `.pod-deck` is full-board-width at every tier, so
"enlarge the card" can only mean **height plus interior**, and the interior has exactly three
cost classes. Naming them is the whole of this entry, because the previous two "bigger" reports
were each spent on one class and left the others untouched:

| what | costs | why |
|------|-------|-----|
| the CHAMPION's column (badge, plinth, name, score) | **the ranks budget, 1:1** | the stage's height *is* place 1's column |
| 2nd and 3rd, and both FLANKS | **nothing**, up to the champion | the deck's row is sized by its tallest child |
| the stage's WIDTH | **the flanks** | `--stage-w` is a fixed track; the flanks are what is left of the row |

That third line is why the stage stayed at 520/620/700 and this pass is a height pass. Widening
the stage is free against the ranks budget and *not* free against the card — it is taken straight
out of the two modules, which are also "inside the card".

**THE FLANKS WERE THE VOID, AND IT WAS INVISIBLE TO EVERY BOUND.** 08-05 already made the flank
fill its cell *across* and wrote "the flank fills its cell" into the CSS. Down the other axis it
was **118 of a 232px row — 51%** — so ~57px of empty deck sat above **and** below each module.
Nothing could see it: the module's own box was full, its cell was full across, and the deck had no
overflow. `min-height` 118/160/184 → **172/218/248**, which is the single largest visible change
here and cost the ladder nothing.

**Shipped**, per tier (before → after):

| tier | stage | champion block | badge ring | flank | ranks slack |
|------|-------|----------------|-----------|-------|-------------|
| ≥620 · 1366×768 | 232 → **242** | 203×108 → **203×110** | 71 → **77** | 118 → **172** | 21.7 → **11.7** |
| ≥830 · 1489×838 | 278 → **298** | 273×124 → **273×134** | 95 → **103** | 160 → **218** | 33.2 → **13.2** |
| ≥900 · 1440×900 | 308 → **336** | 273×136 → **273×152** | 109 → **119** | 184 → **248** | 45.6 → **17.6** |
| phone · 390×844 | 261 → **279** | 135×118 → **135×126** | 85 → **93** | caption row | 55.3 → **34.8** |
| phone · 360×800 | 229 → **249** | 125×102 → **125×112** | 71 → **79** | caption row | 62.3 → **39.8** |

Numerals, crowns, names and scores scale with them. **Landscape phone is deliberately unchanged**:
its ladder is a second column, so the ranks gate cannot see the stage's lip running under the
floating nav — the tier's own CSS has said since 08-04 that growth there is unpayable, and it is
the one tier where that is still true. **360×800 goes 9 ranks → 8**: it clears the floor, and it
is the one place the card was bought with a rung.

⚠ **ON A PHONE THE PLINTH IS CAPPED BY WIDTH, NOT BY THE BUDGET.** 390×844 held 55px of slack and
still could not take it: the champion's block is `1.26/3.26` of a 344px stage = **135px**, and a
block taller than it is wide is the tower the mass gate forbids. `--pl-h` stops at 126 with 35px
of budget unspent, and the mass floor then caps the FIGURE at `block/0.78`. The desktop tiers are
budget-bound; the phone is geometry-bound, and the two look identical until you measure.

⚠ **THE HORIZONTAL PADDING CAME DOWN WHILE THE VERTICAL WENT UP.** The binding flank on the ≥900
step is not 1440×900's 189px cell but **1280×1024's 169px** one, where `TOP 3 PROMOTE` at 12px
needs ~119 of the 125px that 22px of side padding would leave. A wrapped three-line module is only
free by luck.

**Gate**: `league_assert.mjs` — **438 assertions**, up from 433. One new bound, `flankFill`, and it
is **two-sided on purpose**:
- **floor** — the shorter flank must reach **65%** of the stage it stands beside. This is the void
  above, stated as a number.
- **ceiling** — and neither flank may exceed the stage. *"It was free"* is exactly the argument
  that ends with the ceremony as the short object on its own deck.

It fires only where the modules share the stage's row, detected from geometry (`flank.top <
stage.bottom`) rather than from a hard-coded breakpoint — on a phone they are a caption row
**below** the stage and the ratio would mean nothing.

**Mutation-verified in two builds, one per branch.** The **floor** fired on the pre-change build
itself — 51%/58%/60% across all five desktop viewports, which is the cleanest possible proof that
the bound describes the reported defect and not the fix. The **ceiling** fired at `min-height:
400px` beside a 242px stage. Every other podium bound already in the file — plinth order, badge
order, mass floor 0.78, the tower ceiling, the 8-rank floor — held unchanged through all of it.

#### THE RARITY LADDER 2026-08-05 — divisions stop being metals, and the ink rule was never gated

My brief: *"i like the current design of the leaderboard page but not really the color choices
(including the tiers as they are too basic and not vibrant and wild enough) … more wild and
vibrant but still beautiful and game-like addicting"*.

**"I like the current design" is the load-bearing half.** Every geometry criterion this lock
carries — the one edge, the lip ladder, the ranks budget, the optical gap, the three height
steps, the elastic-track rule, the flank bounds, the plinth mass floor — is untouched and still
gated. **This pass changes colour and nothing else.** Two criteria change, both named, plus one
defect found on the way.

**1. ⚠ DIVISIONS ARE A RARITY LADDER, NOT MATERIALS. This retires "hue is identity … cast in the
division's own material"** as a *literal* rule, which I chose over a metal-true
alternative. The five divisions now read as game-rarity tiers — vermilion, electric azure, gold,
ultraviolet, prismatic aqua — so **"Silver" is painted blue**, deliberately: the colour marks the
rung, it no longer illustrates the noun. This is the direct answer to the complaint, and it is
the *third* time this file has recorded the same root cause. The ARCADE pass already wrote it
down — *"Silver's metal IS grey, so the largest surface in the app desaturated at the tier most
of the cohort sits in"* — and fixed it only for the **canvas**, leaving the band, the road, the
plinths and the wash still cast in literal metal. Four of five divisions still rendered a pale
wash on the object that names them.
- **Vividness was never the constraint, which is the finding that made this cheap.** Measured
  before choosing anything: every *new* saturated base clears the 4.5 floor with room to spare
  and the ladder as a whole gains margin (bronze **5.6 → 5.5:1**, silver **7.2 → 7.2:1**, gold
  **7.7 → 9.5:1**, platinum **5.8 → 5.5:1**, diamond **8.0 → 10.0:1**). The old palette was
  desaturated **by choice, not by
  contrast budget**. Only ultraviolet had to be lightened from the requested `#A855F7` (4.2:1,
  under AA) to `#B478FA` — the hue is what reads as ultraviolet, not the darkness.
- **Each band carries a SECOND hue** in a thin `--f-flash` rim at the top of the head's hard-stop
  stack (bronze→gold, silver→lilac, gold→cream, platinum→hot pink, diamond→magenta). One extra
  stop in one existing gradient; it is what makes the head read as two-tone enamel rather than as
  one tint, and it is the whole of "wild" that the base colours cannot buy on their own.
- ⚠ **The stack still ends in an opaque light solid, the canvas still measures >0.7, and the band
  still measures under the 0.86 "that is white, not metal" ceiling.** Those are the three things
  that made two dark boards fail, and none of them moved.

**2. THE LADDER'S REPEATED OBJECTS GET COLOUR; THE BOARD DOES NOT.** I chose this over a
louder variant that tinted the board surface itself. The rank token wears a light tint of the
division, the avatar medallion's lip wears the row's role hue, the movement pill goes vivid mint,
and the neutral family shifts from **cool blue-grey to warm violet-grey** so it belongs to
`--mat-ink` instead of to a dashboard. **The board interior stays `#FFFFFF`** — 27 names and 27
scores are what the page is actually for, and the five struck objects per row lose their pop the
moment the surface behind them stops being neutral. This is the same reasoning the ARCADE pass
used for the gauges, spent on the four objects it did not reach.

**3. ⚠ THE DEFECT: `.tb-league` HAS BEEN UNDER AA ON THE BRONZE BAND THE WHOLE TIME, and the
gate cannot see it.** `league_assert` fixes the board at **division 2**, so the contrast sweep has
only ever probed the **Silver** band — the other four metals are never measured. On Bronze
(`--f-lo: #CE8746`) the shipped `#2E3440` lands at **4.27:1**, under the 4.5 floor the same file
enforces everywhere else, *under a comment that was added specifically to fix this label's
contrast*. It went one step and stopped. Fixed by taking `.tb-league` to `var(--ink)` — hierarchy
there is carried by size and weight (800/25px against 600/16px), never by that 1.5% of luminance —
and by holding **every** new `--f-lo` at ≥5.3:1 against it, not just the one the harness looks at.
- ⚠ **A gate pinned to one fixture only tests that fixture.** The band, the road, the plinths and
  the wash are all per-division and only one division is ever mounted. The **new per-division
  sweep** mounts all five and re-runs the two claims that are actually per-metal (the head's ink
  is readable; the band is still material rather than white). Cheap — no geometry, no viewport
  matrix — and it is what turns "four of five metals are unmeasured paint" into a gated surface.

**4. ONE GOLD.** The `--gold-*` family was still `#DFA828` while the ladder's Gold division became
`#FFB800`, so a gold **banner** sat on a gold **plinth** in two different golds, a few pixels apart
on the same deck. Unified to the division's own gold. The lock's rule is that the mechanic's gold
and a division's gold never **collide in meaning** — never that they differ in hue. Both inks
re-measured: **8.3:1** on the fill, **6.9:1** for the word on white, and that split stays
load-bearing.

**5. ⚠ THE DECK'S FLANKS WERE STILL BEIGE, and the first fix was too timid to see.** The blooms
went in at `.30` in the very **bottom corners** — which the plinths cover — so a screenshot showed
the same field of beige the comment above it claims to prevent. This card had **~15:1** of ink
headroom and was spending none of it. Base is a real amber now, the pure-white top band is a warm
tint (a `#FFFFFF` stripe under a saturated band is the one hard edge on the card), and the blooms
moved **up** to wash the flanks rather than the floor. **Third time this file records it**: "the
numbers pass" and "it reads as vibrant" are different claims, and only one of them has a gate.

**Measured after**: `league_assert` **466 assertions, 0 failures** · every division's band clears
the 0.86 "that is white" ceiling (**0.303 · 0.409 · 0.555 · 0.300 · 0.590**) and every head +
plinth numeral clears 4.5:1 on its own metal · all **20** probed text styles still clear 4.5:1 ·
five distinct pips, three distinct plinths, zero rasters, canvas luminance unchanged · rank-token
chroma **18 → 51** · `aurora_assert` 52/0 · typecheck clean.

**Mutation-verified**, all four new bounds, by reintroducing every defect at once — **20 failures,
exit 1**: `.tb-league` fires at **exactly 4.27:1 on Bronze** (the arithmetic's prediction, now
measured) · rank-token chroma at **18** against the 32 floor, on every viewport · the medallion
lips at **1 colour**. ⚠ **And it found one more**: the old `#2E3440` measures **4.17:1 on the NEW
platinum band** — so keeping that token while shipping the rarity ladder would have shipped a
*second* sub-AA label, on a division the harness had never probed either.

**Out of scope, deliberately**: every layout, spacing, size and geometry decision in this lock;
the podium's gold **spotlight** staying gold rather than per-division (the deck is the *promotion*
object — identity is carried by the band, plinths, road, crest and wash, and that split is still
right); the role hues' **word** colours (they are contrast-pinned on white — only the bar
highlights brighten); the board interior staying `#FFFFFF`, which I chose over a tinted
variant; the ceremony's from→to pills staying generic (the payload carries division names as
strings, and mapping name → metal there would be a second source of truth for the ladder); the
promotion mechanic; the backend.

#### THE LADDER OF LIGHT 2026-08-06 — the names catch up, the field becomes the division

My brief: *"rename all tiers to match the colors and make them simple and catchy. and change the
background of the page match more beautifully with all page elements, and improve the top card,
it is too bad and ugly now, maybe can have lesser things or smaller size you decide."*

Three criteria change, all named. Geometry, the lip ladder, the ranks budget, the one edge, the
elastic-track rule and the flank bounds are untouched and still gated.

**1. ⚠ THE DIVISIONS ARE NAMED FOR THEIR COLOUR — `Ember · Volt · Solar · Nova · Prism`.** This
completes the pass above, which repainted the ladder and left the *nouns* behind: the loudest
word on the page was the one thing contradicting it, because a band reading **"Silver League"**
in electric azure asks the reader to resolve a contradiction before they can read the rung. Each
name **is** its colour, and the set escalates the way light does — a coal, an arc, a star, a star
going off, and light split into all of it. The currency is **Lumens**, so the ladder a student
climbs is now made of the thing they earn. Costs no migration: the DB has stored `division` as an
integer since 016, and `division_name` is derived (`tools/gamification/league.py::DIVISIONS`, the
single source).
- ⚠ **The internal keys were renamed too, and that is the half that matters to the next author.**
  `data-metal="silver"` painted electric azure for a whole pass — the same contradiction one
  layer down, where only a maintainer meets it. `Metals.tsx` → **`Tiers.tsx`**, `METALS`/`Metal` →
  `TIERS`/`Tier`, `data-metal` → **`data-tier`**, values `ember|volt|solar|nova|prism`. A rename
  that stops at the display string leaves the contradiction alive in every CSS selector.
- `PLACE_TIERS` is still a **separate axis** from the divisions (first place is gold in every
  division) but now draws from the same five: `solar / volt / ember`, which is the ladder's own
  top three read as 1-2-3. The podium and the ladder are one set of colours instead of two.
- The names are also **shorter** (5 characters at the longest, against 8) — which is what pays
  for the larger name in criterion 3.

**2. THE FIELD IS THE DIVISION'S OWN WEATHER, and this retires "the field is FIXED".** That rule
was right about what it was fixing (a grey Silver page) and produced the report this pass answers.
The canvas carried **six** hues — pink, cyan, violet, green, amber over four-hue diagonal candy
stripes — at the same weight as the objects standing on it. Two failures, and neither is about
loudness: it carried hues that appear **nowhere else on the page** (nothing is green; the
up-arrow's mint is a 10×10 pill), and it argued with the band, the deck and the ladder separately.
- **The rule now: three families, and every one is already an object on the page** — the
  DIVISION's hue (`--arena-wash`), its PARTNER (`--arena-glow`, the counter-note that keeps a
  one-hue field from reading as a tint), and GOLD (the mechanic — the zone, the multiplier, the
  chase number and the deck are all gold, so the footlights are the page's own accent rather than
  a sixth colour). Eight layers become **six**; five blooms become three plus a spotlight.
- **The stripes are ONE hue at `.10` on a third duty cycle**, against four hues at `.13–.16` on a
  half cycle. Same 135°, still parallel and uniform, still not a dot grid and still not the banned
  sunburst — just no longer the loudest object on the page.
- **`--arena-base`, `--arena-deep` and `--arena-stripe` are per-division as a SET.** This reverses
  *"ONE deep surface, not five — ground stopped being identity when the canvas did"*: the criterion
  that changed is the canvas, so a single violet apron under an Ember board is now a hue the page
  carries in exactly one place. **Variety did not leave, it lives on the LADDER** (27 role-tinted
  gauges, medallions and rank plates) — a field is a field.
- The deck's corner blooms were *"in the CANVAS's own hues"* **in the comment only** — fixed pink
  and fixed cyan, written when the canvas was fixed. They read `--arena-glow`/`--arena-wash` now,
  which is what that sentence always meant.

**3. THE TOP CARD GETS A BASE AND A FOCAL POINT.** It measured well and read badly: at 1148px it
was a **9.6:1 letterbox of two pale rows**, above a cream deck and a white ladder, with six
evenly-weighted objects strung along a line. Nothing was wrong with any one of them.
- **The readout row is a dark `--mat-ink` CONSOLE**, not a white strip. It gives the card a base,
  and it turns three rows into *badge / display / controls* — three materials that say what the
  rows are. Not a new material either: `.pod-clock` and `.tb-clock` are already `--mat-ink` HUD
  chips holding white type, so this is that chip grown to the row it always was. Gold on near-black
  is the one place this palette gets to be an arcade readout — the chase number goes from **6.9:1
  to 10.0:1**, which is the rare change that is louder *and* more legible.
- **The leader rule is deleted.** A 2px groove spanning ~700px between the chase and the hook —
  furniture invented to fill a void, and the third-longest hairline on a page whose recipe bans
  hairlines. On a console the space between two readings is what a readout looks like.
- **The name and the crest grow** (26 → 29/34px, 38 → 42/50px); the road's `1fr` absorbs it, and
  the locked rungs go `.58 → .74` so three of the five plates stop reading as washed-out noise.
  ⚠ **The road STAYS, and the "lesser things" option was measured before being declined**: the
  head's dead-middle bound is 34%, and with the road gone a 1148px head holds ~686px of content —
  **39% empty**. The road is not decoration there, it is the only elastic object in the row.
- ⚠ **HEIGHT IS NOT FREE, and 1366×768 is the window that cannot pay.** The first version (46px
  crest, 31px name, 12px padding) put the head at **77px** and cost the **eighth visible rank** on
  the most common laptop — the exact viewport the ranks budget exists for. Keyed at ≥1400 for the
  large step and a modest one below, per this lock's own rule that *a height step's binding member
  is its shortest window*.

**Measured after**: `league_assert` **490 assertions, 0 failures** (was 466) · five divisions paint
five distinct fields, every one a light solid (**0.941 · 0.946 · 0.965 · 0.928 · 0.959**, floor
0.70) · every band still under the 0.86 ceiling (**0.303 · 0.409 · 0.555 · 0.300 · 0.590**) · the
console at **0.018** · `repeat` on layer 5 of 7 · all 20 probed text styles ≥4.5:1 · ranks visible
≥8 on every viewport · `aurora_assert`, `home_hud_assert`, `league_logic` and pytest green ·
typecheck clean.

**Mutation-verified**, all three new bounds at once — **28 failures, exit 1**: a white readout
fires the console ceiling at **1.000** *and* drags `.chase-n`/`.chase-l`/`.tb-hook` to
**1.54 / 1.72 / 1.72:1**, which is the coupling the CSS comment claims (the inks are cut *for* the
dark fill, so reverting the fill silently ships three sub-AA labels) · one extra bloom without a
matching `no-repeat` fires *"`repeat` on layer 5 but the tiling gradient is layer 6 of 8"* · one
shared `--arena-base` fires *"the five divisions paint 1 distinct canvas base"*.
- ⚠ **The first version of the layer check was VACUOUS and had to be rewritten.** Chrome *cycles*
  a short `background-repeat` list up to the layer count before reporting it, so comparing the two
  computed lengths can never fail — and the shorthand's final colour-only layer counts as an image
  layer of `none`, so "six gradients" computes as seven. What a cycled list actually does is slide
  `repeat` onto the **wrong layer**, so that is what the gate reads now.

**Out of scope, deliberately**: every layout, spacing and geometry decision in this lock; the road
(see criterion 3 — its removal is a layout regression, not a simplification); the multiplier
module, which is loud on a standing request; the deck's gold base (it is the *promotion* object);
the board interior staying `#FFFFFF`; the ceremony's from→to pills; the promotion mechanic and the
economy. `tools/leaderboard/` was **deleted** on 2026-08-06: `crest_art.py`, `generate_crests.py`
and `generate_board_art.py` were dead raster generators for art the board no longer paints (every
crest is an inline path, and `league_assert.mjs` fails on any board `url()`), and their prompts
still described the divisions as literal metals — the wrong model of the ladder. The orphaned
`public/brand/tiers/*.webp` remain flagged, not deleted.

#### THE ROAD LEAVES THE BAND 2026-08-06 — Volt turns blue, and locked stops being an opacity

My brief: *"volt color does not look good, and the texts in the tier color card do not have good
contrast and are somewhat camouflaged and not readable."*

Two criteria change. Everything the lock above pins — the console, the field, the names, the
geometry, the ranks budget, the lip ladder — is untouched and still gated.

**1. VOLT IS ELECTRIC BLUE `#4593FF`, NOT CYAN `#22B8F0`.** The cyan was chosen while the rung was
still called **Silver**, as a literal "azure", and it survived the rename by inertia. Measured, the
problem is a spacing one: it sat at **196°** against Prism's **174°** — the ladder's two coolest
rungs **22° apart on the wheel**, the pale one in the middle of the climb and the vivid one at the
summit, which is the same collapse the silver/platinum pair produced and the rarity ladder exists
to prevent. `#4593FF` is **215°**: 40° clear of Prism, 53° clear of Nova, still HSL S=100%, and the
only hue a name meaning *voltage* can wear without borrowing Solar's gold. Contrast is unchanged as
a claim — **5.33:1** for `--ink` against the old 8.8:1, both far over the floor.
- ⚠ **Eight sites author this one colour**, and the gate only reads three of them: the band tokens,
  the road pip, `.pod-slot[data-place="2"]` (second place *copies* the volt palette rather than
  reading it — the one object that can silently fall out of step), the arena field's five tokens,
  the rank-token tints, `Tiers.tsx::STOPS` (the crest, authored in TSX) and the promotion confetti.
- The field's **partner** (`--arena-glow`) moves to the band's own `--f-flash` violet
  `rgba(150,110,255,.32)`. The old partner was violet too, but chosen against a cyan lead; against
  a blue one it is now literally the second hue the band already wears.

**2. ⚠ LOCKED IS A COLOUR, NOT AN OPACITY — and the road runs in a TROUGH.** This is the whole of
"camouflaged and not readable", and it was two defects that look like one:
- **A faded rung composites its ink into the band.** Locked rungs were `opacity: .74` (`.3` on the
  phone), so plate *and* label mixed with whatever was behind them: a gold rung rendered **khaki**
  over Volt, a Prism rung **sage** over Solar, with ink to match. Every locked rung was a colour
  that appears nowhere in the palette, on a surface no probe could resolve. They are opaque
  `--pm-dim` solids now — the same hue, unlit (**0.10–0.14** luminance against an earned rung's
  **0.28–0.59**) — with white labels, all of it measurable.
- **The current rung was painted the band's own colour, on the band.** "Hue is identity" applies to
  both, so the one plate a student has to find was `Volt on Volt`, `Solar on Solar` — **1.00:1 on
  all five boards**, held together by a white ring and nothing else. The rail under the plates is
  now an opaque **`--mat-ink` trough**: one surface, the same at every division. Not a new material
  — it is the rail that was already there, grown to the plates' height, in the ink the console one
  row below already wears. The head reads **faceplate / track / console**.
- ⚠ **The trough costs the head NO height** (34px against the crest's 48 and the module's 48) —
  measured first, because the pass above lost the eighth visible rank at 1366×768 to a 46px crest.
- `.tb-pips::before` is **deleted**: on an opaque track the translucent unfilled rail is invisible.
  Unlit track ahead, gold behind — one object doing the work of two.
- `.tb-px` inks go `--ink-on-gold` → `--ink` on lit plates. Only one of the five plates is gold;
  `#3A2600` on the Volt plate is 4.54:1 where `#1F1F1F` is 5.14:1, and the tightest pair on the
  road should not be set by the gold exception.
- **The phone road keeps its dots on the band, deliberately.** It carries no labels — the reported
  defect is not there — the current dot already has a 3px white ring, and horizontal space in that
  head is the tightest budget on the page.

**The gate's criterion changed with the design, and that is the point.** *"Locked is ≥0.15 dimmer
by opacity"* was **satisfied by the defect**: 0.74 is a number, and the colour on screen was not
one anybody measured. It now reads painted luminance, forbids a sub-1 opacity on any rung, probes
**all five rung labels on all five divisions** (collected from the DOM, so Ember with no earned
rung and Prism with no locked one both probe five), and adds a 3:1 **object** floor for the current
rung against whatever it stands on.

**Measured after**: `league_assert` **0 failures** · the current rung reads **5.16 / 5.00 / 8.80 /
5.05 / 9.34:1** against the trough, per division · every rung label ≥4.5:1 on its own plate ·
bands still under the 0.86 ceiling (`Volt` 0.409 → **0.294**) · fields still light solids and still
five distinct · ranks visible ≥8 on every viewport · all 22 gated harnesses green · pytest and
typecheck clean.

**Mutation-verified**, all three bounds at once — **16 failures, exit 1**: restoring `opacity: .74`
fires *"3 rung(s) render at opacity <1"* on every plate viewport · lighting one `--pm-dim` fires
the luminance floor at **0.727 against 0.294** *and* is caught a second time by the new label probe
at **1.35:1** · removing the trough fires **`1.00:1` on all five divisions**, which is the defect
itself, quantified.

**Out of scope, deliberately**: everything the lock above pins; the gold multiplier module (it is
the mechanic's colour and it carries its own outline and lip); `.tb-name`/`.tb-league`, which
measure 6.9–8.8:1 on every band and were never the unreadable text; the other four divisions'
hues, which are correctly spaced; the phone road (see above).

#### THE ARC CLOSES 2026-08-06 — no rung may carry a blue hint

My brief: *"i dont want anything with a blue hint for tiers, it makes the leaderboard page looks
ugly."*

One criterion changes, and it is a PALETTE RULE rather than a colour. Everything the two locks
above pin — the console, the trough, the names, the geometry, the ranks budget, the lip ladder,
the eight authoring sites — is untouched and still gated.

**1. ⚠ 150°–300° IS CLOSED TO THIS PALETTE.** Three of the five rungs were blue and only one of
them was obvious: **Volt 215°** blue outright, **Nova 271°** blue-violet, **Prism 175°**
blue-green. I settled the scope before any code moved, because "Volt only" and
"all three" are different jobs on a locked ladder — the answer was all three.

| rung | was | is | hue | band luminance |
|---|---|---|---|---|
| Ember | `#FF6320` vermilion | *unchanged* | 17° | 0.303 |
| Volt | `#4593FF` electric blue | **`#A5F000` acid lime** | 79° | 0.703 |
| Solar | `#FFB800` gold | *unchanged* | 43° | 0.555 |
| Nova | `#B478FA` violet | **`#FF47AE` hot magenta** | 331° | 0.288 |
| Prism | `#2DE1D0` aqua | **`#28E063` emerald** | 139° | 0.547 |

**The cost of closing half a wheel is NAMED, so the next author does not "fix" it:**
- **Two rungs are greens** (Volt 79°, Prism 139°) — unavoidable at five hues on half a wheel.
  They are rungs 2 and 5, never adjacent on the road, and **0.703 against 0.547** of luminance
  holds them apart where 60° of hue alone would be thin.
- **Volt's blue channel is literally 0** (`#A5F000`, HSL S=100%) — the one rung where that was
  reachable. Magenta needs blue to be magenta and emerald needs a little to be a jewel rather
  than grass, so the rule is what the eye reads, not what the byte says.
- ⚠ **PRISM IS THE ONE NAME THIS COSTS SOMETHING.** "Light split into all of it" has no
  blue-free single hue. The summit earns its name from its GRADIENT instead — acid yellow →
  lime → spring → emerald is a spectrum slice, and Prism is the only band whose four stops are
  four hues rather than one hue at four strengths. If that ever reads as a stretch, **rename the
  rung**; do not reach back into the closed arc for it.
- The three **partners** (`--arena-glow`) leave the arc with their leads: Volt's violet → hot
  pink, Nova's pink → gold, Prism's blue → acid lime. A partner chosen against a blue lead is
  the token that quietly re-admits blue one pass later.

**2. THE RULE IS A GATE, NOT A COMMENT.** Volt was repainted THREE times inside two days (cyan →
electric blue → acid lime) and each pass left its palette rule in prose, where the next pass had
to rediscover it. `league_assert` now computes the HUE of all five rungs on the road and of every
division's band, and fails on anything landing in 150°–300°. The 08-05 pass learned that a rule
which only exists in a comment is one refactor from being reopened; this is that lesson applied
to the palette itself.

**Measured after**: `league_assert` **545 assertions, 0 failures** (495 + the 50 arc checks) · five
bands 0.303 / 0.703 / 0.555 / 0.288 / 0.547, every one under the 0.86 ceiling · the current rung
reads **5.18 / 11.06 /
8.89 / 4.97 / 8.76:1** against the trough · every head style ≥4.5:1 on all five divisions · five
distinct light fields (0.941 / 0.982 / 0.965 / 0.929 / 0.968, floor 0.70) · ranks visible ≥8 on
every viewport · all 22 gated harnesses green · pytest **1740 passed** · typecheck clean.

**Mutation-verified** — painting Volt back to `#4593FF` fires the new gate **10 times, exit 1**:
`rung 2 sits at 215°` on all nine viewports, plus `Volt: the band sits at 215°` from the
per-division sweep. Both authoring sites are covered independently, which is the point — this
colour has eight authors and the road and the band are two of them.

**Out of scope, deliberately**: everything the two locks above pin. And ⚠ **the ROLE palette is a
different axis and KEEPS its blue** — `--role-oa #5B3BC4` violet and `--role-ot #0E6C80` teal
paint the 27 gauges, the medallion lips and the discipline labels. They say *which discipline you
are*, never *which division*, and this pass is what stops the two systems colliding: after it,
blue on the board means "not a tier". `--you-blue #1A56C4` (your own row) is the same argument at
one instance. I reviewed both and left them as they are.

#### THE FIELD GOES QUIET 2026-08-06 — and the arc above REOPENS (supersedes it)

My brief: *"color choices of the leaderboard page does not look aesthetically pleasing or beautiful,
too over stimulating. but i dont want it to be quiet or boring either."*

⚠ **THE SECTION ABOVE IS SUPERSEDED BY NAME.** 150°–300° is no longer closed; its palette table,
its "cost of closing half a wheel" list, and its arc gate are all history. Everything the three
locks *before* it pin — the console, the trough, the names, the geometry, the ranks budget, the
lip ladder, the authoring sites — is untouched and still gated.

**THE DIAGNOSIS, because it is the whole pass.** The complaint decodes to **quantity, not
brightness**. One screen carried **seven hue families**: the field alone was four deep (division
wash .42 · partner .34 in both corners · gold footlights .46 · division stripes .10), and the
objects standing on it therefore had nothing to be loud *against*. Saturation had stopped being
an event and become weather, and **ambient saturation IS over-stimulation**. The board never
needed a quieter palette — it needed 90% of its area to stop competing.

**1. THE FIELD CARRIES ONE HUE, QUIETLY.** The partner bloom and the gold footlights are deleted
outright — two hue families off the largest surface in the app in one cut. Wash `.42 → .15`, on
a tighter crown (`104% 46%` → `92% 38%`); stripes `.10 → .045` on a quarter duty cycle
(30/120, from 26/78); bases pulled to near-neutral so the tint reads as **temperature**.
`--arena-deep` moves the *other* way — a stop darker — because with the field this light the
lane's flanks can only earn their keep as a tonal step, not as stacked texture (three stripe
passes + both blooms → one pass over the deeper solid). Gold did not leave the page; it went
back to **meaning** something. A mechanic that also paints the floor is not a mechanic.
- ⚠⚠ **DELETING `--arena-glow` IS NOT A LOCAL EDIT.** The podium **deck** read it for its left
  flank. A `var()` with no fallback and no definition is invalid at computed-value time, which
  does not fade one gradient — it discards the entire `background-image`, so the deck would have
  lost its gold as well as its flank. Both flanks read `--arena-wash` now. Check consumers
  before removing any `--arena-*` token.
- ⚠ Layer count on `.aurora-main` drops **6 → 3**, so `background-repeat` was rewritten to match.
  The existing gate (`repeat` must land on the *index of* the tiling gradient) covered this.

**2. THE LADDER SPREADS BACK OVER THE WHOLE WHEEL.** Only the three rungs the closed arc
distorted move; Ember and Solar were never the problem.

| rung | was | is | hue | band luminance |
|---|---|---|---|---|
| Ember | `#FF6320` vermilion | *unchanged* | 18° | 0.303 |
| Volt | `#A5F000` acid lime | **`#3D9BFF` electric blue** | 211° | 0.317 |
| Solar | `#FFB800` gold | *unchanged* | 43° | 0.555 |
| Nova | `#FF47AE` hot magenta | **`#D06BFF` violet** | 281° | 0.311 |
| Prism | `#28E063` emerald | **`#2BE8CE` aqua** | 172° | 0.627 |

- ⚠ **THE INK FLOOR PICKS THE VALUES, and it is invisible until you look.** `.tb-head` paints
  `--f-lo` and `.tb-name`/`.tb-league` put `--ink` on it, so a rung below **~0.29 luminance
  fails 4.5:1 on its own band**. That is what rules out the deep azure and deep violet these
  three obviously want to be: `#0A84FF` measures 4.23:1, `#C93BF5` worse. **Volt is a *bright*
  electric blue for a contrast reason, not a taste one.** Know this before "correcting" them.
- **Prism gets its name back honestly** — aqua *is* light at its most split, and the summit is
  now also the brightest rung (0.627), which is the right shape for a summit.

**3. `--f-flash` IS A LIGHT TINT OF THE RUNG'S OWN HUE — a REVERSAL.** It used to be a deliberate
SECOND hue (hot pink rimming acid lime, gold rimming hot magenta, acid yellow rimming emerald),
sold as "two-tone enamel instead of one tint". On a page already four hue families deep those
rims were the harshest pairs on the board, and they sat **inside single objects** where the eye
cannot look away. A highlight is a highlight. Solar's cream flash always worked this way.

**4. `--you-blue` → `--you-ink #2A1F3D`. "YOU" IS NO LONGER A HUE.** Forced by §2, not optional
beside it: Volt now sits 47° from the old `--you-blue` and 20° from `--role-ot` teal, so a Volt
board would have read the band, your row and every OT gauge as blue — and the wheel is full.
⚠ **It was never one token.** "You" was a whole **Gemini family**: the row's blue-into-violet
tint, the animated 4px `var(--gemini)` rail, the XP bar's two-stop fill, the podium face ring
and the blue lip under both YOU pills. All ink now. Your row is the one **dark** object in a
light ladder — reads on all five boards, reuses a material already on the page, and takes a
sixth colour system off a board whose complaint was having too many. The rail keeps its
breathing animation, which is what actually made it findable. White on it is ~13:1.
⚠ The pill keeps its `--mat-ink` border though the fill now matches: an outline defines an
object against a **light** page, and a dark object on a white row is already defined.

**5. THE GATE CHANGES SHAPE RATHER THAN DISAPPEARING.** Deleting a palette rule and replacing it
with nothing is how the next pass drifts straight back. The ban is replaced by the two claims it
was a crude proxy for, both in `league_assert`:
> **SPREAD** — the five rungs occupy **≥210°** of the wheel (360 minus the largest adjacent gap,
> the only definition that survives the wrap at 0°). **SEPARATION** — no two rungs sit within
> **60°** of hue *unless* they are **≥0.15** apart in relative luminance.

Plus a **quiet-field** pin, swept on all five divisions: `--arena-wash` ≤ .18 · `--arena-stripe`
≤ .06 · `--arena-glow` **unset** (deleted, not faded — a partner at .05 is a smudge). And the
band's arc check became something better rather than being dropped: spread cannot be read
per-division, so `:1675` now pins that the band (`--f-lo`) and its own rung on the road (`--pm`)
**agree within 12°** — two authoring sites for one colour, the documented failure mode here, and
previously untested.
- ⚠ **THE `OR` IS LOAD-BEARING.** Ember and Solar are 25° apart and always have been; they read
  as vermilion and gold on 0.25 of luminance. A hue-only rule bans the one pair nobody confuses.
- ⚠⚠ **A CUSTOM PROPERTY COMPUTES TO ITS TOKEN TEXT, AND THE BUILD REWRITES IT.** The first
  quiet-field probe parsed only `rgba(…)` and the minifier ships `rgba(255,99,32,.15)` as
  **`#ff632026`** — one number in the string, so it fell back to opaque and fired on all five
  divisions. It failed *loudly* only because the fallback breached a **ceiling**; against a
  FLOOR it would have passed vacuously everywhere. Parse the authored form and the shipped form.

**Measured after**: `league_assert` **523 assertions, 0 failures** (545 − the 50 arc checks + 28
new) · spread **233°** on all nine viewports · five bands 0.303 / 0.317 / 0.555 / 0.311 / 0.627,
all under the 0.86 ceiling · band and rung agree exactly on every division (18/18 · 211/211 ·
43/43 · 281/281 · 172/172) · the current rung reads **5.18 / 5.38 / 8.89 / 5.31 / 9.94:1**
against the trough · all 8 head styles ≥4.5:1 on all five · five distinct light fields
(0.970 / 0.960 / 0.974 / 0.965 / 0.967, floor 0.70 — up from 0.929-0.982) · `aurora_assert` and
`console_assert` green · typecheck clean.

**Mutation-verified** against both palettes, arithmetically: the rejected set scores **173°**
(fails the 210° floor) **and collapses twice** — ⚠ **Ember–Nova at 52° with 0.015 of luminance**
(vermilion `#FF6320` 0.303 against hot magenta `#FF47AE` 0.288: two hot colours of the same
weight and nearly the same value, neither able to sit behind the other — *that pair is most of
what "fairground" was*) and Volt–Solar at 35° with 0.148, missing the floor by 0.002. **Neither
was visible to the closed-arc rule, because both pairs lie outside 150°–300°. The ban was
policing the wrong property.** The shipped set: 233°, no collapses.

**Out of scope, deliberately**: the ladder's 27 role-tinted gauges — they are the loud objects
the direction keeps, and `league_assert:1265` actively *forbids* flattening them ("the ladder is
the flattest thing on a page that is meant to be loud"). The lane's existence and geometry (only
its paint changed). No payload or backend change, so **`PERSIST_SCHEMA_VERSION` does not bump**.
⚠ The ROLE palette still keeps its blue, but the argument changed: the two axes are no longer
held apart by hue (Volt sits 20° from `--role-ot`) but by **scale and value** — a tier is a
large, bright, saturated surface (lum 0.30-0.63), a role is a small, dark, muted gauge
(lum 0.09-0.15). That is exactly why `--you-blue` could not survive: it was the one object that
was blue, large *and* bright.
> Historical. Its "out of scope: promotion/relegation leagues … rank-movement arrows" is
> exactly what The League ships; `.lb-sub`, `.lb-ped`, `.lb-row` and `tiers.ts` no longer exist.
User de-cluttered "The Climb": the old board stacked **five** individually-styled floating
panels (header card · podium · rivalry-spotlight card · tier-band headers · rows · settings
card) and read "messy". Rebuilt as **one continuous board** on a richer warm candy canvas,
scoped under `.lb-climb` (home palette + Bricolage), all derived client-side from the
existing `/api/leaderboard` payload (**zero backend/DB change**). Direction approved via
mockup; brief: *vibrant, seamless, gamified, addicting — "don't hold back"*.
Top→bottom: **header** (one gradient-text `Leaderboard` h1 + trophy glyph, `Season 1`
eyebrow, a short personal **chase hook** in `.lb-sub` computed from `computeRivals`
(rank + Lumens to podium/next), role-filter chips) · **podium** (top 3, glossy
gold/silver/bronze, crown + champion glow/float on #1, tier-ringed `<Selena>`, Lumens with
the `<Lumen>` coin, tier crest **+ streak flame**) · **one color-graded ranked list** (rank
4+: chunky glossy pill rows, tinted + left-accented + avatar-ringed by XP **tier** via inline
`--rc`/`--rc1` — tiers survive as a per-row accent, NOT separate band headers; each row
carries a `data-you` violet-glow state and a right cluster with **BOTH** a gold Lumens badge
(count-up) **and** a 🔥 streak badge, stacked so they always fit at 390px; `Lv` chip hides
≤420px) · **demoted settings** strip (hide toggle, display name, Edit Selena). Tier crests +
champion crown are generated webp with committed SVG fallbacks (`crests.tsx`). CSS-only motion
(header/podium shine, podium float, row entrance stagger, count-up, pulsing you-row),
**fully frozen under reduced motion**; 390px-safe; one-time podium confetti (session +
reduced-motion gated, via `@/fx/confetti`).
- **Preserved behavior**: everyone-by-default, Lumens-only rank, opt-out hide, optional
  display name, role filter, real `<Selena>` headshots (default-mascot fallback), the
  "Edit Selena" entry, `tiers.ts` math (`tierForXp`/`splitPodium`/`computeRivals`; `bandRows`
  now test-only). **Deleted**: `RivalrySpotlight.tsx`, `TierBand.tsx`.
- **Acceptance criteria when refining** (name the criterion you're changing): one seamless
  board (header → podium → single list → settings), NOT a multi-panel stack; unmistakably
  more vibrant/gamified than "The Climb" yet still the warm Aurora family; every ranked row
  shows BOTH a Lumens and a streak badge, fitting at 390px; podium (3 slots) + glowing you-row
  + real Selena portrait + role filter + hide toggle + Edit Selena all present; zero
  backend/DB change; motion fully frozen under reduced motion; WCAG-legible; crests degrade to
  committed SVG. Spec: docs/superpowers/specs/2026-07-13-leaderboard-redesign-design.md.
- **Weekly reset (refine 2026-07-15, my brief: "make the leaderboard refresh weekly")**:
  the criterion changed is **"Lumens-only rank"** — it was *lifetime* Lumens, now it's **Lumens
  earned in the current week**; the board refreshes every Monday (SGT). Backend: new `xp_week` /
  `xp_week_start` columns (migration 012), the lazy-reset twin of `xp_today` — a stale/absent
  stamp reads as 0, so the reset needs no cron. `rank_entries(week_start=…)` ranks by weekly XP;
  each entry's `xp` is now the *weekly* score while `xp_total` (lifetime) still drives the **tier
  ring** and `level` (so the per-row tier accents and prestige are unchanged). Header gains a quiet
  `.lb-reset` "Resets Monday · N days left" pill under the hook; chase copy reframed to "this week".
  Everything else in this lock is preserved (one seamless board, podium, both badges, you-row,
  role filter, hide). Pre-migration the board falls back to lifetime ranking (graceful).
- **Background canvas (refine 2026-07-18, my brief: "the current background looks tacky …
  nano-generated but not tacky and matches all app components")**: the criterion changed is the
  **full-bleed arena raster**. The literal gold "hall of champions" scene (regenerated 3×, still
  tacky — it was brighter/busier than the flat board on top of it) is retired for a Nano-Banana
  **abstract** canvas: a tone-on-tone antique-gold/espresso surface with a very subtle *debossed
  laurel-wreath + sunburst* motif (echoes the podium frames + hero trophy) and a soft champagne
  glow, in the exact component palette (--gold `#F59E0B`, hero `#33210f`, floor `#ECD9BC`).
  Centred (`50% 50%`) so the symmetric motif reads in the desktop side-gutters (the only place the
  canvas shows past the board); a faint warm wash + espresso floor-tint seat the ivory rows; the
  warm-sand solid backs it while it loads. Rule for the next refine: the canvas is **abstract,
  back-sitting and in-palette — never a literal scene** (that is what read tacky). Reproduced by
  `tools/leaderboard/generate_board_art.py --only bg`. Everything else in this lock is preserved.
- **Criterion changed (2026-08-08) — "the board is your division" → "the board is the COHORT;
  the RACE is your division".** Reported as new students missing from the leaderboard: a batch
  onboarded on 2026-08-07 landed in Ember (migration 016's `DEFAULT 1`) while everyone else had
  been promoted to Volt, and `rank_entries` was scoped to the viewer's own division — so the two
  groups sat on boards neither could see. Verified read-only against production: nothing was
  broken. All seven were approved, consented, un-hidden and correctly ranked; they were simply
  ranked somewhere nobody else was looking. "The cohort is invisible to itself" is not a board.
  The list ranks everyone together and **every row carries a league chip** in its own rung hue
  (`.lg-league[data-tier]`, sharing `.tb-pip`'s five declarations — ink is `--pm-dim`, because
  Prism and Volt fail as text on the light board). Three lock statements follow from the change:
  - **the podium was the promotion set → it is the COHORT's top three.** The 2026-08-04 fusion
    ("the ceremony and the mechanic are one object") is explicitly undone: these three come from
    different leagues and generally do not all advance. Its banner states what the stage IS —
    "Top 3 · this week · Every league" — and is gated *not* to claim a promotion. The summit
    branch went with it; it was a special case of a promotion claim. Copy stays inside the same
    360px caption budget the 08-04 and 08-06 passes measured.
  - **the promotion zone was a filled contiguous region ended by a struck cut → a PER-ROW gold
    state.** Your division's promoting members are scattered through four other divisions' rows,
    so there is no band to paint and no single row to cut after; `promotionLineIndex`,
    `PromotionZone`, `PromotionLine`, `.lg-zone` and `.lg-cut` are deleted, each with a tombstone
    saying a contiguous promoted set would have to come back first.
  - **the lens strip's "N in your division" → "N in the cohort"**, and the All chip counts the
    cohort rather than `pool_size`.
  The RACE is untouched: `close_week`, `run_rollover`, the multipliers, `pool_size`/`promote_count`
  and the Monday ceremony all still describe one division. It is stated in the head instead, as
  the chase line's eyebrow — "#2 of 6 in Volt". A student therefore sees two ranks, deliberately:
  an overall position and a class position, each labelled with what it measures.
  Unchanged: the STRUCK arcade material, the lip ladder, hue-is-identity (the canvas is still
  tinted the VIEWER's own division), the >0.7 light-stage doctrine, and the ranks-visible budget.
  Spec: `docs/superpowers/specs/2026-08-08-cohort-wide-league-board-design.md`.
- **Out of scope (still)**: weekly *history*/standings archive. (Promotion leagues and
  rank-movement arrows shipped — migration 016 and the daily `rank_prev` snapshot.)

## Staff console (`/admin`), "The staff room" Phase 8 — LOCKED 2026-12-16
Replaces the 2026-08-03 Staff Console lock below on `competition` (`main` keeps it). Approved
2026-12-16 as drawn in revision 2, with the one `admin_promote` guard and no extras (idle sign-out,
a "spoke to them" mark and removing staff access stay out; the follow-ups that came
after are marked as refinements below).
Brief: five question rounds, every answer my call (2026-12-16): the console is for **trainers,
daily**; it serves four jobs (spot who needs help, see the cohort's weak topics, prepare for one
student, manage accounts); the old one fails on all four counts I picked (generic SaaS look, too
much text, hard to act on, the cramped student modal); **laptop first, phone works**. Revision 2
answers a hostile review of the first mock (`.tmp/staff-console/critique.md`).

**Job.** Answer "who needs me" in two minutes, and give the weekly 1:1 a proper page per
student. Everything the console does today keeps working, and nothing it can't do today is
added. The backend is unchanged except for the staff-access guards, one read-only flag, the
roster's two figures and the import's audit event (see Students, Accounts and Provisioning).

**Place.** The trainers' own room behind Iris's clinic, seen face-on: a cork board, a
whiteboard, a printout taped to the wall, a steel filing cabinet, a register book, a logbook,
and one manila folder per student. Calm: the room is drawn around the edges and **every word
sits on paper or a plate, never on cork, wood or steel**. No game shell, HUD, rail, toy keys,
sound or loops. Iris's iris-ring logo heads the printout; Iris herself (`iris.png`, untouched)
appears only on the empty board.

**Navigation.** One white top bar: a graphite "Staff room" plate, then the parts as folder tabs
(the active tab is manila and joins the page): **Today · Students · Topics**, and for
`role === "admin"` only **Accounts · Audit**. Today's tab carries the Priority count in ink.
On the right: the discipline switch (All · OA & PSA · OT) **on Today, Students and Topics
only**, "Student app" (always labelled) and the console's own Sign out. No side nav.

**The parts.**
- **Today** (`/admin`): the date, the cohort size, "updated hh:mm". Then:
  - **The cork board** (left, dominant): "Who needs you · N · K priority". One white card per
    flagged student (the endpoint returns only `high` and `medium`), at most **eight**, two
    across, **numbered** in the risk model's order. A card is taped on, with its band as the
    left edge: red **Priority** (`high`) or amber **Watch** (`medium`), word and colour, never
    a deadline. It holds the name, discipline and band word; `reasons[0].detail` **word for
    word** as the evidence; the other reasons' details after "Also:"; and "Next", a step from a
    **fixed map of `reasons[0].factor`**, in ink. No 0–100 score. The whole card is the link to
    the folder. Then "N more to watch · K priority", which opens Students with "Only who needs
    you" on. On a phone the board shows the first four, and the rest go into that line.
  - **The whiteboard** (right): "Teach next", the three weakest **confident** topic groups from
    `rankTopics`, each with its most-missed step quoted, how many students missed it, and the
    counts behind the rates. Low-confidence groups are listed, unranked, under "Not enough data
    yet". "All topics, last 30 days" opens Topics.
  - **The printout** (under the whiteboard): three figures, each with its count and window
    (active this week, of N, 7 days; station pass rate, 38 of 61, 30 days; safety fails, 30
    days), then one 30-day trend, one series at a time (average · pass rate), on a fitted
    axis, with the end value labelled and the `window.trajectory` sentence under it.
- **Students** (`/admin/students`): the filing cabinet, one steel drawer per discipline (OA, PSA,
  OT; the drawers follow the switch) and a Staff drawer, never counted in the cohort. A drawer
  front shows its label, count and "N need you", and opens or closes. Inside, one manila folder
  per student, the name on the folder: band, last active, sessions, weak topics ("3 weak
  topics") and streak. *Refined 2026-12-16 (criterion: the row's figures), my call:* as the
  mock drew it, each row also shows the station score and recall over their counts ("78 over 2
  stations", "no answers yet"), the same two figures as the folder's "Their level", which
  `/api/admin/students` now carries (staff-only, from the shared cohort read; a figure that
  can't be read is a dash and the page says so once). Eight columns need a laptop's width, so
  below 1240 px each folder wraps its figures under the name. Sorting by column header only (`aria-sort`); a phone gets one sort
  select instead, and every figure carries its label inline ("Stations 54 · 4 stations").
  Search and "Only who needs you". An account not signed in yet sits in its drawer as "Not
  signed in", with the date it was added, and counts in no figure, the drawer's count included.
- **A student's folder** (`/admin/students/[id]`, its own page): a manila folder open on an ash
  desk, tabs on its edge: **Summary · Stations · Topics · Sessions · Notes** (they wrap on a
  phone, never clip). Summary, left page: name, band, discipline, four facts, the staff note
  with Edit, then "What to do": **every** `rankFindings` finding as claim, evidence and "Next",
  most important first, a safety-critical claim marked SAFETY. Right page: "Their level", three
  0–100 scales (stations, recall, retention), each the student's number and dot with the
  cohort tick and a sentence ("7 below the cohort (61, from 22 peers)"); a scale with no cohort
  says so. Station scores per attempt (filled = passed, hollow = not) against a **labelled pass
  line at 60** (`OSCE_PASS_MARK`), each dot with its value, and the trajectory. Days active each
  week for five weeks, the current week "so far". The student report, the OSCE dossier and the
  on-demand AI summary, with one line: reports hold student data (delete them after printing on
  a shared computer) and the summary is AI-written (check it before sharing).
- **Topics** (`/admin/topics`): the whiteboard at full size, 30 or 90 days: every confident group
  ranked with stations passed (count and a thin bar), safety fails and recall with counts, and
  its most-missed step; thin groups unranked beneath. On a phone each figure carries its label
  inline. The groups' counts add up to the Today printout's. Beside it, the AI cohort summary exactly
  as it loads today (hidden when empty, labelled as AI-written) and the most-missed steps.
- **Accounts** (admin): the register book (students and staff together: name, email, role,
  status; filters All · Students · Staff · Not signed in; search; pages) and an "Add people"
  card. The moves are exactly today's, moved onto each row's ⋯ menu, which names the current
  role: on a student, make trainer, make admin (confirmed) and **Remove account…**, which
  confirms with the person's name and what follows (no sign-in, gone from the lists, records
  kept, re-adding restores access); on a trainer, make admin (confirmed); on an admin, make
  trainer. Staff access is never removed here (today's console can't either). Your own row
  and the built-in admin (`SUPER_ADMIN_EMAIL`, which has no staff record) have no moves. The
  one backend change: `admin_promote` refuses to change your own role or to make the last
  admin a trainer (409), with a pytest for each, so a second tab can't get past the page's
  guard. *Refined 2026-12-16 (criterion: the built-in admin has no moves), my call:* the page
  can only honour that if it can tell which row it is, so `/api/admin/staff` marks that row
  `builtin: true` for admins only (read-only, tested both ways; nothing grants on it, and a
  trainer's rows don't carry it). *Refined 2026-12-16 (criterion:
  the server's guards), my call:* removing staff access (`DELETE /api/admin/promote/{email}`),
  which no page sends, refuses your own access and the last admin's the same way (409, tested),
  so a hand-made request can't strand the console without an admin. One person needs a role picked from OA, OT, PSA, Trainer and Admin; nothing is
  preselected, and Admin asks you to confirm. A class CSV shows a preview
  before anything is written: the first five parsed rows and the rest as a count; existing
  accounts in full, with a role that differs from the file named; addresses repeated in the
  file; unreadable rows by number. When a one-person email fails, the temp password shows
  **once**, masked, with Show, Copy and Done, on a key tag. After an import, every new
  account's temp password shows once, as today, in one masked list that says whether each
  email went, with Copy per row and one Done. *Refined 2026-12-16 (criterion: what an import
  leaves behind), my call:* each import writes one audit event, the admin and the counts
  (added, skipped, emails that failed), never a password or a row, and the Audit page reads it
  under Roles ("imported a class list: 12 accounts added, 1 row skipped"). *Refined 2026-12-17
  (criterion: which passwords an import shows), my call:* the reply carries a temp password only
  for a row whose email failed, since for that student the list is how they get one; a row whose
  email went says so and has no password field. Show and Copy appear only on the failed rows,
  and an import where every email went has nothing to show. *Refined 2026-12-21 (criterion: what
  an import leaves behind), my call:* the live app now audits its own class imports as
  `import_students` in the same table (its target lists the new addresses, its detail has no
  failed-email count). The Audit page reads those as the same Roles sentence; this app's own
  event stays `import_csv`, counts only. *Refined 2026-12-21 (criterion: which passwords an
  add shows), my call:* a one-person add follows the import's contract: its reply carries the
  temp password only when the email failed, so the key tag is the only place it can appear.
- **Audit** (admin): the logbook. One plain sentence per event, grouped by day (weekday, date,
  count), Singapore time; failures in red with an icon and the words. Filters are index tabs on
  the page's top edge (Everything · Sign-ins · Security · Roles; the chosen one joins the page),
  search in the book's header; a line opens its raw record in place. Beside it the tally, scoped honestly: "In these 200
  events, from 2 to 16 December".

**Materials and colour** (every value a `color-mix()` of the token families, no raw hex): greige
wall (paper-line with ink), cork (warning-700 into paper), masking tape (lumen-100, translucent),
manila (lumen-100 into paper-sunk), ash desk, steel (ink-100/200/400), aluminium (ink-300/500),
graphite (ink-900) plate and logbook, a brand-900 register cover. Paper cards with a solid tinted
bottom edge; no blur shadows. *Refined 2026-12-16 (criterion: how an edge is drawn), my call:* a
material that sits on another material draws its edge as a thin border, or as a zero-blur
drop-shadow where a thick or tinted bottom edge meets a radius, never as a box-shadow, so the
craft gate's Impeccable pass reads no card in a card (patients.css does the same). No one-sided
accent rule: the staff note is a sunk box, not a stripe. Red only for Priority, failures and a destructive confirm button
(never a menu item or a row); amber only for Watch; green only for "will be added"; brand blue
for links and the one primary action per view; **no gold**
(gold means Lumens). Focus: a 2 px ink ring outside a 2 px white gap, so it shows on cork,
graphite and navy alike. Text meets AA on the material it sits on: paper, manila and the
white plates carry ink-700 or darker; cork, wood, steel and graphite carry no running text.

**Type.** Atkinson Hyperlegible Next for every title, line and figure (proportional at display
sizes, tabular in columns); Fredoka only on the "Staff room" plate, so the room never speaks in
the students' game voice. Atkinson Mono only for audit times, the raw audit record, IPs and the
temp password. **No text under 12 px anywhere, charts included**: a chart is drawn at its
rendered width, never scaled by a viewBox.

**Words.** A colleague's note: short, direct, every rate with its count ("3 of 4") and every
figure with its window, no jargon ("weakness index" and "risk score" leave the screen).
Clinical step names quoted exactly. No helper captions where a label will do.

**Motion.** Only when something opens: the cards settle onto the board once per route mount (not
on the 30 s refetch), the folder opens, a drawer slides. Reduced motion: none of it. No sound.

**States, true to the room.** Loading: blank cards and folders in place. A failed first read:
that object says it couldn't load, with Retry, never a 0 and never "Nobody needs you". A failed
refresh after a good read keeps the data and says "Couldn't refresh since 09:41 · Retry" in the
header. The empty board (Iris and "Nobody needs you right now") only on a successful read with
zero rows.

**Acceptance criteria (refine by naming the one you change).**
- `/admin/*` renders exactly one `<main>`, one `<h1>`, one top-bar `<nav>`, and **zero** game
  shell, HUD or rail nodes; the console's own Sign out works.
- Role gates in pairs: a trainer sees no Accounts/Audit tab **and** a typed `/admin/accounts` or
  `/admin/audit` URL re-guards; a student is bounced from every `/admin` route;
  `require_staff` / `require_admin` unchanged on the server.
- The board's N equals the at-risk list's length and K its `high` count; cards ≤ 8, in the
  list's order, numbered; the remainder is "N more · K priority"; each card's evidence equals
  `reasons[0].detail` and its "Also" the rest; the factor map is total over the risk model's
  factor names (a test enumerates them) and an unknown factor falls back to a neutral step,
  never a blank.
- A failed read is a failure and a null is a gap: gate content on `isSuccess`; a null trend
  bucket draws no point and breaks the line; an isolated point still gets a dot; the window's
  figures come from `window`, never `points[last]`; every chart has a hover/focus readout and a
  table view.
- Thin data is never ranked: low-confidence topic groups and too-few-attempt scores are shown,
  marked and sorted last.
- Discipline: cohort analytics and the trend follow the switch; the board follows it by matching
  each flagged student's role on the roster (if the roster read fails, the board shows everyone
  and wears "All disciplines"); every other figure that can't follow wears "All disciplines"
  when a discipline is chosen. Mark, never hide.
- Scales stay as the endpoints send them: trend rates 0–100, topic-group rates 0–1. Accounts not
  signed in yet count in no denominator.
- The folder reads `build_student_insight()` through `/detail`; `rankFindings` decides the
  findings, all shown; peers are counted by `peers_n`; the attempts ledger loads only on a
  download click; the Notes draft survives the 30 s poll (seeded once per student).
- Provisioning: an address that already has an account (student or staff) is never reset; the
  CSV preview is advice, the server's dedupe is the rule; a role must be picked; the temp
  password lives in component state only (never in the persisted query cache), an import returns
  one only where the email failed (tested), and it clears on
  Done, on leaving the page and after 5 minutes; granting admin needs a confirm; your own row
  and the built-in admin offer no moves; the server refuses changing your own role or making
  the last admin a trainer, and removing your own access or the last admin's (409, tested); no
  move removes staff access.
- Names through `displayName()`; staff never inflate cohort figures; removed students vanish
  from every list.
- The craft gate on every `/admin` route at all four viewports; control labels never wrap
  (data text may, `data-ct-answer`); the layout reflows **by width** down to 320 px (WCAG
  1.4.10), and `(pointer: coarse)` decides only target size (44 px) and hover; no clipped tab
  at any width; at 390 px every figure shows its label and every bar fill has width; charts
  stay dependency-free SVG; AA contrast on every badge and stamp.

**Unlike everything else.** The old console: gradient hero, coloured stat cards, side nav,
modal → people first, a top bar, a page per student. The student screens are game places
(Home's lobby, the Tutor's dark chalkboard with its pinned cards and chalk tray, the dark crimson
stage, the outdoor MRT gate, the seafoam waiting room with its band-topped patient cards, the
dark consult room, the sports track, the night door, the lilac wardrobe); the staff room is the
only still, light, indoor office, in cork, manila, steel and graphite, its cards taped at one
corner (never pinned at the top centre), banded on the side (never the top), with no tray or
chalk.

**Mock and research.** Static mock, MOCK data only: `.tmp/staff-console/` in the worktree
(`compare.html` sets old beside new). Prior art: teacher dashboards that give one next action
per flagged student and counts beside rates were the ones teachers acted on.

## Staff Console (`/admin`) — LOCKED 2026-08-03 (supersedes the dark Analytics surface below) · SUPERSEDED on `competition` 2026-12-16 by "The staff room" above; `main` keeps it
**Direction** (set 2026-08-02): `/admin` is a **full-bleed light
staff console** — "Aurora Command, light" — that **leaves the student shell entirely**.
It is the surface SNEC leadership is shown, so it optimises for demo impact first and
daily trainer use a very close second. My governing constraint: *"I don't want
the admin feature to have too many things and confusing, only what the trainer and admin
truly needs."* The backend is unchanged; this is a recomposition of the same endpoints.

- **Shell** (`aurora/console/ConsoleShell.tsx`, route group `src/app/(console)/`): its
  own `<main id="main">`, **no Atlas Rail**. Top bar = the single `<h1>` ("EyeBot
  Console · <section>"), the discipline segment, a live pill, "← Student app", and its
  **own sign-out** — the rail carried the only one in the app, and a trainer on a shared
  clinic terminal must be able to end a session that shows the whole cohort.
- **Theme**: a scoped **`.cs`** light re-theme (`aurora/console/console.css`), the
  `.aurora-chat` pattern inverted. **Hue encodes DOMAIN, never decoration**:
  blue = population · coral = risk · teal = pass/safe · purple = topics · amber = warning.
  A hue is never chosen for variety; two panels measuring the same kind of thing take the
  same colour. Exactly **one** full-gradient fill per screen (the hero); panels and stat
  cards carry a filled header band over a white body.
- **IA**: Teaching (Overview · Students) / Governance (Accounts · Audit, `role === "admin"`
  only — presentation, with `require_admin` re-enforced server-side).
- **Overview** = one hero + up to five stat cards + **two** panels. It replaced ten
  equal-weight panels, three of which rendered the same topic-mastery fact three ways.
  Cut deliberately: the activity-trend chart, the mastery heatmap, the duplicate
  topic-benchmarks panel, the safety donut, and the standalone most-missed panel (now a
  drill-down that costs **no extra request**).
- **Charts stay hand-written dependency-free SVG.** No chart library, ever.
- **Phone**: gated on `(pointer: coarse)`, **never width** — a 15 Pro Max is 932px in
  landscape. Bottom tab bar; tables re-lay-out as **stacked cards**, each cell printing
  its own label, rather than scrolling six slivers sideways.
- **Acceptance criteria when refining** (name the criterion you change): `/admin` renders
  **exactly one** `<main>`, one `<h1>`, ≥1 `<nav>` and **zero** Atlas Rail nodes; every
  figure either follows the discipline segment or wears the `All disciplines` marker
  (only `useCohortAnalytics` and `usePerformanceTrend` accept the parameter — mark, never
  hide); a **failed read renders as a failure**, never as `0`; a null bucket is a **gap**,
  never a floor point; white-on-hero ≥4.5:1 and every `.cs-badge` ≥4.5:1; no horizontal
  overflow and every tap target ≥44px at 390px coarse; the four pure view-models
  (`cohortAnalyticsView` · `riskRowView` · `masteryView` · `performanceTrendView`) stay
  **byte-identical**; adding a panel to Overview requires naming the decision it changes.
- **Scale conventions differ by endpoint and must not be "tidied" into one**:
  `TrendPoint.avg_score`/`pass_rate`/`safety_fail_rate` are **0–100**;
  `TopicGroupRow.osce.pass_rate`/`safety_fail_rate`/`weakness_score` are **0–1**.
- Harness: `frontend/tests/console_assert.mjs` (owns /admin — role guards, landmarks,
  at-risk agreement, the D13 gap, failed-read behaviour, the note-draft poll regression,
  mastery scales, badge contrast, modal-squash geometry). `aurora_assert.mjs` drives the
  **student** app only; do not re-add /admin coverage there.
- Spec: `docs/superpowers/specs/2026-08-02-admin-console-redesign-design.md`.
  Plan: `docs/superpowers/plans/2026-08-02-admin-console-rebuild.md`.

## Trainer/Admin Analytics + homepage pool toggle — LOCKED 2026-07-13 · the `/analytics` DARK SURFACE is SUPERSEDED 2026-08-03 by the Staff Console above
> Still current: the **homepage pool toggle** and the **admin-only provisioning** rules.
> Superseded: everything describing `/analytics`, the `.aurora-analytics` / `.aurora-admin`
> dark scope, and the PowerBI panel inventory. `/analytics` → `/admin` (redirect kept).

**Direction** (approved via the trainer-role spec): trainers and admins run the
**exact light student app** (daily check-in + mandatory first-login Eyecon gate
included) plus **two** additions — a homepage content-pool toggle and a dedicated
dark Analytics page. The `supervisor` role and the old dark admin/supervisor
console (Overview/Students/Accounts/Activity) are **retired**, their reusable
pieces repurposed inside Analytics.
- **Pool toggle** (`PoolToggleSwitch.tsx`, exports `<PoolToggle>`, rendered in
  `Dashboard.tsx` `.hm-topr` beside the Level chip, only for `role ∈ {trainer, admin}`):
  a **loud segmented switch `OA · PSA | OT`** with in-UI helper text (explains it flips
  which discipline's content they see, per the standing "explain to users" rule). A flip
  optimistically calls `setStudentRole` + `PATCH /api/profile/role` and invalidates
  the progress / flashcard / cases / leaderboard queries; the whole pool (flashcards,
  OSCE, check-in question, greeting track, leaderboard membership) follows. Students
  **never** see it; their pool stays fixed.
- **Analytics page** (`/analytics`, `AnalyticsGuard` → `role ∈ {admin, trainer}`
  else `Navigate('/')`; screen `aurora/screens/Analytics.tsx`): keeps the light rail
  but **self-themes dark** via a scoped **`.aurora-analytics`** wrapper (the
  `.aurora-chat` pattern — a coherent dark surface inside the light shell, palette
  mirroring the retired `.console-dark` tokens); it is **not** added to the immersive
  list and **not** wrapped in `CheckInGuard`. PowerBI-style: cohort KPI band, AI
  insight banner, engagement trend, weak-topic/benchmark bars, mastery heatmap, OSCE
  safety/most-missed; searchable roster → per-student drill-down with a one-click
  **downloadable self-contained HTML report** (`studentReportExport.ts`, cloning
  `sessionExport.ts`). Charts are **bespoke dependency-free dark SVG** primitives
  (`TrendChart` / `DonutGauge` / `BarSeries` + reused `Heatmap`/`EngagementBlock`) —
  **no new npm dependency** (keeps the supply-chain audit + bundle clean).
- **Admin-only provisioning block**: rendered only when `role === 'admin'` **and**
  backend-enforced (`require_admin`) — add account (role dropdown OA/OT/PSA/Trainer/
  Admin), CSV import, remove, promote existing email. Trainers never see it.
- **Acceptance criteria when refining** (name the criterion you change): trainer/admin
  get the light student shell + the toggle + the Analytics link and **nothing else
  role-conditional**; the toggle is a loud `OA · PSA | OT` segment beside the Level
  chip with helper text and persists the flipped pool across reload; `/analytics`
  renders **dark** via `.aurora-analytics` (not immersive), guarded to `{admin,
  trainer}`; charts stay dependency-free SVG (no chart-library import); the report is
  fully self-contained (starts `<!doctype html>`, no external `src/href/link`, every
  value HTML-escaped, `@media print`); provisioning UI is admin-only and
  backend-enforced; students see zero change; WCAG-legible, 390px-safe, motion frozen
  under `prefers-reduced-motion` / `data-motion=reduce`.
- Spec: `docs/superpowers/specs/2026-07-13-trainer-role-analytics-design.md`.
