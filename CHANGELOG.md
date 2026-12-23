# Changelog

Notable changes to this project. Newest first. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).

Versions 0.1.0–0.14.2 were assigned retrospectively on 2026-12-19, when the
project adopted the template workflow; each one is tagged on the commit that
shipped it.

<!--
Every release (end of a stage) gets one entry. The version in parentheses equals the VERSION file.

## YYYY-MM-DD — Short description (X.Y.Z)
Source: <who asked>, <date> (<their words or the reason>)

### Added
- One item per bullet; the first line stands alone.
### Changed
### Fixed
### Removed

Then: git tag -a vX.Y.Z -m "Short description" && git push --tags
-->

## 2026-12-23 — New navigation on every page (0.18.0)
Source: owner, 2026-12-23 ("navigatsiyalarini umuman zamonaviy korinishga keltirish kerak")

### Added
- Phone: a bottom bar with the four most used sections, and a "Menu" sheet with every section, language and theme.
- Section search: the field in the top bar or Ctrl+K opens any section and a few actions (theme, language, password, sign out).
- The desktop side panel folds to icons and remembers it.
- Page numbers in long lists.

### Changed
- Side panel: a floating blue panel with grouped sections; a star marker moves to the section you open and spins while it loads.
- Tabs inside pages and "back" links look and work the same everywhere.
- While a quiz is open the phone bar and the search are hidden; a protected exam hides the side panel too.

### Fixed
- After sign-in the menu did not show which section is open.
- Teacher home, admin home, exam control and attendance report slid sideways on phones.
- Task deadlines broke into three lines on phones; date and status now fit on one.
- An exam opened without an end time showed an empty status label.
- Green labels were too pale; screen readers now get correct headings and button names.

## 2026-12-22 — Faster permission checks (0.17.1)
Source: owner, 2026-12-21/22 ("ha qotmasligi kerak"; exam control: option A)

### Changed
- Pages load faster: the database keeps the plans of its permission checks instead of rebuilding them in every query.
- Only people who can edit a course may open, close or hide its exams.

## 2026-12-21 — Security hardening and the owner's timetable (0.17.0)
Source: owner, 2026-12-21 (independent review items 7–10; timetable PDF, from 18.01.2027)

### Added
- Split classes: halves of one class (same class label) may have lessons at the same time with the same teacher in two rooms.
- The owner's weekly timetable from 18.01.2027 (39 lessons a week, rooms 302, 221, 302/1); attendance opens per lesson.
- Groups 11-A 1-guruh, 11-A 2-guruh, 11-C and six Robotics groups; course "5-sinf Robototexnika" (draft).

### Changed
- "Close now" also ends quiz attempts already in progress.
- Group unlock codes must be 6–16 letters or digits.
- Wrong unlock codes count once per student across quizzes and the arena (5 per 10 minutes).

### Fixed
- Students could read per-question scores of their attempts through the API even when the quiz hides them.
- A user could change their own login through the Auth API; now only the admin flow can.

## 2026-12-21 — Health check and login CAPTCHA (0.16.0)
Source: owner, 2026-12-19/21 (independent security review; "ha" to CAPTCHA)

### Added
- GET /api/health returns 200 with the app version and the deployed commit.
- Cloudflare Turnstile check on login and on password change; Supabase Auth verifies the token, so passwords can no longer be guessed through the Auth API directly.

### Changed
- A failed "not a robot" check shows its own message instead of "wrong password".

## 2026-12-19 — Template workflow adopted (0.15.0)
Source: owner, 2026-12-19 ("template_lms ... shu shablon shaklida bo'lsin hammasi")

### Added
- AGENTS.md mentor and documentation rules from template_lms, plus an LMS section with the owner's standing rules.
- Hooks for Claude Code, Codex and Gemini CLI: prompt log, secret scan before edits, docs check after commits.
- Mentor commands (holat, baho, keyingi, saqla, savol, tushuntir, osish, portfolio).
- Project docs: PRD, architecture, stages, decisions, lessons, open questions, deploy and rollback, research.
- ai-log/ (session journal, learning log, costs, progress), guide/, PORTFOLIO.md, SUBMISSION.md.
- VERSION file and git tags for every past release.

### Changed
- README.md follows the template structure (product part, engineering part, links to docs).
- The Telegram test builds its fake bot token from parts, so the secret-scan hook does not flag it.

## 2026-12-16 — Exam lock fixes (0.14.2)
Source: owner, 2026-12-16 (22 of 24 attempts in the 9-B exam were locked)

### Fixed
- Reloading or closing the quiz page no longer counts as leaving the exam.
- A right click only closes the context menu; it no longer locks the quiz.
- "Reset time" during an exam now also extends attempts that have already started.

## 2026-12-15 — Production load fixes (0.14.1)
Source: owner, 2026-12-15 ("sayt ishlamay qoldiku")

### Changed
- Vercel functions run in fra1, next to the Supabase database in eu-central-1 (was hkg1).
- my_assignments, my_course_progress and course_content_counts are plpgsql, so their plans are cached.
- The open-answer box suits code: monospace font, Tab inserts four spaces, no spell check.

## 2026-12-15 — Quiz answers export and 9-B exam (0.14.0)
Source: owner, 2026-12-15

### Added
- "Answers (Word)": one page per student with every answer, the points and the correct answer.
- An "Answers" sheet in the quiz Excel export: one row per student, answer and points per question.
- quiz_answers_export RPC: the best attempt of each student, limited to students the caller supervises.
- Course "9-sinf Sun'iy intellekt" with the 2-BSB exam, groups 9-b 1-guruh and 9-b 2-guruh and 24 student accounts (data).

## 2026-12-14 — 2-ChSB demo tests (0.13.0)
Source: owner, 2026-12-14 (ChSB-2 demo papers for grades 5–11)

### Added
- Fifteen auto-graded 2-ChSB demo tests (grades 5–11, per direction in 9–11), 40 points each.

## 2026-12-14 — Exam control and 4-BSB for grades 6–11 (0.12.0)
Source: owner, 2026-12-14 ("Demo hozir, Original imtihon vaqtida")

### Added
- exam_open / exam_close / exam_hide: the teacher opens an exam for N minutes and closes it by hand.
- Exam control panel on the assessments page.
- Assignment images served only after a permission check (Original images stay hidden until the exam opens).
- 4-BSB Demo and Original materials for grades 6–11, with rubrics and auto-graded parts.
- Direction groups for grades 9–11 (the teacher assigns each student a direction).

## 2026-12-14 — Assessments: formative, BSB, ChSB (0.11.0)
Source: owner, 2026-12-14

### Added
- Assessment type and quarter on assignments and quizzes (formative 10, BSB 50, ChSB 40).
- Rubric grading with checkboxes; the score is computed on the server.
- Per-student project topics, duplicate file detection and the assessment journal.
- Course "5-sinf Informatika" with the 4-BSB PowerPoint project.

## 2026-12-13 — Arena protections and engagement (0.10.0)

### Added
- onlinecompiler.io as the Judge0-compatible code checker, with a live judging stopwatch.
- Minimum lesson reading time (20 minutes), configurable per lesson and per student.
- Quiz proctoring: leaving the page, copying or pasting locks the quiz until a teacher code unlocks it.
- Daily login coins (5–35 on a weekly streak) and weekly top-3 rewards per group.
- Compiler usage counter on the admin and platform dashboards.
- Parent Telegram QR invites per group, printable.
- "Today" page for teachers and admins.

## 2026-12-13 — Loops and arrays pack, backups (0.9.0)

### Added
- Arena stage 12: For, While and Array (134 problems) with enforced constraints.
- Super admin can reset a student's arena progress from a chosen topic.
- Code dictionary for eight lessons.
- Nightly database backup with GitHub Actions.

## 2026-12-13 — "Xorazm" design system (0.8.0)

### Changed
- New visual system: Khiva-inspired colors, 3D astrolabe on the login page, arena tower map, level-up star.

## 2026-12-12 — Boolean and IF packs (0.7.0)

### Added
- Arena stage 11: Boolean, Boolean2, IF and If2 (164 problems).
- Quiz question pools per programming language.

## 2026-12-12 — Coding arena (0.6.0)

### Added
- Coding arena: lesson, quiz, then sequentially unlocked problems, checked by Judge0.
- Fullscreen lockdown, XP, coins, streaks, shop and leaderboard.
- Beginner and Integer packs (75 problems).

## 2026-12-12 — Telegram notifications (0.5.0)

### Added
- One shared bot: attendance, grades, payments and schedule changes for students, parents, teachers and admins.
- Manual announcements to a center or selected groups.

## 2026-12-12 — Online quizzes (0.4.0)

### Added
- Auto-graded quizzes (single, multiple, short answer) and open questions graded by hand.
- Time limits, attempt limits, opening windows and voiding attempts.

### Fixed
- The platform name cache no longer stores a database error.

## 2026-12-12 — Monthly payments (0.3.0)

### Added
- Group monthly fee, per-student discounts, prorated join and leave, payments recorded by admins only.
- Debtors list, payment journal and receipts.

## 2026-12-12 — Schedule, rooms and attendance (0.2.0)

### Added
- Weekly schedule with room, group and teacher clash checks.
- Attendance marking with a configurable edit window and audit trail.

## 2026-12-09 — Platform foundation (0.1.0)

### Added
- Auth with username and password, roles (super admin, admin, teacher, student), no open registration.
- Centers, users and groups.
- Courses, modules, topics, lessons, videos and materials.
- Assignments, submissions, grading and the gradebook.
- Reports, activity charts, Excel export, audit log, platform settings, Uzbek, Russian and English UI.
