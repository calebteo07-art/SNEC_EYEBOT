"use client";
/* A crash that no route's own error.tsx caught: sign-in, check-in, the shell, the root layout.
 * The power cut and its stylesheet are fetched here, when something has crashed, so no page carries
 * them for nothing. Until they arrive the page is the corridor's dark. If they cannot be fetched (often the
 * same reason the page crashed), the words, the code and Reload are drawn without them, by the few
 * rules in styles/signal.css that every page has. */
import { useEffect, useState, type ComponentType } from "react";
import { CRASH } from "./lostModel.ts";
import { useCrashCode } from "./useCrashCode.ts";

function Plain({ error }: { error: unknown }) {
  const code = useCrashCode(error);
  return (
    <div className="lc-dark" role="alert" data-testid="crash-plain">
      <h1 className="lc-dark__title">{CRASH.title}</h1>
      <p>{CRASH.line}</p>
      <button type="button" className="ct-btn" onClick={() => window.location.reload()}><span className="ct-btn__face">Reload</span></button>
      <p className="lc-dark__code">Still broken? Show staff this code: <b data-testid="crash-code">{code}</b></p>
    </div>
  );
}

type Page = ComponentType<{ error: unknown }>;

export function Crash({ error }: { error: unknown }) {
  const [Page, setPage] = useState<Page | null>(null);
  useEffect(() => {
    let live = true;
    import("./CrashPage.tsx").then((m) => { if (live) setPage(() => m.PowerCut); }, () => { if (live) setPage(() => Plain); });
    return () => { live = false; };
  }, []);
  return Page ? <Page error={error} /> : <div className="lc-dark" />;
}
