# Decisions

Decisions someone could question later. Newest first. Never edit an old entry;
add a new one that supersedes it.

Entries dated before 2026-12-19 are retrospective: they were made in chat while
building and written down when the template workflow was adopted.

## 2026-12-23 — Own navigation instead of CodeXr UI components
Why: the owner pointed to codexrui.com. Its components are a paid product and its licence (codexrui.com/license, checked 2026-12-23) forbids publishing the source, public GitHub repositories included; our portfolio copy is public and nothing was bought. The ideas (floating panel, bottom bar, sliding tabs, command search) are common patterns, so they were written from scratch in the "Xorazm" design system, without a new dependency.
Rejected: buying the components now (their code could never reach the public copy); imitating one of their designs closely.
Revisit when: the owner buys a licence; then that code may live only in the private repo.

## 2026-12-23 — Navigation hides while a quiz is open
Why: the new phone bar sits where the thumb rests; one accidental tap would take a student out of the test. The bar and the search hide in every quiz, the side panel and its toggle too in a protected one. The page's own "back" link stays.
Rejected: a "leave the page?" dialog (one more window during a protected exam); leaving the bar visible.
Revisit when: students report that they cannot find the way out of a practice quiz.

## 2026-12-23 — Reviewers get demo logins in a separate demo center with invented data
Why: the site has no open registration, so without a login a reviewer sees only the login page; the demo center had no course at all. It now has 3 lessons, 1 coding task, a 5-question quiz, results of 5 invented students, a timetable and attendance.
Rejected: a login in the real school center (shows real students); a public demo password in the README (anyone could change the data).
Revisit when: the review is over; then change the demo passwords.

## 2026-12-22 — The public copy carries the full commit history, cleaned
Why: the intensive's guide grades commits, and the copy showed 5 commits instead of more than 100. Exam papers, answer keys, exam images, generators, hidden arena tests, the group unlock code and one real student name were removed from every commit with git filter-repo; every object was then scanned for user names, issued passwords and keys before the push. This changes how the copy in the 2026-12-21 clean start was made; the separate public repo stays.
Rejected: opening the original repo (its history holds exam answers); keeping the short history (hides the process).
Revisit when: new exam material is committed to the private repo, before the next sync.

## 2026-12-22 — Submission uses a separate public copy (supersedes "Repo stays private; not submitted", 2026-12-19)
Why: SUBMISSION.md asks for a public repo, and the owner submits this project. lms-platform-portfolio holds the code, migrations, tests, docs and ai-log without exam papers, answer keys, hidden arena tests and the real unlock code; its history starts on 2026-12-21, so nothing private is left in old commits. The full history (90+ commits) stays in the private repo; CHANGELOG lists every release.
Rejected: making the main repo public (answers would leak before exams); rewriting the main repo's history (breaks the production deploy link and the tags).
Revisit when: reviewers ask for the full commit history (then give them read access to the private repo).

## 2026-12-22 — RLS permission helpers rewritten in plpgsql
Why: 15 helpers (my_role, my_student_course_ids, ...) run inside every RLS policy; as SQL functions they were planned again in every query. Local copy with 155 users: all queries of the student home page 24.0 -> 5.4 ms; 30 clients at once 425 -> 103 ms, 70 -> 292 pages/s. Access is unchanged: 921 pgTAP tests pass, and what 157 users see in 19 tables is byte-identical before and after.
Rejected: a paid Supabase plan first (hides the cause and costs ~$25/month); caching pages in Next.js (per-student data, risk of showing one student's data to another).
Revisit when: Supabase moves to a Postgres version that caches plans of SQL functions, or a helper changes (keep it plpgsql).

## 2026-12-21 — Only course editors control exams (open, close, hide)
Why: owner chose option A. Before, any teacher of any group attached to a course could open or close the exam for every group (independent review, item 5). The owner keeps control of all his courses (checked: can_edit_course is true for all 17).
Rejected: super admin only (the owner's teacher account would lose control); keeping it open to every group teacher.
Revisit when: courses get several co-teachers who each run their own group's exam.

## 2026-12-21 — Override: AI drafts PORTFOLIO.md sections 5–7 from the project records
Why: the owner asked ("o'zing yozib ber") for the reflection sections; AGENTS.md says not to write them, and the owner's explicit instruction wins. The draft uses only facts from docs/lessons.md, ai-log and CHANGELOG, and is marked as an AI draft for the owner to edit.
Rejected: refusing (the owner said he does not remember the details of 15.12); writing without a mark (would present AI text as the owner's own reflection).
Revisit when: the owner rewrites the sections in his own words (then remove the draft mark).

## 2026-12-21 — Split classes share a class_label instead of turning the teacher clash check off
Why: the owner teaches both halves of 11-A, 9-B and the Robotics classes at the same time in rooms 302 and 221/302/1 ("Ikkalasi ham meniki"). A shared label keeps every other clash check (room, group, other classes) working.
Rejected: switching off teacher clashes for the owner (would hide real mistakes); one group per class (attendance and grades per half would be lost).
Revisit when: a half gets its own teacher (then clear the label for that pair).

## 2026-12-21 — Wrong unlock codes count per student, not per attempt
Why: the review showed a student could try 5 codes on a quiz and 5 more in the arena; one counter per student closes that. A correct code clears it.
Rejected: one-time codes (teachers type the code in front of the class; one code per lesson is enough work already).
Revisit when: codes leak in practice — then rotate the code per exam.

## 2026-12-21 — Cloudflare Turnstile CAPTCHA, checked by Supabase Auth itself
Why: the independent review (2026-12-19) showed the login lockout runs only in our server action; anyone can guess passwords against the Supabase Auth API with the public key. With CAPTCHA on in Supabase, every password sign-in needs a fresh Turnstile token, so the direct route is closed. Owner approved ("ha", 2026-12-21).
Rejected: hCaptcha (puzzles slow down a class of 24 logging in at once); Password Verification Attempt hook (not on the free plan); our own lockout only (bypassable).
Revisit when: Supabase offers per-user lockout on the free plan, or students on school PCs often fail the check.

## 2026-12-19 — Adopt the template_lms workflow on a live project
Why: owner asked for it ("shu shablon shaklida bo'lsin hammasi"); the project had 38 commits, no versions, no tags and no written docs outside the README.
Rejected: starting a new repo from the template (would lose the git history and the Vercel link); copying only the hooks (would skip the docs the workflow depends on).
Revisit when: the template gets a new version, or a rule clashes with production work (record the override here).

## 2026-12-19 — Pushing to master is allowed after the owner approves each push
Why: AGENTS.md says "never push or deploy unasked"; in this project a push to master is a production deploy to real students, so every push is asked for first.
Rejected: pushing automatically after every stage, as was done before 2026-12-19.
Revisit when: a staging environment exists (then pushes to staging need no approval).

## 2026-12-19 — Repo stays private; not submitted as a public portfolio repo
Why: it holds exam papers (Original BSB/ChSB), answer keys and seed data for real students. SUBMISSION.md asks for a public repo, so this needs the owner's decision (OPEN_QUESTIONS #5).
Rejected: making the repo public as it is.
Revisit when: the owner decides how to submit (e.g. a public copy without seeds and exam content).

## 2026-12-16 — Proctoring locks only on real departures
Why: on 2026-12-15, 22 of 24 attempts in the 9-B exam locked because a page reload fired "hidden" and a right click counted as a violation.
Rejected: turning proctoring off (exams need it); locking on any blur (too many false locks on school PCs).
Revisit when: students find a way to leave the page that is not caught, or false locks come back.

## 2026-12-16 — Extending an exam also extends started attempts
Why: "reset time" to 600 minutes did not help students whose attempt deadline was set at start; the teacher had no way to give them more time.
Rejected: a separate per-attempt extension button (more UI for a rare case).
Revisit when: teachers need to extend time for one student only.

## 2026-12-15 — Vercel functions in fra1 (Frankfurt)
Why: the database is in eu-central-1 (Frankfurt); functions in hkg1 added ~200 ms per query and the 15.12 exam timed out under 24 students.
Rejected: keeping the default region; moving the database (needs a new project and a data migration).
Revisit when: the database moves, or most users are served better by another region.

## 2026-12-15 — Hot read functions written in plpgsql
Why: SQL functions were re-planned on every call (~200 ms planning on the nano database); as plpgsql the plan is cached and a repeat call dropped from 0.9 s to 0.18 s.
Rejected: upgrading the Supabase compute first (costs money; the fix was free).
Revisit when: Supabase compute is upgraded or the functions need to be inlined into bigger queries.

## 2026-12-15 — Word export built with the docx library on the server
Why: teachers print one page per student; the docx package (v9) builds .docx in a route handler without a headless browser.
Rejected: PDF via a headless browser (too heavy for Vercel Hobby functions); Google Docs (needs each teacher's account).
Revisit when: teachers ask for PDF only.

## 2026-12-14 — Exams are opened and closed by the teacher, not by a fixed schedule
Why: owner's words: "uni o'zim ochaman, o'chiraman". Original variants must stay hidden until the exam starts, including their images.
Rejected: publishing with an opens_at date only (exam days move; images would leak through the public folder).
Revisit when: the school wants exams to open on a timetable without a teacher.

## 2026-12-14 — Assessment weights: formative 10, BSB 50, ChSB 40
Why: the school's grading rules for the quarter as given by the owner.
Rejected: free weights per course.
Revisit when: the school changes its grading rules.

## 2026-12-13 — onlinecompiler.io instead of a self-hosted Judge0
Why: a self-hosted Judge0 needs an always-on school computer and a tunnel; onlinecompiler.io speaks the Judge0 API, so the code did not change. Usage is counted in private.judge_usage.
Rejected: self-hosted Judge0 on a school PC (docs/judge0-setup.md keeps the steps); Judge0 RapidAPI (paid per call).
Revisit when: the free quota runs out or the service is unreliable during contests.

## 2026-12-13 — Nightly backup with GitHub Actions pg_dump
Why: the Supabase free plan has no automatic backups; artifacts are kept 30 days in a private repo.
Rejected: Supabase paid plan backups (cost); manual exports (people forget).
Revisit when: the project moves to a paid Supabase plan.

## 2026-12-07 — Login with username, stored as username@lms.local
Why: students have no email addresses; teachers hand out logins on paper. Supabase Auth needs an email, so a fixed fake domain is used.
Rejected: email login; phone OTP (SMS costs money and many students have no phone).
Revisit when: real emails are needed (e.g. password reset by email).

## 2026-12-07 — No open registration; accounts are created by admins
Why: owner's rule. The platform holds a school's students; strangers must not get in.
Rejected: invite links (can be forwarded).
Revisit when: never without the owner.

## 2026-12-07 — Every permission check on the server (RLS + RPC + server actions)
Why: owner's rule; the browser can be changed by the user, the database cannot.
Rejected: checks in React components only.
Revisit when: never.

## 2026-12-07 — Stack: Next.js + Supabase + Vercel
Why: one TypeScript codebase, Postgres with row-level security, auth and storage in one free service, deploy on every push. Free tiers cover one school.
Rejected: Django + PostgreSQL on a VPS (server to maintain, no free hosting); Firebase (no SQL, weaker reports and RLS).
Revisit when: the platform serves many centers and the free tiers are not enough.
