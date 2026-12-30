"""The open house laptop's own database: the made-up students live here, in memory.

It answers the few kinds of request the app sends to Supabase, over the same kind of address, so
the app runs unchanged. Nothing is saved to disk: every start fills it again
(``tools.demo.setup_i_and_i``). Anything it can't answer is refused and printed, never guessed.

    python -m tools.demo.database <port>      # the start script does this
"""
import json
import os
import re
import sys
import threading
import uuid
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import NamedTuple
from urllib.parse import parse_qsl, urlsplit

REFERENCE = Path(__file__).resolve().parents[1] / "db" / "SCHEMA-REFERENCE.md"

# Defaults the reference shows as blank. A test holds them to the migrations.
UNSHOWN_DEFAULTS = {
    "approved_students": {"full_name": "", "role": "", "added_by": ""},
    "audit_events": {"target": "", "detail": ""},
    "chat_sessions": {"topic": "", "summary": "", "model": ""},
    "student_consent": {"student_name": "", "pdpa_version": ""},
    "student_profiles": {"role": "", "weak_topics": [], "missed_findings": [], "retention_scores": {},
                         "supervisor_note": "", "checkin_history": []},
    "supervisors": {"supervisor_id": ""},
}
# Unique columns besides the primary keys.
UNIQUE = {"student_consent": ["email"], "documents": ["filename"], "checklists": ["document_id"]}


class Column(NamedTuple):
    type: str
    required: bool
    default: str
    key: bool


class Refused(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code = status, code


def _read_tables() -> dict[str, dict[str, Column]]:
    out: dict[str, dict[str, Column]] = {}
    table = ""
    for line in REFERENCE.read_text(encoding="utf-8").splitlines():
        if m := re.match(r"^## (\w+)$", line):
            table = m[1]
        elif m := re.match(r"^\| `(\w+)` \|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|", line):
            kind, required, default, notes = (x.strip() for x in m.groups()[1:])
            out.setdefault(table, {})[m[1]] = Column(kind, required == "yes", default, "**PK**" in notes)
    return out


TABLES = _read_tables()


def _clean(kind: str, value):
    """The value as Postgres would store it, so that what is saved and what is asked for compare."""
    if value is None or kind == "jsonb":
        return value
    try:
        if kind == "timestamp with time zone":
            if value in ("now", "now()"):
                return datetime.now(timezone.utc).isoformat()
            t = datetime.fromisoformat(value)
            return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat()
        if kind == "date":
            return date.today().isoformat() if value == "CURRENT_DATE" else date.fromisoformat(value[:10]).isoformat()
        if kind == "uuid":
            return str(uuid.UUID(value))
        if kind == "boolean":
            return {"true": True, "false": False}[str(value).lower()]
        if kind in ("int32", "int64"):
            if float(value) != int(value):
                raise ValueError
            return int(value)
        if kind == "double precision":
            return float(value)
    except (ValueError, KeyError, TypeError, AttributeError):
        raise Refused(400, "22P02", f'invalid input syntax for type {kind}: "{value}"') from None
    return value if isinstance(value, str) else json.dumps(value)


def _default(table: str, name: str, col: Column):
    if name in UNSHOWN_DEFAULTS.get(table, {}):
        return json.loads(json.dumps(UNSHOWN_DEFAULTS[table][name]))  # a copy: rows never share a list
    if col.default == "gen_random_uuid()":
        return str(uuid.uuid4())
    return _clean(col.type, col.default) if col.default else None


def _like(pattern: str) -> re.Pattern:
    return re.compile("".join({"%": ".*", "*": ".*", "_": "."}.get(c, re.escape(c)) for c in pattern), re.I | re.S)


def _test(kind: str, asked: str):
    """`eq.5` and the like, as a function of a row's value."""
    op, _, text = asked.partition(".")
    if op == "in":
        names = [re.sub(r"\\(.)", r"\1", q) if q else plain
                 for q, plain in re.findall(r'"((?:[^"\\]|\\.)*)"|([^,"]+)', text[1:-1])]
        wanted = {_clean(kind, n) for n in names}
        return lambda v: v in wanted
    if op == "ilike":
        pattern = _like(text)
        return lambda v: v is not None and bool(pattern.fullmatch(v))
    if op not in ("eq", "gte", "lte"):
        raise Refused(400, "PGRST100", f"the open house database can't do {asked!r}")
    want = _clean(kind, text)
    return {"eq": lambda v: v == want,
            "gte": lambda v: v is not None and v >= want,
            "lte": lambda v: v is not None and v <= want}[op]


class Database:
    def __init__(self) -> None:
        self.rows: dict[str, list[dict]] = {t: [] for t in TABLES}
        self.last_id = 0

    def _column(self, table: str, name: str) -> Column:
        if name not in TABLES[table]:
            raise Refused(400, "42703", f"column {table}.{name} does not exist")
        return TABLES[table][name]

    def _matching(self, table: str, filters: list[tuple[str, str]]) -> list[dict]:
        tests = [(c, _test(self._column(table, c).type, asked)) for c, asked in filters]
        return [r for r in self.rows[table] if all(t(r[c]) for c, t in tests)]

    def read(self, table: str, asked: dict[str, str], filters: list[tuple[str, str]]) -> list[dict]:
        rows = self._matching(table, filters)
        for part in reversed([p for p in asked.get("order", "").split(",") if p]):
            name, *how = part.split(".")
            self._column(table, name)
            down = "desc" in how
            empty = [r for r in rows if r[name] is None]
            full = sorted((r for r in rows if r[name] is not None), key=lambda r: r[name], reverse=down)
            # Postgres puts empty values last, and first when the order is reversed.
            rows = empty + full if ("nullsfirst" in how or (down and "nullslast" not in how)) else full + empty
        start = int(asked.get("offset", 0))
        rows = rows[start:start + int(asked["limit"])] if "limit" in asked else rows[start:]
        names = [n.strip() for n in asked.get("select", "*").split(",")]
        if "*" in names:
            return rows
        for n in names:
            self._column(table, n)
        return [{n: r[n] for n in names} for r in rows]

    def _check(self, table: str, row: dict, others: list[dict]) -> None:
        for name, col in TABLES[table].items():
            if col.required and row[name] is None:
                raise Refused(400, "23502", f'null value in column "{name}" of relation "{table}"')
        keys = [[n for n, c in TABLES[table].items() if c.key], *([u] for u in UNIQUE.get(table, []))]
        for key in keys:
            if any(all(o[n] == row[n] for n in key) for o in others):
                raise Refused(409, "23505", f"duplicate key value in {table}: {', '.join(key)}")

    def _values(self, table: str, given: dict) -> dict:
        for name in given:
            if name not in TABLES[table]:
                raise Refused(400, "PGRST204", f"Could not find the '{name}' column of '{table}'")
        return {n: _clean(TABLES[table][n].type, v) for n, v in given.items()}

    def write(self, table: str, given: list[dict], on_conflict: str, again: str) -> list[dict]:
        """Insert. `again` says what happens to a row that is already there: "merge", "ignore" or ""."""
        names = {n for g in given for n in g}
        key = on_conflict.split(",") if on_conflict else [n for n, c in TABLES[table].items() if c.key]
        after, out = list(self.rows[table]), []
        for g in given:
            values = self._values(table, {n: g.get(n) for n in names})
            at = next((i for i, r in enumerate(after) if all(n in values and r[n] == values[n] for n in key)), None)
            if at is not None and again == "ignore":
                continue
            if at is not None and again == "merge":
                row = {**after[at], **values}
                self._check(table, row, after[:at] + after[at + 1:])
                after[at] = row
            else:
                row = {n: values[n] if n in values else _default(table, n, c) for n, c in TABLES[table].items()}
                if row.get("id", "") is None and TABLES[table]["id"].type == "int64":
                    self.last_id += 1
                    row["id"] = self.last_id
                self._check(table, row, after)
                after.append(row)
            out.append(row)
        self.rows[table] = after  # all of them, or none
        return out

    def change(self, table: str, given: dict, filters: list[tuple[str, str]]) -> list[dict]:
        values, hit = self._values(table, given), self._matching(table, filters)
        if not filters:
            raise Refused(400, "21000", "UPDATE requires a WHERE clause")
        chosen = {id(r) for r in hit}
        after = [{**r, **values} if id(r) in chosen else r for r in self.rows[table]]
        out = [r for r, old in zip(after, self.rows[table], strict=True) if id(old) in chosen]
        for r in out:
            self._check(table, r, [o for o in after if o is not r])
        self.rows[table] = after
        return out

    def remove(self, table: str, filters: list[tuple[str, str]]) -> list[dict]:
        if not filters:
            raise Refused(400, "21000", "DELETE requires a WHERE clause")
        hit = self._matching(table, filters)
        gone = {id(r) for r in hit}
        self.rows[table] = [r for r in self.rows[table] if id(r) not in gone]
        return hit


_NOT_FILTERS = {"select", "order", "limit", "offset", "on_conflict", "columns"}


def serve(port: int, key: str) -> ThreadingHTTPServer:
    """The database's web address. This laptop only, and only for whoever holds `key`."""
    data, lock = Database(), threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_) -> None:
            pass

        def _answer(self, body: bytes) -> tuple[int, object]:
            url = urlsplit(self.path)
            if url.path == "/":
                return 200, "ready"
            if self.headers.get("apikey") != key:
                raise Refused(401, "401", "not the open house app")
            root, _, table = url.path.rpartition("/")
            if root != "/rest/v1" or table not in TABLES:
                raise Refused(404, "PGRST205", f"Could not find '{url.path}'")
            query = parse_qsl(url.query, keep_blank_values=True)
            asked, filters = dict(query), [(k, v) for k, v in query if k not in _NOT_FILTERS]
            if self.command == "GET":
                return 200, data.read(table, asked, filters)
            if self.command == "DELETE":
                return 200, data.remove(table, filters)
            given = json.loads(body)
            if self.command == "PATCH":
                return 200, data.change(table, given, filters)
            again = re.search(r"resolution=(merge|ignore)-duplicates", self.headers.get("Prefer", ""))
            return 201, data.write(table, given if isinstance(given, list) else [given],
                                   asked.get("on_conflict", ""), again[1] if again else "")

        def _go(self) -> None:
            # Before the lock: a request still arriving must not hold up everyone else's.
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            with lock:
                try:
                    status, out = self._answer(body)
                except Refused as e:
                    status, out = e.status, {"code": e.code, "message": str(e), "details": None, "hint": None}
                except Exception as e:  # noqa: BLE001 - one bad request must not stop the booth
                    status, out = 500, {"code": "XX000", "message": repr(e), "details": None, "hint": None}
                sent = json.dumps(out).encode()
            if status >= 400 and status != 409:  # the app expects 409: it means "already there"
                print(f"Demo database refused {self.command} {urlsplit(self.path).path}: {out['message']}", file=sys.stderr, flush=True)
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(sent)))
            # One write for the headers and the body: two make Windows wait between them.
            self._headers_buffer.append(b"\r\n" + sent)
            self.flush_headers()

        do_GET = do_POST = do_PATCH = do_DELETE = _go

    class Server(ThreadingHTTPServer):
        daemon_threads = True
        request_queue_size = 64

        def handle_error(self, request, client_address) -> None:
            if not isinstance(sys.exception(), ConnectionError):  # the other end hanging up is normal
                super().handle_error(request, client_address)

    return Server(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    serve(int(sys.argv[1]), os.environ["SUPABASE_SERVICE_ROLE_KEY"]).serve_forever()
