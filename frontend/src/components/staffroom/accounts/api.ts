/* The four writes Accounts makes, the same endpoints and bodies the old console sent
   (aurora/screens/AdminProvisioning.tsx). require_admin guards every one on the server.
   Plain fetch, not useMutation: a temporary password in the response must never pass through
   React Query, whose admin cache is persisted. Each call resolves, never throws: a network
   failure is status 0, and every failure carries words to show. */
import { serverWords, type AddRole } from "../accountsView";

export type Outcome<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

async function call<T>(url: string, init: RequestInit, fallback: string): Promise<Outcome<T>> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "include", ...init });
  } catch {
    return { ok: false, status: 0, message: "Couldn't reach the server." };
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, status: res.status, message: serverWords(res.status, body, fallback) };
  // Every answer here is JSON, so none means the connection dropped partway. An import starts
  // answering before it is done, and an empty result would read as "Nothing was added".
  if (body === null) return { ok: false, status: 0, message: "The connection dropped before the result came back." };
  return { ok: true, data: body as T };
}

const JSON_HEADERS = { "Content-Type": "application/json" };

/** POST /api/admin/promote. The server refuses your own role and the last admin (409). */
export function promote(email: string, newRole: "trainer" | "admin") {
  return call<{ ok?: boolean }>("/api/admin/promote", {
    method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ email, new_role: newRole }),
  }, "Try again.");
}

/** DELETE /api/admin/approved/{email}: a student's sign-in goes; their records stay. */
export function removeStudent(email: string) {
  return call<{ ok?: boolean }>(`/api/admin/approved/${encodeURIComponent(email)}`, { method: "DELETE" }, "Try again.");
}

export interface AddResult { ok?: boolean; email_sent?: boolean; email_error?: string; password?: string }

/** POST /api/admin/approved. The server refuses an address that has any account (409). */
export function addOne(p: { email: string; name: string; role: AddRole }) {
  return call<AddResult>("/api/admin/approved", {
    method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ email: p.email, full_name: p.name, role: p.role }),
  }, "The account wasn't added. Try again.");
}

/** One new account from an import. `password` comes back only when its welcome email failed:
    one that went is already in the student's inbox. */
export interface CsvCredential { full_name: string; email: string; password?: string; email_sent?: boolean; email_error?: string }
export interface ImportResult {
  imported?: number; skipped?: number;
  errors?: { row: number; reason: string }[];
  credentials?: CsvCredential[];
}

/** POST /api/admin/upload-csv with the file exactly as chosen. */
export function importCsv(file: File) {
  const form = new FormData();
  form.append("file", file);
  return call<ImportResult>("/api/admin/upload-csv", { method: "POST", body: form }, "The import failed.");
}
