/* The consult room's fittings: the lit chart on the wall, the lamp over the chair and the
 * light it throws (docs/design-locks.md, "Patients, the voice consult"). Decorative, so the
 * whole thing is hidden from assistive tech; patients.css decides where each piece hangs and
 * how bright the lamp is for whoever has the floor.
 *
 * The chart is a tumbling-E chart drawn to the optotype's real construction, because a
 * student who has just been taught it will notice a wrong one: every E sits on a 5 × 5 grid
 * (three bars and two gaps, each a fifth of the letter's height), and the rows' heights are
 * in the ratio of their lines, 6/60 down to 6/6. */

/* One E on its 5 × 5 grid, opening to the right. */
const E = "M0 0h5v1H1v1h4v1H1v1h4v1H0z";

/* Each row: the line's denominator (its height is proportional to it), where its top sits
   in the box, and which way each letter opens (degrees clockwise from "right"). */
const ROWS: { line: number; y: number; turns: number[] }[] = [
  { line: 60, y: 20, turns: [0] },
  { line: 36, y: 59, turns: [270, 180] },
  { line: 24, y: 85, turns: [90, 0, 270] },
  { line: 18, y: 104, turns: [180, 270, 0, 90] },
  { line: 12, y: 119, turns: [0, 90, 180, 270, 0] },
  { line: 9, y: 130, turns: [270, 0, 90, 180, 90, 270] },
  { line: 6, y: 139.5, turns: [180, 90, 0, 270, 180, 0, 90] },
];
/* The 6/60 letter is 30 units tall in a box 100 wide, so a unit of denominator is half a unit. */
const PER_LINE = 0.5;
const MID = 50;

function Chart() {
  return (
    <div className="pt-chart">
      <svg viewBox="0 0 100 172">
        <rect className="pt-chart__box" x="2" y="2" width="96" height="168" rx="9" />
        <rect className="pt-chart__lit" x="10" y="11" width="80" height="150" rx="3" />
        {ROWS.map((row) => {
          const h = row.line * PER_LINE;
          const n = row.turns.length;
          // Letters a letter's width apart, the row centred.
          const left = MID - ((2 * n - 1) * h) / 2;
          return row.turns.map((turn, i) => (
            <path
              key={`${row.line}-${i}`}
              className="pt-chart__e"
              d={E}
              transform={`translate(${left + i * 2 * h} ${row.y}) scale(${h / 5}) rotate(${turn} 2.5 2.5)`}
            />
          ));
        })}
      </svg>
    </div>
  );
}

function Lamp() {
  return (
    <div className="pt-lamp">
      <svg viewBox="0 0 200 120">
        <path className="pt-lamp__arm" d="M40 0v10l46 46 50-26" />
        <path className="pt-lamp__arm pt-lamp__arm--in" d="M40 0v10l46 46 50-26" />
        <circle className="pt-lamp__joint" cx="86" cy="56" r="8" />
        <circle className="pt-lamp__bulb" cx="142" cy="58" r="12" />
        <path className="pt-lamp__shade" d="M124 22h36l14 38h-64z" />
        <circle className="pt-lamp__joint" cx="142" cy="24" r="7" />
      </svg>
    </div>
  );
}

export function Room() {
  return (
    <div className="pt-room" aria-hidden="true">
      <div className="pt-pool" />
      <Chart />
      <Lamp />
    </div>
  );
}

/** The cone of lamplight. It falls in front of the patient, so it is its own layer. */
export function LampLight() {
  return <div className="pt-cone" aria-hidden="true" />;
}
