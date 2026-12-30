# I&I: the open house version

A copy of the live app that I can change for the open house without touching the live one.
It was cut from `main` at `fa2f988` on 2026-12-30.

**Rules**

- Changes ship to `i-and-i` only, never to `main`. Render deploys only `main`, so nothing
  here reaches SNEC's students.
- It must never run on the live database. Before anyone opens it, it needs its own.
- Fixes made on `main` don't arrive here by themselves.

**What is different from the live app**

- Nothing yet. Only the rules for working on this branch have changed.
