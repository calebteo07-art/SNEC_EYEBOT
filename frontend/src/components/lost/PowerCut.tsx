"use client";
/* The crash: every light in the corridor out, and one red emergency lamp. Inside the game shell
 * the HUD and the tabs stay up and still work; without a shell it is the whole page. The error's
 * own words never reach the screen: it shows a short code, and the console carries the same code
 * beside the full error, so staff can match the two. */
import { useEffect, useRef, useState } from "react";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { cx } from "@/components/craft/cx.ts";
import { Corridor, Rods } from "./Corridor.tsx";
import { ReloadKey } from "./ReloadKey.tsx";
import { CRASH, errorCode, ROOMS } from "./lostModel.ts";

export function useCrashCode(error: unknown): string {
  const code = errorCode(error);
  useEffect(() => { console.error(`[EyeBot ${code}]`, error); }, [code, error]);
  return code;
}

export function PowerCut({ error, inShell = false }: { error: unknown; inShell?: boolean }) {
  const code = useCrashCode(error);
  const [relit, setRelit] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useIdlePause(root);
  return (
    <div ref={root} className={cx("lc gm-layer", inShell && "lc--shell")} data-power={relit ? undefined : "out"} data-testid="crash" role="alert">
      {inShell ? <i className="lc-back" /> : null}
      <Corridor out={!relit} lit={ROOMS} />
      {inShell ? <Rods /> : null}
      <div className="lc-front">
        <div className="lc-sign">
          {inShell ? null : <><i className="lc-rod" /><i className="lc-rod" /></>}
          <p className="lc-ribbon">{CRASH.ribbon}</p>
          <h1 className="lc-title">{CRASH.title}</h1>
          <p className="lc-line">{CRASH.line}</p>
        </div>
        <div className="lc-foot">
          <div className="lc-keys"><ReloadKey onLights={() => setRelit(true)} /></div>
          <p className="lc-ref">Still dark? Show staff this code: <b data-testid="crash-code">{code}</b></p>
        </div>
      </div>
    </div>
  );
}
