# I&I: the open house version

A copy of the live app that I can change for the open house without touching the live one.
It was cut from `main` at `fa2f988` on 2026-12-30.

**Rules**

- Changes ship to `i-and-i` only, never to `main`. Render deploys only `main`, so nothing
  here reaches SNEC's students.
- It must never run on the live database. Both database clients refuse it
  (`refuse_live_database` in `tools/shared/config.py`).
- Fixes made on `main` don't arrive here by themselves.

**What is different from the live app**

- It runs on one laptop, from `Start EyeBot Open House.cmd`, and refuses the live database.
- Everyone in it is made up. Each start puts them back to the beginning
  (`tools/demo/setup_i_and_i.py`).
- The made-up students are held in the laptop's memory, by a small stand-in for Supabase that
  answers only what the app asks (`tools/demo/database.py`). A request it can't answer is refused
  and printed in the window, so look there if a change needs a new kind of query.
- A virtual patient station happens in a lit clinic: the patient sits in the exam chair, answers
  with a moving mouth and a feeling, and the room does what the student's hands do. No sound.
  It is in `frontend/src/aurora/clinic/`; the rules are in `docs/design-locks.md`, "The daylight
  clinic".
- There is a 3-minute guest game at `/visit`: pick a patient, five steps, Next guest. It saves
  nothing and needs no sign-in; signed in, with a Gemini key, the patient answers for real. It is
  in `frontend/src/aurora/visit/`; the rules are in `docs/design-locks.md`, "Hands on". The
  Virtual Patients page links to it.
- No station is locked. The start script sets `OPEN_ALL_STATIONS`; without it the usual unlocking
  applies.
- Sign-in allows 60 tries a minute instead of 5, because every laptop at the booth looks like
  the same one to the server. The start script sets it (`LOGIN_RATE_LIMIT`).

**Setting it up, once**

1. `python -m tools.demo.setup_i_and_i content <data.sql>` takes the stations' checklists from a
   database backup, and nothing else from it.
2. Fill in `.env`: a password for the demo accounts, and a Gemini key. Without a Gemini key the
   tutor and patients give canned replies.

**If it ever needs a real database** (to put it on the web, for example)

1. Make a new Supabase project. The free plan allows two for each person.
2. `python -m tools.demo.setup_i_and_i schema`, then paste `.tmp/demo/schema.sql` into the new
   project's SQL editor and run it. It ends by giving the secret key its permissions, which new
   Supabase projects no longer do by themselves.
3. Put the project's address and secret key in `.env`. The laptop's own copy is then not used.

**On the day**

- Double-click `Start EyeBot Open House.cmd` on the main laptop and leave its window open.
  Closing the window stops EyeBot for everyone.
- The other laptops need nothing installed. They open the address the window shows, on the same
  Wi-Fi or phone hotspot. School Wi-Fi often stops laptops from seeing each other; a hotspot
  usually doesn't.
- For visitors with a few minutes, open the same address with `/visit` on the end. It goes back to
  the start by itself when somebody walks away.
- Sign in as `guest1@example.com` to `guest8@example.com`, one for each laptop, so two visitors
  never share a student. `student@example.com` has the fullest history and
  `staff@example.com` opens the staff console. They all use the password in `.env`.
- To start fresh, close the window and double-click it again.
