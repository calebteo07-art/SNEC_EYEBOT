"use client";
/* "Add people" (docs/design-locks.md, "The staff room", Accounts and Provisioning): one card,
   two tabs. One person needs a name, an email and a role picked from five, nothing
   preselected, and Admin asks for a confirm. A class CSV is read and previewed BEFORE anything
   is written, with the server's own rules (accountsView.ts previewCsv), then imported on an
   explicit press. An address that already has an account is never sent: the page checks
   (advice) and the server refuses it too (the rule), so no existing password is ever reset. */
import { useId, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { displayName } from "@/aurora/lib/displayName";
import { Icon } from "../icons";
import { plural } from "../format";
import {
  ADD_ROLES, PREVIEW_ROWS, checkOne, previewCsv, repeatLine, roleClash,
  type AddRole, type CsvPreview, type RegisterRow,
} from "../accountsView";
import { addOne, importCsv, type CsvCredential } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { CredentialList, KeyTag, useShortLived, type OneSecret } from "./Secrets";

type Tab = "one" | "csv";
const roleLabel = (r: string) => ADD_ROLES.find((x) => x.value === r)?.label ?? r;

export function AddPeople({ byEmail, onFind }: {
  /** Every account now, by lower-cased email; null until the register has loaded. */
  byEmail: ReadonlyMap<string, RegisterRow> | null;
  /** Show this address in the register (search set to it). */
  onFind: (email: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("one");
  const tabs = useRef<Record<Tab, HTMLButtonElement | null>>({ one: null, csv: null });
  const id = useId();
  const [secret, setSecret, clearSecret] = useShortLived<OneSecret>();
  const [creds, setCreds, clearCreds] = useShortLived<CsvCredential[]>();
  const nameRef = useRef<HTMLInputElement>(null);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, Tab> = { ArrowLeft: tab === "one" ? "csv" : "one", ArrowRight: tab === "one" ? "csv" : "one", Home: "one", End: "csv" };
    const next = keys[e.key];
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabs.current[next]?.focus();
  };
  const tabProps = (t: Tab) => ({
    ref: (el: HTMLButtonElement | null) => { tabs.current[t] = el; },
    type: "button" as const,
    role: "tab",
    id: `${id}-tab-${t}`,
    "aria-selected": tab === t,
    "aria-controls": `${id}-panel-${t}`,
    tabIndex: tab === t ? 0 : -1,
    className: "sr-acc-tab",
    onClick: () => setTab(t),
    onKeyDown: onTabKey,
    "data-testid": `sr-accounts-tab-${t}`,
  });

  return (
    <div className="sr-acc-side">
      <section className="sr-acc-card" aria-labelledby={`${id}-h`} data-testid="sr-accounts-add">
        <header className="sr-acc-cardhead">
          <h2 id={`${id}-h`}>Add people</h2>
          <div className="sr-acc-tabs" role="tablist" aria-labelledby={`${id}-h`}>
            <button {...tabProps("one")}>One person</button>
            <button {...tabProps("csv")}>Class list (CSV)</button>
          </div>
        </header>
        <div className="sr-acc-body" role="tabpanel" id={`${id}-panel-one`} aria-labelledby={`${id}-tab-one`} hidden={tab !== "one"}>
          <OnePerson byEmail={byEmail} onFind={onFind} onSecret={setSecret} nameRef={nameRef} />
        </div>
        <div className="sr-acc-body" role="tabpanel" id={`${id}-panel-csv`} aria-labelledby={`${id}-tab-csv`} hidden={tab !== "csv"}>
          <ClassCsv byEmail={byEmail} onCreds={setCreds} />
        </div>
      </section>

      {/* Outside the tabs on purpose: a password on screen stays in sight until Done. */}
      {/* Keyed, so a newer password never inherits an earlier one's Show. */}
      {secret && (
        <KeyTag
          key={secret.email} secret={secret}
          onDone={() => { clearSecret(); (tab === "one" ? nameRef.current : tabs.current[tab])?.focus(); }}
        />
      )}
      {creds && creds.length > 0 && (
        <CredentialList key={creds[0].email} creds={creds} onDone={() => { clearCreds(); tabs.current[tab]?.focus(); }} />
      )}
    </div>
  );
}

/* ── One person ──────────────────────────────────────────────────────────── */

type Field = "name" | "email" | "role";

function OnePerson({ byEmail, onFind, onSecret, nameRef }: {
  byEmail: ReadonlyMap<string, RegisterRow> | null;
  onFind: (email: string) => void;
  onSecret: (s: OneSecret) => void;
  nameRef: RefObject<HTMLInputElement | null>;
}) {
  const qc = useQueryClient();
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<{ field: Field | null; message: string; existing?: string } | null>(null);
  const [done, setDone] = useState("");
  const [confirmAdmin, setConfirmAdmin] = useState<{ email: string; name: string } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const roleRef = useRef<HTMLButtonElement>(null);

  const focusField = (f: Field | null) => {
    if (f === "name") nameRef.current?.focus();
    else if (f === "email") emailRef.current?.focus();
    else if (f === "role") roleRef.current?.focus();
  };

  const add = async (p: { email: string; name: string; role: AddRole }) => {
    setAdding(true);
    setError(null);
    setDone("");
    const r = await addOne(p);
    setAdding(false);
    void qc.invalidateQueries({ queryKey: ["admin"] });
    if (!r.ok) {
      setError({
        field: null,
        message: r.status === 0 ? "Couldn't reach the server. Check the register before trying again." : `Not added. ${r.message}`,
      });
      return;
    }
    const who = displayName(p.name, p.email);
    setName(""); setEmail(""); setRole("");
    if (r.data.email_sent) {
      setDone(`Added ${who} as ${roleLabel(p.role)}. Their sign-in details went to ${p.email}.`);
    } else if (r.data.password) {
      onSecret({ name: p.name, email: p.email, password: r.data.password, emailError: r.data.email_error ?? "" });
    } else {
      setDone(`Added ${who} as ${roleLabel(p.role)}, but the email didn't send. They can set a password with “Forgot password” on the sign-in page.`);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (adding) return;
    setDone("");
    const c = checkOne({ name, email, role }, byEmail);
    if (!c.ok) {
      setError({ field: c.field, message: c.message, existing: "existing" in c ? c.existing.email : undefined });
      focusField(c.field);
      return;
    }
    setError(null);
    if (c.role === "admin") { setConfirmAdmin({ email: c.email, name: c.name }); return; }
    void add(c);
  };

  const errId = `${id}-err`;
  const invalid = (f: Field) => (error?.field === f ? { "aria-invalid": true as const, "aria-describedby": errId } : {});

  return (
    <form className="sr-acc-form" onSubmit={submit} noValidate>
      <label className="sr-acc-lab">
        Full name
        <input
          ref={nameRef} className="sr-acc-inp" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="As it should appear to staff" autoComplete="off" {...invalid("name")} data-testid="sr-accounts-name"
        />
      </label>
      <label className="sr-acc-lab">
        Email
        <input
          ref={emailRef} className="sr-acc-inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="name@example.edu.sg" autoComplete="off" spellCheck={false} {...invalid("email")} data-testid="sr-accounts-email"
        />
      </label>
      {/* One choice of five, as pressed buttons (the room's discipline switch does the same):
          every choice is its own tab stop, and nothing is pressed until someone picks. */}
      <fieldset className="sr-acc-roles" {...(error?.field === "role" ? { "aria-describedby": errId } : {})}>
        <legend className="sr-acc-lab">Role (pick one)</legend>
        <div className="sr-acc-radios">
          {ADD_ROLES.map((r, i) => (
            <button
              key={r.value} ref={i === 0 ? roleRef : undefined} type="button" className="sr-acc-radio"
              aria-pressed={role === r.value} onClick={() => setRole(r.value)} data-testid={`sr-accounts-role-${r.value}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <div className="sr-acc-err" role="alert" id={errId} data-testid="sr-accounts-add-error">
          <Icon name="alert" />
          <p>
            {error.message}
            {error.existing && (
              <> <button type="button" className="sr-linkbtn" onClick={() => onFind(error.existing!)}>Find them in the register</button></>
            )}
          </p>
        </div>
      )}
      <div className="sr-acc-submit">
        <button type="submit" className="sr-btn sr-btn--primary" aria-disabled={adding || undefined} data-testid="sr-accounts-submit">
          {adding ? "Adding…" : "Add account"}
        </button>
      </div>
      <p className="sr-acc-note-ok" role="status" data-testid="sr-accounts-add-done">{done}</p>
      <p className="sr-acc-help">
        They get an email with a temporary password. An address that already has an account is never reset. Adding an admin asks you to confirm.
      </p>

      {confirmAdmin && (
        <ConfirmDialog
          title={`Add ${displayName(confirmAdmin.name, confirmAdmin.email)} as an admin?`}
          cancelLabel="Cancel"
          confirm="Add as admin"
          onConfirm={() => void add({ ...confirmAdmin, role: "admin" })}
          onClosed={() => setConfirmAdmin(null)}
          testid="sr-accounts-dialog-add-admin"
        >
          <p className="sr-acc-dlg-em">{confirmAdmin.email}</p>
          <ul>
            <li>They can add and remove accounts, and change anyone&apos;s role.</li>
            <li>They can read the audit log.</li>
            <li>They get an email with a temporary password.</li>
          </ul>
        </ConfirmDialog>
      )}
    </form>
  );
}

/* ── A class CSV ─────────────────────────────────────────────────────────── */

function ClassCsv({ byEmail, onCreds }: {
  byEmail: ReadonlyMap<string, RegisterRow> | null;
  onCreds: (c: CsvCredential[]) => void;
}) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<{ file: File; text: string } | null>(null);
  const [readError, setReadError] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: { row: number; reason: string }[] } | null>(null);
  const [failure, setFailure] = useState("");

  // Re-classified on every render, so a register refresh between choosing and importing
  // (another admin added someone) shows up in the preview before the press.
  const preview: CsvPreview | null = chosen ? previewCsv(chosen.text, byEmail) : null;
  // The server reads the file as UTF-8 and stops before adding anyone if it isn't (Excel's plain
  // "CSV" is ANSI). The browser's reader swaps bad bytes for U+FFFD, so that is the tell.
  const garbled = !!chosen && chosen.text.includes("\uFFFD");

  const take = async (f: File | undefined) => {
    if (!f) return;
    setReadError(""); setResult(null); setFailure("");
    try {
      setChosen({ file: f, text: await f.text() });
    } catch {
      setChosen(null);
      setReadError(`Couldn't read ${f.name}. Save it as CSV (UTF-8) and choose it again.`);
    }
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); void take(e.dataTransfer.files[0]); };

  const run = async () => {
    if (!chosen || importing) return;
    setImporting(true); setFailure("");
    const r = await importCsv(chosen.file);
    setImporting(false);
    void qc.invalidateQueries({ queryKey: ["admin"] });
    if (!r.ok) {
      setFailure(r.status === 0 || r.status >= 500
        ? `${r.message} The import may still be running, so wait a few minutes and check the register before trying again.`
        : `Nothing was imported. ${r.message}`);
      return;
    }
    setChosen(null);
    setResult({ imported: r.data.imported ?? 0, skipped: r.data.skipped ?? 0, errors: r.data.errors ?? [] });
    const c = r.data.credentials ?? [];
    if (c.length > 0) onCreds(c);
  };

  return (
    <div className="sr-acc-csv">
      {!preview && (
        <>
          <div className="sr-acc-drop" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            <button type="button" className="sr-btn" onClick={() => fileRef.current?.click()} data-testid="sr-accounts-csv-pick">
              Choose a CSV file
            </button>
            <span className="sr-acc-help">or drop one here</span>
          </div>
          <p className="sr-acc-help">
            The first row names the columns: <b>full_name</b>, <b>email</b>, <b>role</b>. The role is OA, OT or PSA; add staff one at a time.
          </p>
        </>
      )}
      <input
        ref={fileRef} type="file" accept=".csv,text/csv" hidden
        onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }}
        data-testid="sr-accounts-csv-file"
      />
      {readError && <div className="sr-acc-err" role="alert"><Icon name="alert" /><p>{readError}</p></div>}

      {preview && chosen && (
        <div className="sr-acc-preview" data-testid="sr-accounts-preview">
          <div className="sr-acc-file">
            <span>
              <b>{chosen.file.name}</b>
              <span className="sr-acc-help">{plural(preview.rowsRead, "row")} read · nothing is saved until you press Add</span>
            </span>
            <button type="button" className="sr-linkbtn" onClick={() => { if (!importing) fileRef.current?.click(); }} aria-disabled={importing || undefined}>Change</button>
          </div>

          {preview.missingColumns.length > 0 && (
            <div className="sr-acc-err" role="alert" data-testid="sr-accounts-pv-columns">
              <Icon name="alert" />
              <p>
                The first row needs the column names full_name, email and role, spelt exactly. Missing: {preview.missingColumns.join(", ")}.
                {preview.header.length > 0 && <> This file&apos;s first row: {preview.header.map((h) => `“${h}”`).join(", ")}.</>}
              </p>
            </div>
          )}
          {garbled && (
            <div className="sr-acc-err" role="alert" data-testid="sr-accounts-pv-encoding">
              <Icon name="alert" />
              <p>This file isn&apos;t saved as UTF-8, so the import would stop before adding anyone. In Excel, save it as &ldquo;CSV UTF-8 (Comma delimited)&rdquo; and choose it again.</p>
            </div>
          )}
          {!preview.checkedExisting && (
            <p className="sr-acc-help">The register hasn&apos;t loaded, so this can&apos;t show who already has an account. The import skips them either way.</p>
          )}

          <p className="sr-acc-pv sr-acc-pv--add" data-testid="sr-accounts-pv-add"><b className="sr-num">{preview.add.length}</b>will be added</p>
          {preview.add.length > 0 && (
            <table className="sr-acc-mini">
              <caption className="sr-vh">The first {Math.min(PREVIEW_ROWS, preview.add.length)} to be added</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th></tr></thead>
              <tbody>
                {preview.add.slice(0, PREVIEW_ROWS).map((a) => (
                  <tr key={a.row}><td>{a.name}</td><td>{a.email}</td><td>{a.role}</td></tr>
                ))}
                {preview.add.length > PREVIEW_ROWS && (
                  <tr><td colSpan={3} className="sr-acc-more-rows">and {preview.add.length - PREVIEW_ROWS} more</td></tr>
                )}
              </tbody>
            </table>
          )}

          {preview.existing.length > 0 && (
            <>
              <p className="sr-acc-pv sr-acc-pv--skip" data-testid="sr-accounts-pv-existing">
                <b className="sr-num">{preview.existing.length}</b>
                {preview.existing.length === 1 ? "already has an account and stays as it is" : "already have an account and stay as they are"}
              </p>
              <ul className="sr-acc-pvlist">
                {preview.existing.map((e) => <li key={e.email}>{e.email}{roleClash(e) && ` · ${roleClash(e)}`}</li>)}
              </ul>
            </>
          )}
          {preview.repeatRows > 0 && (
            <>
              <p className="sr-acc-pv sr-acc-pv--skip" data-testid="sr-accounts-pv-repeat">
                <b className="sr-num">{preview.repeatRows}</b>
                {preview.repeatRows === 1 ? "row repeats an address in this file" : "rows repeat an address in this file"}
              </p>
              <ul className="sr-acc-pvlist">{preview.repeats.map((r) => <li key={r.email}>{repeatLine(r)}</li>)}</ul>
            </>
          )}
          {preview.unreadable.length > 0 && (
            <>
              <p className="sr-acc-pv sr-acc-pv--bad" data-testid="sr-accounts-pv-bad">
                <b className="sr-num">{preview.unreadable.length}</b>
                {preview.unreadable.length === 1 ? "row can't be read" : "rows can't be read"}
              </p>
              <ul className="sr-acc-pvlist">{preview.unreadable.map((u) => <li key={u.row}>Row {u.row}: {u.reason}</li>)}</ul>
            </>
          )}

          {failure && <div className="sr-acc-err" role="alert"><Icon name="alert" /><p>{failure}</p></div>}
          <div className="sr-acc-submit">
            {preview.add.length > 0 && !garbled ? (
              <button type="button" className="sr-btn sr-btn--primary" onClick={run} aria-disabled={importing || undefined} data-testid="sr-accounts-csv-import">
                {importing ? `Adding ${plural(preview.add.length, "account")}…` : `Add ${plural(preview.add.length, "account")}`}
              </button>
            ) : (
              <p className="sr-acc-help">{garbled ? "Save the file as UTF-8 first." : "Nothing in this file can be added."}</p>
            )}
            <button type="button" className="sr-btn sr-btn--ghost" onClick={() => { if (!importing) { setChosen(null); setFailure(""); } }} aria-disabled={importing || undefined}>
              Cancel
            </button>
          </div>
          {importing && <p className="sr-acc-help" role="status">Each account gets its own email, so a class can take a few minutes. Keep this page open.</p>}
        </div>
      )}

      {result && (
        <div className="sr-acc-result" role="status" data-testid="sr-accounts-import-result">
          <p className="sr-acc-k">
            {result.imported > 0 ? `Added ${plural(result.imported, "account")}.` : "Nothing was added."}
            {result.skipped > 0 && ` Skipped ${plural(result.skipped, "row")}.`}
          </p>
          {result.errors.length > 0 && (
            <ul className="sr-acc-pvlist">{result.errors.map((e) => <li key={`${e.row}-${e.reason}`}>Row {e.row}: {e.reason}</li>)}</ul>
          )}
        </div>
      )}
    </div>
  );
}
