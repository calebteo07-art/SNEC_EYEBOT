# I&I: the open house version

A copy of the live app that I can change for the open house without touching the live one.
It was cut from `main` at `fa2f988` on 2026-12-30.

**Rules**

- Changes ship to `i-and-i` only, never to `main`. Render deploys only `main`, so nothing
  here reaches SNEC's students.
- It must never run on the live database. Both database clients refuse it
  (`refuse_live_database` in `tools/shared/config.py`), so it needs its own Supabase project.
- Fixes made on `main` don't arrive here by themselves.

**What is different from the live app**

- It runs on one laptop, from `Start EyeBot Open House.cmd`, and refuses the live database.
- Everyone in it is made up. Each start puts them back to the beginning
  (`tools/demo/setup_i_and_i.py`).
- Sign-in allows 60 tries a minute instead of 5, because every laptop at the booth looks like
  the same one to the server. The start script sets it (`LOGIN_RATE_LIMIT`).

**Setting it up, once**

1. Make a new, free Supabase project for the demo.
2. `python -m tools.demo.setup_i_and_i schema`, then paste `.tmp/demo/schema.sql` into the new
   project's SQL editor and run it.
   It ends by giving the secret key its permissions, which new Supabase projects no longer do
   by themselves.
3. `python -m tools.demo.setup_i_and_i content <data.sql>` takes the stations' checklists from a
   database backup, and nothing else from it.
4. Fill in `.env`: the new project's address and secret key, a Gemini key, and a password for the
   demo accounts. Without a Gemini key the tutor and patients give canned replies.

**On the day**

- Double-click `Start EyeBot Open House.cmd` on the main laptop and leave its window open.
  Closing the window stops EyeBot for everyone.
- The other laptops need nothing installed. They open the address the window shows, on the same
  Wi-Fi or phone hotspot. School Wi-Fi often stops laptops from seeing each other; a hotspot
  usually doesn't.
- Sign in as `guest1@example.com` to `guest8@example.com`, one for each laptop, so two visitors
  never share a student. `student@example.com` has the fullest history and
  `staff@example.com` opens the staff console. They all use the password in `.env`.
- To start fresh, close the window and double-click it again.
