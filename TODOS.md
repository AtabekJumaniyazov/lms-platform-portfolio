## Now
Phase 4 + 5 loop: 0.16.0 is live (health check, login CAPTCHA on since 2026-12-21 10:15).
Next step: the 9-B 2-BSB retake (19 students) on the fixed proctoring, watching Vercel Logs for "timeout".
Reminder: the class timetable and attendance are NOT added yet (owner postponed on 2026-12-19); mention it in every status report.

## Open
- [ ] 9-B 2-BSB retake: all 24 students start from zero (all attempts voided 2026-12-19); teacher opens the exam
- [ ] Class timetable and attendance: postponed by the owner (2026-12-19), remind in every status report
- [ ] Set a due date for the 7th-grade 4-BSB project (or confirm none)
- [ ] README screenshots with demo data (docs/readme/)
- [ ] Stage 18: make the site fast under a whole-class load (login, quiz, course pages)
- [ ] Add the 13 older version tags (v0.1.0–v0.14.1) on GitHub (this session cannot push tags)
- [ ] Security (medium): exam_close must also end attempts already in progress
- [ ] Security (medium): hide quiz_attempts.results from students (column grant)
- [ ] Security (medium): block self-service email/username change in Supabase Auth
- [ ] Security (low): longer group unlock codes with one shared attempt counter
- [ ] Decide: may any teacher of a course open/close exams for all its groups?
- [ ] Load testing needs the live site host allowed for this session (claude.ai Settings > Capabilities)
- [ ] Public portfolio copy of the repo without exam materials (owner creates the empty GitHub repo)

## Phases
- [ ] 6. Reflect: PORTFOLIO.md (in the owner's own words), ai-log/PROGRESS.md

## Done
- [x] Login CAPTCHA (Turnstile, verified by Supabase Auth) (0.16.0)
- [x] GET /api/health (0.16.0)
- [x] 6-A linked to 6-sinf Informatika, 7-A created and linked to 7-sinf Informatika (data, 2026-12-19)
- [x] Independent security review of auth, proctoring and exams (2026-12-19)
- [x] 1. Brainstorm (retrospective, in chat; docs/brainstorm/01-retrospective.md) (0.1.0)
- [x] 2. Research (retrospective; docs/RESEARCH.md) (0.1.0)
- [x] 3. Planning: PRD, architecture, stages, decisions (retrospective) (0.1.0)
- [x] 4. Build: stages 1–16 (0.14.2)
- [x] 5. Ship: live on Vercel, docs/DEPLOY.md with rollback (0.14.2)
- [x] Adopt the template_lms workflow (0.15.0)
