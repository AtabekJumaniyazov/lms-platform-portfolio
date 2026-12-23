# Lessons

One line per mistake that was corrected or gotcha that was found, plus the rule
that prevents it next time. Newest first.

- 2026-12-23 — Cards on the teacher and admin home pages were wider than a phone screen: a grid without a phone column takes the width of its longest text → Rule: every responsive grid sets grid-cols-1 (src/lib/phone-grid.test.ts checks it), and each release is opened at 360 and 390 px to look for sideways scroll.
- 2026-12-23 — The assistant told the owner that he had posted the comment on issue #4 himself; the assistant had posted it five minutes earlier → Rule: before saying who did something, read today's journal and git log.
- 2026-12-23 — A data script failed on an old attendance row because the earlier count query had errored and was not rerun → Rule: rerun a failed check before writing data; keep every production data change in one transaction so a failure leaves nothing behind.
- 2026-12-22 — A real student name was used as sample data in a unit test and reached the public copy; the earlier check missed it → Rule: tests use invented names only, and before every public push all files are compared with the live user list.
- 2026-12-21 — Supabase CAPTCHA was switched on before the site code that sends the token was deployed; every login failed (captcha_failed) → Rule: switch a provider-side check on only after the client code is live and verified on the production URL; give the owner the steps one at a time, waiting for each to be confirmed.
- 2026-12-19 — Independent review: the login lockout lives only in our server action, so password guessing straight against the Supabase Auth API skips it → Rule: every limit must sit where the attacker cannot go around it (Auth hook / CAPTCHA, RLS), not only in our app code.
- 2026-12-19 — A realistic fake Telegram token in a test was flagged by the secret-scan hook → Rule: build fake secrets from parts in tests, never write a real-looking key literally.
- 2026-12-16 — Vercel Hobby keeps runtime logs for 1 hour only; the next day there was nothing to read → Rule: during an exam, watch Vercel Logs live and write what you see into lessons.md the same day.
- 2026-12-15 — Reloading the quiz page fired visibilitychange "hidden" and locked the attempt → Rule: ignore hide events within 1.5 s after pagehide/beforeunload; test proctoring with reload, close and right click before an exam.
- 2026-12-15 — "Reset time" changed the assignment due date but not attempts already started → Rule: any change to exam time must also update in-progress attempts; cover it with a pgTAP test.
- 2026-12-15 — 24 students at once timed out the site: functions in hkg1, DB in Frankfurt, SQL functions re-planned every call → Rule: keep functions in the DB's region; write hot read functions in plpgsql; start a whole class in two groups.
- 2026-12-15 — A plpgsql function returning columns with the same names as table columns raised "ambiguous column" → Rule: add `#variable_conflict use_column` or qualify every column.
- 2026-12-14 — Section detection in the exam importer split on the word "yo'nalish" inside answer options → Rule: match headings only on short bold lines; check the parsed question count against the paper.
- 2026-12-14 — Exam images in public/ could be opened before the exam → Rule: exam assets are served through a route that checks can_view_assignment.
- 2026-12-12 — The platform name cache stored a database error as the name → Rule: never cache an error result.
- 2026-12-12 — Local Postgres for pgTAP stops between sessions → Rule: run `pg_ctlcluster 16 main start` before the database tests.
