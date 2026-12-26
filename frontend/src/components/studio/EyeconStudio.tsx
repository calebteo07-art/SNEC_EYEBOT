"use client";
/* Eyecon Studio, "Player Select" (docs/design-locks.md): pick one of the 83 preset looks on an
   arcade character-select screen in a toy spaceship's fitting bay. studioModel.ts decides every
   state; this file wires it to the avatar API, the timers, the keyboard and the few measurements
   the layout needs. First login (?welcome=1) saves on to /checkin, editing back to /homepage. */
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore,
  type KeyboardEvent, type MouseEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ApiErrorNotice } from "@/aurora/components/ApiErrorNotice";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/aurora/avatar/axes.generated";
import { cx } from "@/components/craft/cx.ts";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { commitAvatar, useAvatar, useSaveAvatar, type AvatarResponse } from "@/hooks/useAvatar";
import { cue } from "@/lib/feedback.ts";
import { isSoundOn, setSoundOn, subscribeSound } from "@/lib/sound.ts";
import { BURST, BURST_EDGE, CHEER_IMG, DOTS, IRIS_IMG, PAPER, SPLIT } from "./art.tsx";
import { Roster, type LoadMode } from "./Roster.tsx";
import { Stage } from "./Stage.tsx";
import { StudioBar } from "./StudioBar.tsx";
import { StudioTop } from "./StudioTop.tsx";
import { SAY } from "./studioLines.ts";
import {
  ALL_LOOKS, GROUPS, ROLL_HOPS, bannerName, canSave, hopAt, hopDelay, initStudio, pickRoll, rollAnnouncement,
  shownRef, stageState, studioReducer, type GroupKey, type StudioAction, type StudioState,
} from "./studioModel.ts";

const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
const on = (b: boolean) => (b ? "" : undefined);
/** Restart a one-shot CSS animation keyed on a class. */
function restart(el: Element | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}

/* The model plus one action of the screen's own: the saved look arrives after the first render. */
type Act = StudioAction | { type: "seed"; state: StudioState };
const reduce = (s: StudioState, a: Act): StudioState => (a.type === "seed" ? a.state : studioReducer(s, a));

export function EyeconStudio() {
  const welcome = useSearchParams().get("welcome") === "1";
  const { data, isError } = useAvatar();
  if (isError && !data) {
    return (
      <main className="ps gm-layer">
        <ApiErrorNotice cause="Couldn’t load your Eyecon" className="aurora-api-error--page" />
      </main>
    );
  }
  return <Studio data={data} welcome={welcome} />;
}

function Studio({ data, welcome }: { data: AvatarResponse | undefined; welcome: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const saveMut = useSaveAvatar({ holdGate: true });
  const sound = useSyncExternalStore(subscribeSound, isSoundOn, () => true);

  // Seeded once from the saved look, so a background refetch can't clobber a try-on.
  const [s, dispatch] = useReducer(reduce, data, (d) => initStudio({ edit: !welcome, portrait: d?.config?.portrait }));
  const [openedOn, setOpenedOn] = useState<GroupKey | null>(data?.config ? s.tab : null);
  const [rosterIn, setRosterIn] = useState(false); // the open group's slot images have decoded
  const [idle, setIdle] = useState(false);
  const [booted, setBooted] = useState(false);
  const ready = openedOn !== null;
  const loading = !rosterIn;
  const name = ready ? bannerName(s) : "Your Eyecon";
  // The saved look when it is not one tile: drawn by <Eyecon> from its axes, never a stale ref.
  const look = useMemo<Partial<AvatarConfig> | null>(
    () => (data?.config ? { ...data.config, portrait: undefined } : null),
    [data?.config],
  );

  const rootRef = useRef<HTMLElement | null>(null);
  const sayRef = useRef<HTMLParagraphElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLDivElement | null>(null);
  const bannerRef = useRef<HTMLParagraphElement | null>(null);
  const bannerTextRef = useRef<HTMLSpanElement | null>(null);
  const irisRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useIdlePause(rootRef);

  // Handlers read the committed state, never a stale closure.
  const sRef = useRef(s);
  const loadingRef = useRef(loading);
  useLayoutEffect(() => {
    sRef.current = s;
    loadingRef.current = loading;
  });

  const alive = useRef(true);
  const timers = useRef({ say: 0, need: 0, handoff: 0 });
  const rollCtl = useRef<{ skip: () => void } | null>(null);
  useEffect(() => {
    alive.current = true;
    const t = timers.current;
    return () => {
      alive.current = false;
      rollCtl.current?.skip();
      window.clearTimeout(t.say);
      window.clearTimeout(t.need);
      window.clearTimeout(t.handoff);
      // Left mid-beat (Back, or the tab closing): the save stands, so the gate must know it.
      if (t.handoff) commitAvatar(qc);
    };
  }, [qc]);

  // A roll in a hidden tab would tick on at the browser's throttled pace: land it at once.
  useEffect(() => {
    const hide = () => { if (document.hidden) rollCtl.current?.skip(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  useEffect(() => {
    if (openedOn || !data?.config) return;
    const seeded = initStudio({ edit: !welcome, portrait: data.config.portrait });
    dispatch({ type: "seed", state: seeded });
    setOpenedOn(seeded.tab);
  }, [data, openedOn, welcome]);

  /* ── Iris's line for screen readers: debounced, so only the settled line is read ── */
  const announce = useCallback((text: string, now = false) => {
    window.clearTimeout(timers.current.say);
    const put = () => {
      const el = sayRef.current;
      if (el && el.textContent !== text) el.textContent = text;
    };
    if (now) put();
    else timers.current.say = window.setTimeout(put, 400);
  }, []);

  /* ── The scan-in. A pick during a scan retargets it (the image swaps, the scan runs on); it
        never restarts per arrow press. ── */
  const scanEnd = useRef(0);
  const scanIn = useCallback(() => {
    if (still()) return;
    const now = performance.now();
    if (now < scanEnd.current) return;
    scanEnd.current = now + 450;
    for (const el of [heroRef.current, titleRef.current, bubbleRef.current]) restart(el, "is-fresh");
  }, []);

  const lastTap = useRef(0);
  const tapCue = () => {
    const now = performance.now();
    if (now - lastTap.current < 120) return; // arrowing through a row doesn't chatter
    lastTap.current = now;
    cue("tap");
  };
  const cheerWarm = useRef(false);
  const warmCheer = () => {
    if (cheerWarm.current) return;
    cheerWarm.current = true;
    new Image().src = CHEER_IMG;
  };

  /* ── The banner's name shrinks to fit its plate, never wraps ── */
  const fitBanner = useCallback(() => {
    const t = bannerTextRef.current;
    const b = bannerRef.current;
    const title = titleRef.current;
    if (!t || !b || !title) return;
    t.style.removeProperty("--fit");
    let size = parseFloat(getComputedStyle(t).fontSize);
    const max = title.clientWidth + (parseFloat(getComputedStyle(title).getPropertyValue("--bleed")) || 0) - 16;
    while (b.offsetWidth > max && size > 14) {
      size -= 2;
      t.style.setProperty("--fit", `${size}px`);
    }
  }, []);

  const moreState = useCallback(() => {
    const sc = scrollRef.current;
    const tray = trayRef.current;
    if (!sc || !tray) return;
    const more = getComputedStyle(sc).overflowY === "auto" && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4;
    tray.toggleAttribute("data-more", more);
  }, []);

  /* A console that scrolls (the split and sideways layouts) is sized to its rows: the slots'
     screens flatten (down to 0.58 of their width) until the rows fit; if they still can't, a part
     of the next row always peeks above the fade and its chevron. */
  const sizeTray = useCallback(() => {
    const sc = scrollRef.current;
    const tray = trayRef.current;
    const panel = sc?.querySelector<HTMLElement>(".ps-panel:not([hidden])");
    const g = panel?.querySelector<HTMLElement>(".ps-grid");
    if (!sc || !tray || !panel || !g) return;
    tray.style.removeProperty("--tray-max");
    g.style.removeProperty("--sh");
    if (getComputedStyle(sc).overflowY !== "auto") { tray.removeAttribute("data-more"); return; }
    tray.classList.add("is-measuring");
    const cs = getComputedStyle(sc);
    const avail = sc.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    tray.classList.remove("is-measuring");
    const slots = [...panel.querySelectorAll<HTMLElement>(".ps-slot")];
    const tops = () => [...new Set(slots.map((el) => el.offsetTop))].sort((a, b) => a - b);
    const rows = tops().length;
    const first = slots[0];
    const aLook = slots.find((el) => el.dataset.ref);
    const screen = aLook?.querySelector<HTMLElement>(".ps-slot__screen");
    if (!first || !aLook || !screen) return;
    const w = screen.offsetWidth;
    const over = g.offsetHeight - avail;
    if (over <= 0) { moreState(); return; }
    const fit = 1 - over / (rows * w);
    if (fit >= 0.58) { g.style.setProperty("--sh", fit.toFixed(3)); moreState(); return; }
    // It can't all fit: flatten the screens so the view ends 45% into a row, the most rows first.
    const gap = parseFloat(getComputedStyle(g).rowGap);
    const lead = first.offsetTop - g.offsetTop;
    const o = aLook.offsetHeight - w;
    for (let k = rows - 1; k >= 1; k--) {
      const sh = ((avail - lead - k * gap) / (k + 0.45) - o) / w;
      if (sh >= 0.58 && sh <= 1) { g.style.setProperty("--sh", sh.toFixed(3)); break; }
    }
    // Faces' second header shifts the rows: if the cut lands near a row's edge, end the console
    // sooner so the cut row still peeks.
    const gt = g.getBoundingClientRect().top;
    const bands = tops().map((top) => {
      const r = (slots.find((el) => el.offsetTop === top) as HTMLElement).getBoundingClientRect();
      return [r.top - gt, r.bottom - gt] as const;
    });
    const cut = bands.find(([, bottom]) => bottom > avail + 1);
    if (cut) {
      const frac = (avail - cut[0]) / (cut[1] - cut[0]);
      if (frac < 0.25 || frac > 0.75) {
        const at = frac < 0.25 ? bands[Math.max(0, bands.indexOf(cut) - 1)] ?? cut : cut;
        const want = at[0] + (at[1] - at[0]) * 0.5;
        tray.style.setProperty("--tray-max", `${tray.offsetHeight - (avail - want)}px`);
      }
    }
    moreState();
  }, [moreState]);
  // The size the console settled at, so its own --tray-max never re-triggers the observer below.
  const traySize = useRef("");
  const fitTray = useCallback(() => {
    sizeTray();
    const sc = scrollRef.current;
    if (sc) traySize.current = `${sc.clientWidth}x${sc.clientHeight}`;
  }, [sizeTray]);

  useLayoutEffect(() => { fitBanner(); }, [name, fitBanner]);
  useLayoutEffect(() => { fitTray(); }, [s.tab, loading, fitTray]);

  // The console refits whenever something else resizes it: the save error on a laptop, a font
  // swap, the bar's strip on a phone.
  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (`${sc.clientWidth}x${sc.clientHeight}` === traySize.current) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fitTray);
    });
    ro.observe(sc);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [fitTray]);

  // Where the console scrolls, editing opens with the worn look in view; the page itself stays
  // at the top on a phone, with the stage in view.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!openedOn || placed.current) return;
    placed.current = true;
    const sc = scrollRef.current;
    const ref = s.pick ?? s.worn;
    if (!sc || !ref || getComputedStyle(sc).overflowY !== "auto") return;
    const el = sc.querySelector<HTMLElement>(`[data-ref="${ref}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const box = sc.getBoundingClientRect();
    if (r.top < box.top || r.bottom > box.bottom) sc.scrollTop += r.top - box.top - (box.height - r.height) / 2;
    moreState();
  }, [openedOn, s.pick, s.worn, moreState]);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { fitBanner(); fitTray(); });
    };
    window.addEventListener("resize", onResize);
    void document.fonts?.ready.then(() => { if (alive.current) { fitBanner(); fitTray(); } });
    return () => { window.removeEventListener("resize", onResize); cancelAnimationFrame(raf); };
  }, [fitBanner, fitTray]);

  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    sc.addEventListener("scroll", moreState, { passive: true });
    return () => sc.removeEventListener("scroll", moreState);
  }, [moreState]);

  // Upright, the stage scrolls away: the bar's strip takes over and the tabs stick under the top.
  useEffect(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    if (!stage || !root) return;
    const io = new IntersectionObserver(([e]) => {
      if (e) root.toggleAttribute("data-stage-off", e.intersectionRatio < 0.35);
    }, { threshold: [0, 0.35] });
    io.observe(stage);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setBooted(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  /* ── Loading: the roster shows once the open group's visible slot images have decoded (or after
        2 s, so a slow network never strands the student on "Loading looks…"). ── */
  useEffect(() => {
    if (!openedOn || rosterIn) return;
    const sc = scrollRef.current;
    const panel = sc?.querySelector(`#ps-panel-${openedOn}`);
    const bottom = sc && getComputedStyle(sc).overflowY === "auto" ? sc.getBoundingClientRect().bottom : window.innerHeight;
    const imgs = panel ? [...panel.querySelectorAll("img")].filter((img) => img.getBoundingClientRect().top < bottom) : [];
    let live = true;
    const show = () => { if (live) setRosterIn(true); };
    const cap = window.setTimeout(show, 2000);
    void Promise.all(imgs.map((img) => img.decode().catch(() => undefined))).then(show);
    return () => { live = false; window.clearTimeout(cap); };
  }, [openedOn, rosterIn]);

  useEffect(() => { if (rosterIn) announce(sRef.current.line, true); }, [rosterIn, announce]);

  // The other groups' slot images load once the browser is idle.
  useEffect(() => {
    if (!rosterIn) return;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setIdle(true), { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(() => setIdle(true), 1200);
    return () => window.clearTimeout(t);
  }, [rosterIn]);

  const modes = useMemo(() => {
    const m = {} as Record<GroupKey, LoadMode>;
    for (const g of GROUPS) {
      m[g.key] = !openedOn ? "lazy" : idle || g.key === openedOn ? "eager" : g.key === s.tab ? "high" : "lazy";
    }
    return m;
  }, [openedOn, idle, s.tab]);

  /* ── Behaviour ── */
  function pickLive(ref: string) {
    const cur = sRef.current;
    if (cur.roll || cur.saving || cur.saved || loadingRef.current) return;
    const next = studioReducer(cur, { type: "pick", ref });
    dispatch({ type: "pick", ref });
    tapCue();
    // A new tile scans in once decoded (Stage); the same tile again just replays the scan.
    if (shownRef(next) === shownRef(cur)) scanIn();
    announce(next.line);
    warmCheer();
  }

  function land(landed: StudioState, scope: "all" | GroupKey) {
    announce(rollAnnouncement(landed));
    warmCheer();
    // The dice keeps focus; a group's Random slot hands it to the look it landed on.
    if (scope !== "all" && landed.pick) rootRef.current?.querySelector<HTMLElement>(`[data-ref="${landed.pick}"]`)?.focus();
  }

  /* The roll: the stage turns to a silhouette of what's coming, the cursor hops slot to slot
     (never more than ten hops a second) and slows onto the pick. A tap skips ahead. */
  function roll(scope: "all" | GroupKey) {
    const cur = sRef.current;
    if (cur.roll) { rollCtl.current?.skip(); return; }
    if (cur.saving || cur.saved || loadingRef.current) return;
    const pool = scope === "all" ? ALL_LOOKS : GROUPS.find((g) => g.key === scope)?.refs ?? ALL_LOOKS;
    const target = pickRoll(pool, cur);
    const started = studioReducer(cur, { type: "rollStart", target, scope });
    if (!started.roll) return;
    const landed = studioReducer(started, { type: "rollEnd" });
    dispatch({ type: "rollStart", target, scope });
    if (still()) {
      dispatch({ type: "rollEnd" });
      land(landed, scope);
      return;
    }
    let skip = false;
    let wake = () => {};
    rollCtl.current = { skip: () => { skip = true; wake(); } };
    void (async () => {
      for (let i = 1; i <= ROLL_HOPS && !skip; i++) {
        dispatch({ type: "rollHop", hop: hopAt(target, i) });
        cue("tap", ROLL_HOPS - i); // the ticks fall as the cursor slows
        await new Promise<void>((done) => {
          const t = window.setTimeout(done, hopDelay(i));
          wake = () => { window.clearTimeout(t); done(); };
        });
        if (!alive.current) return;
      }
      rollCtl.current = null;
      dispatch({ type: "rollEnd" });
      land(landed, scope);
    })();
  }

  function go() {
    const cur = sRef.current;
    if (cur.roll || cur.saving || cur.saved || loadingRef.current) return;
    if (!canSave(cur)) {
      // Nothing to save: the key itself says so for two seconds, Random is ringed, Iris nudges.
      dispatch({ type: "needpick" });
      restart(irisRef.current, "is-nudge");
      announce(SAY.NEED_PICK);
      window.clearTimeout(timers.current.need);
      timers.current.need = window.setTimeout(() => dispatch({ type: "needpickEnd" }), 2000);
      return;
    }
    const config: AvatarConfig = { ...DEFAULT_AVATAR, portrait: cur.pick as string };
    dispatch({ type: "save" });
    saveMut.mutate(config, {
      onSuccess: () => {
        dispatch({ type: "saved" });
        cue("reward");
        announce(SAY.SAVED);
        // The save beat plays inside the hand-off, reduced motion or not.
        timers.current.handoff = window.setTimeout(() => {
          timers.current.handoff = 0;
          commitAvatar(qc);
          router.push(welcome ? "/checkin" : "/homepage");
        }, 1000);
      },
      onError: () => {
        dispatch({ type: "saveFailed" });
        announce(SAY.ERROR);
      },
    });
  }

  function selectTab(key: GroupKey) {
    const cur = sRef.current;
    if (cur.roll) return;
    if (key !== cur.tab) {
      dispatch({ type: "tab", key });
      cue("tap", 2);
    }
    rootRef.current?.querySelector<HTMLElement>(`[data-tab="${key}"]`)?.focus();
  }

  function onClick(e: MouseEvent<HTMLElement>) {
    const el = (e.target as Element).closest<HTMLElement>("[data-ref],[data-tab],[data-act]");
    if (!el) return;
    if (sRef.current.roll) { rollCtl.current?.skip(); return; }
    const act = el.dataset.act;
    if (el.getAttribute("aria-disabled") === "true" && act !== "go") return;
    if (el.dataset.ref) pickLive(el.dataset.ref);
    else if (el.dataset.tab) selectTab(el.dataset.tab as GroupKey);
    else if (act === "roll") { el.focus(); roll("all"); }
    else if (act === "roll-group") roll(el.dataset.group as GroupKey);
    else if (act === "go") { el.focus(); go(); }
    else if (act === "sound") {
      setSoundOn(!sound);
      if (!sound) cue("tap");
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    if (sRef.current.roll) return; // the roll is short; keys wait for it to land
    if (t.dataset.tab) {
      // APG tabs: arrows wrap, Home and End jump; a tab opens as it takes focus. Up and Down only
      // where the tabs stand in a column (the sideways rail).
      const i = GROUPS.findIndex((g) => g.key === t.dataset.tab);
      const n = ({ ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: GROUPS.length - 1 } as Record<string, number>)[e.key];
      if (n === undefined) return;
      if (/Up|Down/.test(e.key) && t.parentElement && getComputedStyle(t.parentElement).flexDirection !== "column") return;
      e.preventDefault();
      selectTab(GROUPS[(n + GROUPS.length) % GROUPS.length].key);
      return;
    }
    if (t.dataset.ref) {
      // The radiogroup is a 2D grid: Left/Right one slot, Up/Down one row, Home/End the ends.
      const group = t.closest('[role="radiogroup"]');
      if (!group) return;
      const radios = [...group.querySelectorAll<HTMLElement>("[data-ref]")];
      const i = radios.indexOf(t);
      let to: HTMLElement | undefined;
      if (e.key === "ArrowRight") to = radios[(i + 1) % radios.length];
      else if (e.key === "ArrowLeft") to = radios[(i - 1 + radios.length) % radios.length];
      else if (e.key === "Home") to = radios[0];
      else if (e.key === "End") to = radios[radios.length - 1];
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const box = (el: HTMLElement) => el.getBoundingClientRect();
        const me = box(t);
        const cx0 = me.left + me.width / 2;
        const rows = [...new Set(radios.map((r) => Math.round(box(r).top)))].sort((a, b) => a - b);
        const ri = rows.indexOf(Math.round(me.top)) + (e.key === "ArrowDown" ? 1 : -1);
        if (ri >= 0 && ri < rows.length) {
          const row = radios.filter((r) => Math.round(box(r).top) === rows[ri]);
          const dist = (el: HTMLElement) => Math.abs(box(el).left + box(el).width / 2 - cx0);
          to = row.reduce((a, b) => (dist(a) <= dist(b) ? a : b));
        } else to = t;
      } else return;
      if (!to) return;
      e.preventDefault();
      if (to !== t && to.dataset.ref) pickLive(to.dataset.ref);
      to.focus();
      to.scrollIntoView({ block: "nearest" });
    }
  }

  const rolling = !!s.roll;
  return (
    <main
      ref={rootRef}
      className={booted ? "ps gm-layer is-booted" : "ps gm-layer"}
      data-edit={on(s.edit)}
      data-first={on(!s.edit)}
      data-rolling={on(rolling)}
      data-error={on(s.error)}
      data-need={on(s.needpick)}
      data-saving={on(s.saving)}
      data-saved={on(s.saved)}
      data-loading={on(loading)}
      data-state={stageState(s, loading)}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {/* Reading order: the top bar, the roster (the h1 leads), the stage (only the look's picture
          and its name), then the bar. The layout puts the stage on the left, or on top. */}
      {SPLIT}
      <StudioTop edit={s.edit} sound={sound} />
      <Roster s={s} loading={loading} modes={modes} trayRef={trayRef} scrollRef={scrollRef} />
      <Stage
        s={s} loading={loading} ready={ready} name={name} look={look} onScan={scanIn}
        stageRef={stageRef} heroRef={heroRef} titleRef={titleRef} bannerRef={bannerRef} bannerTextRef={bannerTextRef}
      />
      <div className={s.saved ? "ps-iris is-cheer" : "ps-iris"} aria-hidden="true" ref={irisRef}>
        <img className="ps-iris__img" src={s.saved ? CHEER_IMG : IRIS_IMG} alt="" width={512} height={512} />
        <div className="ps-bubble" ref={bubbleRef} style={PAPER}>
          {BURST}
          <p className={cx("ps-bubble__line", rolling && "ps-bubble__line--dots")}>{rolling ? DOTS : s.line}</p>
          {BURST_EDGE}
        </div>
      </div>
      <StudioBar s={s} loading={loading} ready={ready} look={look} />
      <p id="say" ref={sayRef} className="gm-sr" aria-live="polite" aria-atomic="true" />
    </main>
  );
}
