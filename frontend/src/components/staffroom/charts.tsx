"use client";
/* The staff room's charts (docs/design-locks.md, "The staff room"): dependency-free SVG, drawn
   at the width the page gives them (never scaled by a viewBox, so no label drops under 12 px),
   one series each, thin marks, text in text inks. A null is a gap that breaks the line and an
   isolated point still gets its dot. Every chart has a hover and keyboard readout and a table
   view, and every value a trainer needs is also printed as text. */
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { fitAxis, runsOf } from "./chartMath";

/** The element's content width, live. 0 until the first layout. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.floor(el.clientWidth));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export interface TableColumn<R> { head: string; cell: (r: R) => ReactNode }

/** A chart, its readout bubble, and the "Show as a table" switch. */
function Frame<R>({
  title, rows, columns, children, testId,
}: {
  title: string;
  rows: R[];
  columns: TableColumn<R>[];
  children: (width: number) => ReactNode;
  testId?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [table, setTable] = useState(false);
  return (
    <div className="sr-chart" data-testid={testId}>
      <div ref={ref} hidden={table}>{width > 0 && !table ? children(width) : null}</div>
      {table && (
        <table className="sr-chart-table" data-testid={testId ? `${testId}-table` : undefined}>
          <caption className="sr-vh">{title}</caption>
          <thead><tr>{columns.map((c) => <th key={c.head} scope="col">{c.head}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.head}>{c.cell(r)}</td>)}</tr>)}</tbody>
        </table>
      )}
      <div className="sr-chart-foot">
        <button type="button" className="sr-linkbtn" aria-pressed={table} onClick={() => setTable((t) => !t)}>
          {table ? "Show as a chart" : "Show as a table"}
        </button>
      </div>
    </div>
  );
}

/** Arrow keys and the pointer pick a point; the readout follows. Indices are into `pts`. */
function usePick(count: number, hasValue: (i: number) => boolean) {
  const [at, setAt] = useState<number | null>(null);
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < count; i += dir) if (hasValue(i)) return i;
    return from;
  };
  const first = () => { for (let i = 0; i < count; i++) if (hasValue(i)) return i; return null; };
  const last = () => { for (let i = count - 1; i >= 0; i--) if (hasValue(i)) return i; return null; };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setAt((cur) => (cur === null ? (e.key === "ArrowRight" ? first() : last()) : step(cur, e.key === "ArrowRight" ? 1 : -1)));
    } else if (e.key === "Home") { e.preventDefault(); setAt(first()); }
    else if (e.key === "End") { e.preventDefault(); setAt(last()); }
    else if (e.key === "Escape") setAt(null);
  };
  return { at, setAt, onKeyDown, onFocus: () => setAt((cur) => cur ?? last()), onBlur: () => setAt(null) };
}

/** The readout bubble. Near either edge it anchors to that side, so it never pokes out of the
    chart at 320 px. */
function Readout({ x, y, w, text }: { x: number; y: number; w: number; text: string }) {
  const edge = x < w * 0.3 ? "start" : x > w * 0.7 ? "end" : "mid";
  return (
    <div className="sr-chart-tip" data-edge={edge} style={{ "--tip-x": `${x}px`, "--tip-y": `${y}px` } as CSSProperties} aria-hidden="true">
      {text}
    </div>
  );
}

/* ── The trend: one series on a fitted axis ─────────────────────────────── */
export interface TrendDatum {
  /** The bucket's label, e.g. "16 Dec" or "w/c 8 Dec". */
  label: string;
  /** 0–100, or null for a bucket with nothing scored: a gap, never a zero. */
  value: number | null;
  /** How many attempts the bucket holds, for the readout and the table. */
  n: number;
}

export function TrendChart({
  data, title, unit = "", height = 156, testId,
}: { data: TrendDatum[]; title: string; unit?: string; height?: number; testId?: string }) {
  const values = data.map((d) => (typeof d.value === "number" && Number.isFinite(d.value) ? d.value : null));
  const pick = usePick(data.length, (i) => values[i] !== null);
  const fmt = (v: number) => `${Math.round(v)}${unit}`;
  return (
    <Frame
      title={title}
      rows={data}
      testId={testId}
      columns={[
        { head: "When", cell: (d) => d.label },
        { head: "Value", cell: (d) => (d.value === null ? "—" : fmt(d.value)) },
        { head: "Attempts", cell: (d) => d.n },
      ]}
    >
      {(w) => {
        const L = 34, R = 36, T = 12, B = 24, pw = Math.max(1, w - L - R), ph = height - T - B;
        const present = values.filter((v): v is number => v !== null);
        const [lo, hi] = fitAxis(present);
        const x = (i: number) => L + (data.length > 1 ? (i / (data.length - 1)) * pw : pw / 2);
        const y = (v: number) => T + ph - ((v - lo) / (hi - lo)) * ph;
        const runs = runsOf(values).filter((r) => r.length > 1);
        const lastI = values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).pop();
        const mid = Math.round((data.length - 1) / 2);
        const xl: [number, "start" | "middle" | "end"][] = data.length > 2
          ? [[0, "start"], [mid, "middle"], [data.length - 1, "end"]]
          : data.map((_, i) => [i, i === 0 ? "start" : "end"]);
        const at = pick.at;
        return (
          <>
            <svg
              width={w} height={height} tabIndex={0} role="img" aria-label={title}
              onKeyDown={pick.onKeyDown} onFocus={pick.onFocus} onBlur={pick.onBlur}
              onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
                const r = e.currentTarget.getBoundingClientRect();
                const px = e.clientX - r.left;
                let best: number | null = null;
                values.forEach((v, i) => { if (v !== null && (best === null || Math.abs(x(i) - px) < Math.abs(x(best) - px))) best = i; });
                pick.setAt(best);
              }}
              onPointerLeave={() => pick.setAt(null)}
            >
              {[lo, (lo + hi) / 2, hi].map((t) => (
                <g key={t}>
                  <line className="sr-c-grid" x1={L} x2={w - R} y1={y(t)} y2={y(t)} />
                  <text className="sr-c-axis" x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text>
                </g>
              ))}
              {runs.map((r) => (
                <path key={r[0]} className="sr-c-line" d={`M${r.map((i) => `${x(i)},${y(values[i] as number)}`).join("L")}`} />
              ))}
              {at !== null && values[at] !== null && <line className="sr-c-cross" x1={x(at)} x2={x(at)} y1={T} y2={T + ph} />}
              {values.map((v, i) => (v === null ? null : <circle key={i} className="sr-c-dot" cx={x(i)} cy={y(v)} r={at === i ? 6 : 4} />))}
              {lastI !== undefined && (
                <text className="sr-c-value" x={x(lastI) + 9} y={y(values[lastI] as number) + 4}>{fmt(values[lastI] as number)}</text>
              )}
              {xl.map(([i, anchor]) => (
                <text key={i} className="sr-c-axis" x={x(i)} y={height - 4} textAnchor={anchor}>{data[i].label}</text>
              ))}
            </svg>
            {at !== null && values[at] !== null && (
              <Readout w={w} x={x(at)} y={y(values[at] as number)} text={`${data[at].label} · ${fmt(values[at] as number)} · ${data[at].n} attempt${data[at].n === 1 ? "" : "s"}`} />
            )}
            <span className="sr-vh" aria-live="polite">
              {at !== null && values[at] !== null ? `${data[at].label}: ${fmt(values[at] as number)}, ${data[at].n} attempts` : ""}
            </span>
          </>
        );
      }}
    </Frame>
  );
}

/* ── A 0–100 scale: the student's dot and the cohort's labelled tick ─────── */
export function ScaleBar({ value, cohort, label }: { value: number | null; cohort: number | null; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = 40;
  const x = (n: number) => 8 + (Math.max(0, Math.min(100, n)) / 100) * (w - 16);
  return (
    <div ref={ref} className="sr-chart sr-scale-chart">
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={label}>
          <line className="sr-c-track" x1={8} x2={w - 8} y1={26} y2={26} />
          {cohort !== null && (
            <>
              <line className="sr-c-tick" x1={x(cohort)} x2={x(cohort)} y1={16} y2={36} />
              <text className="sr-c-axis" x={Math.max(30, Math.min(w - 30, x(cohort)))} y={11} textAnchor="middle">cohort {Math.round(cohort)}</text>
            </>
          )}
          {value !== null && <circle className="sr-c-dot sr-c-dot--big" cx={x(value)} cy={26} r={7} />}
        </svg>
      )}
    </div>
  );
}

/* ── Station attempts: one dot per attempt against the labelled pass line ── */
export interface AttemptDatum { label: string; value: number; passed: boolean; caseLabel?: string }

export function AttemptsChart({
  data, title, pass = 60, height = 164, testId,
}: { data: AttemptDatum[]; title: string; pass?: number; height?: number; testId?: string }) {
  const pick = usePick(data.length, () => true);
  return (
    <Frame
      title={title}
      rows={data}
      testId={testId}
      columns={[
        { head: "When", cell: (d) => d.label },
        ...(data.some((d) => d.caseLabel) ? [{ head: "Station", cell: (d: AttemptDatum) => d.caseLabel ?? "" }] : []),
        { head: "Score", cell: (d) => Math.round(d.value) },
        { head: "Result", cell: (d) => (d.passed ? "Passed" : "Not passed") },
      ]}
    >
      {(w) => {
        const L = 30, R = 58, T = 14, B = 24, pw = Math.max(1, w - L - R), ph = height - T - B;
        const x = (i: number) => L + 24 + (data.length > 1 ? (i / (data.length - 1)) * (pw - 48) : (pw - 48) / 2);
        const y = (v: number) => T + ph - (Math.max(0, Math.min(100, v)) / 100) * ph;
        // Date labels thin out so they never collide: one every `every` attempts, plus the last.
        const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor((pw - 48) / 56))));
        const at = pick.at;
        return (
          <>
            <svg
              width={w} height={height} tabIndex={0} role="img" aria-label={title}
              onKeyDown={pick.onKeyDown} onFocus={pick.onFocus} onBlur={pick.onBlur}
              onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
                const r = e.currentTarget.getBoundingClientRect();
                const px = e.clientX - r.left;
                let best = 0;
                data.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
                pick.setAt(data.length ? best : null);
              }}
              onPointerLeave={() => pick.setAt(null)}
            >
              {[0, 50, 100].map((t) => (
                <g key={t}>
                  <line className="sr-c-grid" x1={L} x2={w - R} y1={y(t)} y2={y(t)} />
                  <text className="sr-c-axis" x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text>
                </g>
              ))}
              <line className="sr-c-pass" x1={L} x2={w - R} y1={y(pass)} y2={y(pass)} />
              <text className="sr-c-passlab" x={w - R + 6} y={y(pass) + 4}>pass {pass}</text>
              {data.map((d, i) => (
                <g key={i}>
                  <circle className={d.passed ? "sr-c-dot" : "sr-c-hollow"} cx={x(i)} cy={y(d.value)} r={at === i ? 7.5 : 6} />
                  <text className="sr-c-value" x={x(i)} y={y(d.value) + (d.value < pass ? 22 : -12)} textAnchor="middle">{Math.round(d.value)}</text>
                  {(i % every === 0 || i === data.length - 1) && (
                    <text className="sr-c-axis" x={x(i)} y={height - 4} textAnchor="middle">{d.label}</text>
                  )}
                </g>
              ))}
            </svg>
            {at !== null && data[at] && (
              <Readout w={w} x={x(at)} y={y(data[at].value)} text={`${data[at].label}${data[at].caseLabel ? ` · ${data[at].caseLabel}` : ""} · ${Math.round(data[at].value)} · ${data[at].passed ? "passed" : "not passed"}`} />
            )}
            <span className="sr-vh" aria-live="polite">
              {at !== null && data[at] ? `${data[at].label}: ${Math.round(data[at].value)}, ${data[at].passed ? "passed" : "not passed"}` : ""}
            </span>
          </>
        );
      }}
    </Frame>
  );
}

/* ── Days active per week, out of 7 ─────────────────────────────────────── */
export interface WeekDatum { label: string; days: number; partial?: boolean }

export function DaysActiveChart({
  data, title, height = 128, testId,
}: { data: WeekDatum[]; title: string; height?: number; testId?: string }) {
  const tip = useId();
  return (
    <Frame
      title={title}
      rows={data}
      testId={testId}
      columns={[
        { head: "Week", cell: (d) => d.label },
        { head: "Days active", cell: (d) => (d.partial ? `${d.days} so far` : `${d.days} of 7`) },
      ]}
    >
      {(w) => {
        const T = 20, B = 24, ph = height - T - B, slot = w / Math.max(1, data.length), bw = Math.min(28, slot * 0.4);
        const y = (v: number) => T + ph - (Math.max(0, Math.min(7, v)) / 7) * ph;
        return (
          <svg width={w} height={height} role="img" aria-label={title} aria-describedby={tip}>
            <desc id={tip}>{data.map((d) => `${d.label}: ${d.days}${d.partial ? " so far" : " of 7"}`).join("; ")}</desc>
            <line className="sr-c-base" x1={0} x2={w} y1={y(0)} y2={y(0)} />
            <line className="sr-c-grid sr-c-grid--dash" x1={0} x2={w} y1={y(7)} y2={y(7)} />
            {data.map((d, i) => {
              const cx = slot * i + slot / 2, top = y(d.days), r = Math.min(4, bw / 2);
              return (
                <g key={i}>
                  {d.days > 0 && (
                    <path className="sr-c-bar" d={`M${cx - bw / 2},${y(0)}V${top + r}a${r},${r} 0 0 1 ${r},${-r}h${bw - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y(0)}Z`} />
                  )}
                  <text className="sr-c-value" x={cx} y={top - 6} textAnchor="middle">{d.partial ? `${d.days} so far` : d.days}</text>
                  <text className="sr-c-axis" x={cx} y={height - 4} textAnchor="middle">{d.label}</text>
                </g>
              );
            })}
          </svg>
        );
      }}
    </Frame>
  );
}
