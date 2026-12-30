#!/usr/bin/env python3
"""Fill the open house version's own database: the stations' checklists and made-up students.

    python -m tools.demo.setup_i_and_i content <data.sql>   # once: take the checklists from a backup
    python -m tools.demo.setup_i_and_i schema               # only for a Supabase project: its tables, as one file
    python -m tools.demo.setup_i_and_i                      # every start: put the demo back to its beginning

Everybody here is invented and has an @example.com address. The last command clears only their
rows, by id, before writing them again, and the client refuses the live database
(``tools.shared.config.refuse_live_database``).

The checklists are SNEC's teaching content, so they stay in ``.tmp/`` and are never committed.
"""
import json
import os
import random
import re
import sys
import uuid
from datetime import date, datetime, time, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.avatar.parts import PORTRAIT_TILES, validate_config  # noqa: E402
from tools.flashcards.flashcard_sets import FLASHCARD_TOPICS  # noqa: E402
from tools.shared.auth import hash_password  # noqa: E402
from tools.shared.clock import SGT, app_today  # noqa: E402
from tools.shared.identity import PDPA_VERSION  # noqa: E402

DEMO_DIR = ROOT / ".tmp" / "demo"
CONTENT_FILE = DEMO_DIR / "content.json"
SCHEMA_FILE = DEMO_DIR / "schema.sql"

VISITOR = "student@example.com"
STAFF = "staff@example.com"
GUESTS = 8  # guest1@example.com and on, one for each laptop, so two visitors never share a student

# email, name, course, League rung, ability out of 100, Lumens this week, weekdays in a row, look
PEOPLE = [
    (VISITOR, "Nadia Rahman", "OA", 2, 74, 1480, 9, "topper/sprout"),
    ("aisha@example.com", "Aisha Yusof", "OA", 2, 91, 2360, 21, "topper/crown"),
    ("daniel@example.com", "Daniel Ong", "OT", 2, 86, 2110, 14, "accessory/headphones"),
    ("priya@example.com", "Priya Nair", "OT", 2, 83, 1890, 12, "eyeShape/starry"),
    ("meixin@example.com", "Mei Xin Chua", "PSA", 2, 78, 1620, 10, "topper/bow"),
    ("marcus@example.com", "Marcus Tay", "OA", 2, 72, 1390, 6, "outfit/hoodie"),
    ("junhao@example.com", "Jun Hao Lim", "OT", 2, 69, 1120, 4, "topper/cap"),
    ("siti@example.com", "Siti Hajar", "PSA", 2, 66, 870, 3, "topper/flower"),
    ("ravi@example.com", "Ravi Kumar", "OA", 3, 88, 2540, 18, "outfit/superSuit"),
    ("grace@example.com", "Grace Lee", "PSA", 3, 80, 1930, 11, "topper/halo"),
    ("weiming@example.com", "Wei Ming Goh", "OT", 1, 55, 420, 0, "eyeShape/sleepy"),
    ("farah@example.com", "Farah Ismail", "PSA", 1, 48, 260, 0, "accessory/umbrella"),
]
GUEST_LOOKS = ["topper/propeller", "outfit/astronaut", "eyeShape/heart", "accessory/balloon",
               "topper/catEars", "outfit/labcoat", "eyeShape/rainbow", "accessory/bobaTea"]
PEOPLE += [(f"guest{n}@example.com", f"Guest {n}", "OA", 2, 70, 1000 + 40 * n, 4, GUEST_LOOKS[n - 1])
           for n in range(1, GUESTS + 1)]
STAFF_NAME = "Open House Trainer"

# Children first, so nothing is left pointing at a row that has gone.
CLEAR_BY_ID = ["flashcard_attempts", "flashcard_deck_progress", "flashcards", "chat_sessions",
               "case_progress", "league_week", "student_profiles", "student_consent"]


def person_id(email: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"eyebot-i-and-i:{email}"))


def demo_ids() -> list[str]:
    return [person_id(p[0]) for p in PEOPLE] + [person_id(STAFF)]


def _weekdays_before(day: date, n: int) -> list[date]:
    out: list[date] = []
    while len(out) < n:
        day -= timedelta(days=1)
        if day.weekday() < 5:
            out.append(day)
    return out


def _stations(course: str) -> list[str]:
    files = sorted((ROOT / "cases").glob(f"case_{course.lower()}_*.json"))
    return [json.loads(f.read_text(encoding="utf-8"))["case_id"] for f in files]


def _at(rng: random.Random, day: date) -> str:
    return datetime.combine(day, time(rng.randint(8, 20), rng.randint(0, 59)), SGT).isoformat()


def _score(rng: random.Random, ability: int) -> dict:
    checklist, consult, judgement = (
        max(0, min(top, round(top * (ability + rng.randint(-14, 12)) / 100))) for top in (40, 30, 30))
    total = checklist + consult + judgement
    return {"score_100": total, "total_score": round(total * 0.4), "passed": total >= 60, "safe": True,
            "checklist_coverage": checklist, "consult_technique": consult,
            "judgement_safety": judgement, "grade_scale": 2}


def people_rows(today: date, password: str) -> dict[str, list[dict]]:
    """Every row of the made-up cohort, the same each time for the same day."""
    hashed = hash_password(password)
    monday = today - timedelta(days=today.weekday())
    now = datetime.combine(today, time(0, 0), SGT).isoformat()
    rows: dict[str, list[dict]] = {t: [] for t in (
        "approved_students", "student_auth", "student_consent", "student_profiles", "supervisors",
        "case_progress", "flashcard_attempts", "chat_sessions")}

    def account(email: str, name: str) -> str:
        sid = person_id(email)
        rows["student_auth"].append({"email": email, "password_hash": hashed, "must_change": False})
        rows["student_consent"].append({"student_id": sid, "student_name": name, "email": email,
                                        "consent_date": now, "pdpa_version": PDPA_VERSION})
        return sid

    for email, name, course, division, ability, week, streak, look in PEOPLE:
        rng = random.Random(email)
        sid = account(email, name)
        rows["approved_students"].append({"email": email, "full_name": name, "role": course,
                                          "added_by": STAFF, "student_id": sid})
        # Nobody has checked in today, so the visitor can.
        came = _weekdays_before(today, streak) if streak else _weekdays_before(today, 9)[5:]
        topics = [key for key, _ in FLASHCARD_TOPICS["FOUNDATIONS"] + FLASHCARD_TOPICS["CLINICAL"]]
        studied = rng.sample(topics, 8)
        retention = {t: round(max(0.2, min(0.98, (ability + rng.randint(-22, 14)) / 100)), 3) for t in studied}
        earned = week + ability * rng.randint(60, 90)
        rows["student_profiles"].append({
            "student_id": sid, "role": course, "display_name": name,
            "weak_topics": [t for t, s in retention.items() if s < 0.6], "missed_findings": [],
            "retention_scores": retention, "session_count": 6 + ability // 5,
            "streak": streak, "best_streak": max(streak, 5 + ability // 8),
            "last_active": came[0].isoformat(), "checkin_history": sorted(d.isoformat() for d in came),
            "learning_velocity": "improving" if ability > 75 else "stable", "supervisor_note": "",
            "xp": earned - 40 * rng.randint(5, 15), "coins_earned": earned, "streak_freezes": 1,
            "xp_week": week, "xp_week_start": monday.isoformat(), "division": division,
            "avatar_config": validate_config({"portrait": look}),
        })
        days = _weekdays_before(today, 15)
        for case_id in rng.sample(_stations(course), 3 + ability // 20):
            rows["case_progress"].append({"student_id": sid, "case_id": case_id,
                                          "completed_at": _at(rng, rng.choice(days)), **_score(rng, ability)})
        for topic in studied:
            day = rng.choice(days)
            for _ in range(5):
                right = rng.random() < retention[topic]
                rows["flashcard_attempts"].append({"student_id": sid, "card_id": None, "topic_tag": topic,
                                                   "correct": right, "score": 100 if right else 0,
                                                   "ts": _at(rng, day)})
        for topic in studied[:3]:
            rows["chat_sessions"].append({"student_id": sid, "topic": topic, "summary": "",
                                          "token_count": 0, "model": "demo", "created_at": _at(rng, rng.choice(days))})

    account(STAFF, STAFF_NAME)
    rows["supervisors"].append({"email": STAFF, "supervisor_id": person_id(STAFF), "cohort": "SNEC", "role": "admin"})
    return rows


_COPY = re.compile(r'COPY "?public"?\."?(\w+)"? \((.*)\) FROM stdin;')
_ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "v": "\v"}
_NUMBERS = {"module", "page_count", "total_steps"}


def _value(column: str, raw: str):
    if raw == "\\N":
        return None
    text = re.sub(r"\\(.)", lambda m: _ESCAPES.get(m.group(1), m.group(1)), raw)
    if column == "steps":
        return json.loads(text)
    return int(text) if column in _NUMBERS else text


def content_from_backup(path: Path) -> dict[str, list[dict]]:
    """The checklists and the documents they point to. Every other table is skipped."""
    out: dict[str, list[dict]] = {"documents": [], "checklists": []}
    table, columns = None, []
    with open(path, encoding="utf-8", newline="\n") as f:
        for line in f:
            if table is None:
                m = _COPY.match(line)
                if m and m.group(1) in out:
                    table, columns = m.group(1), [c.strip().strip('"') for c in m.group(2).split(",")]
            elif line.startswith("\\."):
                table = None
            else:
                out[table].append({c: _value(c, v) for c, v in zip(columns, line.rstrip("\n").split("\t"), strict=True)})
    return out


# Supabase projects made since 2026-05-30 give the secret key no table until it is granted one.
# Only the server's role is let in: the browser never talks to the database.
GRANTS = """-- Let the app's secret key in, and nobody else.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
"""


def write_schema() -> None:
    parts = sorted((ROOT / "tools/db/migrations").glob("0*.sql"))
    SCHEMA_FILE.parent.mkdir(parents=True, exist_ok=True)
    SCHEMA_FILE.write_text("\n\n".join([*(p.read_text(encoding="utf-8") for p in parts), GRANTS]), encoding="utf-8")


def reset(client, today: date, password: str) -> dict[str, int]:
    """Put the demo back to its beginning. Clears only the made-up people, then writes them again."""
    content = json.loads(CONTENT_FILE.read_text(encoding="utf-8"))
    for table in ("documents", "checklists"):
        client.table(table).upsert(content[table], on_conflict="id").execute()
    ids, emails = demo_ids(), [p[0] for p in PEOPLE] + [STAFF]
    for table in CLEAR_BY_ID:
        client.table(table).delete().in_("student_id", ids).execute()
    for table in ("approved_students", "supervisors", "student_auth"):
        client.table(table).delete().in_("email", emails).execute()
    rows = people_rows(today, password)
    # Profiles first: attempts point at them.
    for table in sorted(rows, key=lambda t: t != "student_profiles"):
        client.table(table).insert(rows[table]).execute()
    return {t: len(r) for t, r in {**content, **rows}.items()}


def main(argv: list[str]) -> int:
    if argv[:1] == ["content"] and len(argv) == 2:
        content = content_from_backup(Path(argv[1]))
        if not content["checklists"]:
            print("No checklists in that file.")
            return 1
        DEMO_DIR.mkdir(parents=True, exist_ok=True)
        CONTENT_FILE.write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")
        print(f"Saved {len(content['checklists'])} checklists.")
        return 0
    if argv == ["schema"]:
        write_schema()
        print(f"Wrote {SCHEMA_FILE}")
        return 0
    if argv:
        print(__doc__)
        return 2
    from tools.kb.supabase_client import get_client

    client = get_client()  # reads .env, and refuses the live database
    password = os.getenv("DEMO_PASSWORD", "").strip()
    if len(password) < 8:
        print("DEMO_PASSWORD in .env needs at least 8 characters.")
        return 1
    print("Demo ready:", reset(client, app_today(), password))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
