"use client";
/* Temporary passwords, shown once (docs/design-locks.md, "The staff room", Provisioning).
   They live in component state only: never React Query (its admin cache is persisted), never
   storage. They clear on Done, when the page unmounts, when the browser puts the page away
   (pagehide, so the back button can't bring one back from the page cache), and after five
   minutes, whichever comes first. Masked until someone presses Show. */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "../icons";
import { plural } from "../format";
import { displayName } from "@/aurora/lib/displayName";
import type { CsvCredential } from "./api";

export const SECRET_TTL_MS = 5 * 60_000;
const MASK = "••••••••••";

/** A value that clears itself after `ttl`, on pagehide, and with the component. */
export function useShortLived<T>(ttl = SECRET_TTL_MS): [T | null, (v: T) => void, () => void] {
  const [value, setValue] = useState<T | null>(null);
  const clear = useCallback(() => setValue(null), []);
  useEffect(() => {
    if (value === null) return;
    const t = window.setTimeout(clear, ttl);
    window.addEventListener("pagehide", clear);
    return () => { window.clearTimeout(t); window.removeEventListener("pagehide", clear); };
  }, [value, ttl, clear]);
  return [value, setValue, clear];
}

/** "Copy" → "Copied" for two seconds; "Couldn't copy" when the clipboard refuses. */
function useCopy() {
  const [state, setState] = useState<{ key: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!state) return;
    const t = window.setTimeout(() => setState(null), 2000);
    return () => window.clearTimeout(t);
  }, [state]);
  const copy = (key: string, text: string) => {
    const done = (ok: boolean) => setState({ key, ok });
    if (!navigator.clipboard) { done(false); return; }
    navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  };
  const label = (key: string) => (state?.key === key ? (state.ok ? "Copied" : "Couldn't copy") : "Copy");
  return { copy, label };
}

function Pw({ value, shown }: { value: string; shown: boolean }) {
  return shown
    ? <span className="sr-mono sr-acc-pwtext" translate="no" data-testid="sr-accounts-pw">{value}</span>
    : (
      <span className="sr-mono sr-acc-pwtext" data-testid="sr-accounts-pw">
        <span aria-hidden="true">{MASK}</span><span className="sr-vh">Password hidden</span>
      </span>
    );
}

export interface OneSecret { name: string; email: string; password: string; emailError: string }

/** One person added, and their welcome email didn't send: the key tag. */
export function KeyTag({ secret, onDone }: { secret: OneSecret; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  const { copy, label } = useCopy();
  // A live region mounted already holding its text is read out unreliably, so focus moves to
  // the tag: a screen-reader user learns a one-time password appeared.
  const lead = useRef<HTMLParagraphElement>(null);
  useEffect(() => { lead.current?.focus(); }, []);
  return (
    <div className="sr-acc-keytag" data-testid="sr-accounts-keytag">
      <p className="sr-acc-k" role="status" tabIndex={-1} ref={lead}>
        Added {displayName(secret.name, secret.email)}. The email didn&apos;t send, so give them this temporary password. It shows once.
      </p>
      <div className="sr-acc-pw">
        <Pw value={secret.password} shown={shown} />
        <button type="button" className="sr-btn sr-btn--sm" aria-pressed={shown} onClick={() => setShown((s) => !s)} data-testid="sr-accounts-pw-show">
          <Icon name="eye" /><span>{shown ? "Hide" : "Show"}</span>
        </button>
        <button type="button" className="sr-btn sr-btn--sm" onClick={() => copy("one", secret.password)} data-testid="sr-accounts-pw-copy">
          <Icon name="copy" /><span>{label("one")}</span>
        </button>
        <button type="button" className="sr-btn sr-btn--sm" onClick={onDone} data-testid="sr-accounts-pw-done">Done</button>
      </div>
      <p className="sr-acc-help">
        They choose their own when they first sign in. This clears when you press Done, leave this page, or after 5 minutes.
      </p>
      {secret.emailError && <p className="sr-acc-help sr-acc-why">The mail service said: {secret.emailError}</p>}
    </div>
  );
}

/** After a class import: every new account, once. A password shows only on a row whose email
    didn't send; the server sends no other (a sent one is already in the student's inbox). */
export function CredentialList({ creds, onDone }: { creds: CsvCredential[]; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  const { copy, label } = useCopy();
  const unsent = creds.filter((c) => !c.email_sent).length;
  const anyPassword = creds.some((c) => !c.email_sent && c.password);
  const headId = useId();
  return (
    <section className="sr-acc-keytag sr-acc-creds" aria-labelledby={headId} data-testid="sr-accounts-creds">
      <h3 className="sr-acc-k" id={headId}>
        {plural(creds.length, "new account")}.
        {unsent > 0
          ? ` ${unsent} of ${creds.length} emails didn't send, so give those people theirs: each temporary password shows once.${unsent < creds.length ? " The others have theirs by email." : ""}`
          : " Every email went, with each person's sign-in details."}
      </h3>
      <div className="sr-acc-pw">
        {anyPassword && (
          <button type="button" className="sr-btn sr-btn--sm" aria-pressed={shown} onClick={() => setShown((s) => !s)} data-testid="sr-accounts-creds-show">
            <Icon name="eye" /><span>{shown ? "Hide passwords" : "Show passwords"}</span>
          </button>
        )}
        <button type="button" className="sr-btn sr-btn--sm" onClick={onDone} data-testid="sr-accounts-creds-done">Done</button>
      </div>
      <ul className="sr-acc-credlist">
        {creds.map((c) => {
          const pw = c.email_sent ? undefined : c.password;
          return (
            <li key={c.email} className="sr-acc-cred" data-testid="sr-accounts-cred-row" data-sent={c.email_sent ? "yes" : "no"}>
              <span className="sr-acc-who">
                <b>{displayName(c.full_name, c.email)}</b>
                <span className="sr-acc-cred-em">{c.email}</span>
                {c.email_sent
                  ? <span className="sr-acc-sent">Email sent</span>
                  : <span className="sr-acc-sent sr-acc-sent--bad"><Icon name="alert" />Email didn&apos;t send</span>}
              </span>
              {pw && (
                <span className="sr-acc-cred-pw">
                  <Pw value={pw} shown={shown} />
                  <button type="button" className="sr-btn sr-btn--sm" onClick={() => copy(c.email, pw)} data-testid="sr-accounts-cred-copy">
                    <Icon name="copy" /><span>{label(c.email)}</span>
                    <span className="sr-vh"> password for {displayName(c.full_name, c.email)}</span>
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="sr-acc-help">They choose their own when they first sign in. This list clears when you press Done, leave this page, or after 5 minutes.</p>
    </section>
  );
}
