## Now
Phase 4 + 5 loop: 0.17.0 ready (security hardening, owner's timetable from 18.01.2027); push waits for the owner's yes.
Next: Stage 18 (load: whole class at once), then README screenshots and the public portfolio copy.

## Open
- [ ] README screenshots with demo data (docs/readme/)
- [ ] Stage 18: make the site fast under a whole-class load (login, quiz, course pages)
- [ ] Owner runs GitHub Actions > "Versiya teglari" once to create the old version tags
- [ ] Decide: may any teacher of a course open/close exams for all its groups?
- [ ] Public portfolio copy of the repo without exam materials (owner creates the empty GitHub repo)

## Phases
- [ ] 6. Reflect: PORTFOLIO.md (in the owner's own words), ai-log/PROGRESS.md

## Done
- [x] Security hardening: exam close, hidden scores, guarded login change, 6+ char codes, shared code limit (0.17.0)
- [x] Stage 17: owner's timetable (39 lessons/week from 18.01.2027), split classes, new groups (0.17.0)
- [x] Live site host allowed for load testing (owner, 2026-12-21)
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
