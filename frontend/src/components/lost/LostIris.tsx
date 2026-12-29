"use client";
/* Iris in the corridor. Her raster is never touched. Lost, she is mid-stroll, and that pose
 * raises a thumb: so she carries a torch, drawn over the hand, and a failure never gets a
 * thumbs-up. Found (an empty room, its door lit), she waves. */
import { useEffect, useId, useRef, useState } from "react";

const POSE = { lost: "/brand/poses/groove.webp", found: "/brand/poses/wave.webp" };

/** The torch: 512 units a side, the frame of Iris's own raster, with its body over her thumb. */
export function Torch() {
  // Each torch needs its own gradient: a second copy of an id would paint from the first.
  const beam = `lc-beam-${useId().replace(/\W/g, "")}`;
  return (
    <svg className="lc-torch" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={beam} x1="1" x2="0">
          <stop offset="0" /><stop offset=".45" className="mid" /><stop offset="1" className="end" />
        </linearGradient>
      </defs>
      <g transform="rotate(-7 58 246)">
        <g className="lc-torch__beam" fill={`url(#${beam})`}>
          <path d="M-58 214 L-560 92 Q-640 246 -560 400 L-58 278Z" />
          <path d="M-58 222 L-560 152 Q-600 246 -560 340 L-58 270Z" />
        </g>
        <path className="t-body" d="M-2 226H92q14 0 14 14v12q0 14-14 14H-2Z" />
        <path className="t-hi" d="M4 233H90q8 0 8 6H4Z" />
        <path className="t-band" d="M62 226h14v40H62Z" />
        <path className="t-head" d="M-46 210 L-2 224V268L-46 282Z" />
        <path className="t-hi" d="M-41 218 L-6 230V237L-41 228Z" />
        <path className="t-lens" d="M-60 208h12q4 0 4 4v68q0 4-4 4h-12q-4 0-4-4v-68q0-4 4-4Z" />
      </g>
    </svg>
  );
}

/** `onHere` fires once she is decoded: her shadow and the "?" wait for her. She and her torch come
 *  in together, in one paint, so the thumb is never seen bare. */
export function LostIris({ found = false, onHere }: { found?: boolean; onHere: () => void }) {
  const img = useRef<HTMLImageElement>(null);
  const here = useRef(onHere);
  here.current = onHere;
  const [there, setThere] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => { if (live) { setThere(true); here.current(); } };
    img.current?.decode().then(done, done);
    return () => { live = false; };
  }, [found]);
  return (
    <span className="lc-iris" data-there={there || undefined}>
      <img ref={img} src={found ? POSE.found : POSE.lost} alt="" width={512} height={512} />
      {found || !there ? null : <Torch />}
    </span>
  );
}
