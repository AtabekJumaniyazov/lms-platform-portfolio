# Arxitektura

> Retrospektiv: 0.14.2 holatidagi tizim. Har bir muhim tanlov `decisions.md` da.

## 1. Umumiy ko'rinish
```mermaid
flowchart LR
  U[Brauzer: o'quvchi / o'qituvchi / admin] --> V[Vercel fra1: Next.js 16 App Router]
  V -->|foydalanuvchi sessiyasi, RLS| DB[(Supabase Postgres eu-central-1)]
  V -->|Auth Admin API, secret key| AU[Supabase Auth]
  V -->|imzolangan havola| ST[Supabase Storage]
  V -->|kod tekshiruvi| J[onlinecompiler.io, Judge0-compatible API]
  V -->|xabarlar| TG[Telegram Bot API]
  C[Vercel Cron, har kuni] --> V
  GA[GitHub Actions, har kecha] -->|pg_dump| DB
```

## 2. Stack
| Qatlam | Texnologiya | Qaror (decisions.md) |
|---|---|---|
| Frontend | Next.js 16 App Router, React, TypeScript strict, Tailwind 4, shadcn/ui uslubi | Stack (2026-12-07) |
| Backend | Server components + server actions, Postgres RPC funksiyalar | Stack (2026-12-07) |
| Database | Supabase Postgres + RLS, pgTAP testlari | Stack (2026-12-07) |
| Hosting | Vercel Hobby (`fra1`), GitHub `master` → avtomatik deploy | Region (2026-12-15) |
| Auth | Supabase Auth: `username@lms.local`, Custom Access Token Hook | Login (2026-12-07) |
| Fayllar | Supabase Storage (yopiq bucketlar), imzolangan havolalar; topshiriq rasmlari ilova ichida | Images (2026-12-14) |
| Kod tekshiruvi | onlinecompiler.io (Judge0-compatible) | Judge (2026-12-13) |

## 3. Ma'lumotlar modeli
- **Tashkilot va odamlar:** `organizations` → `profiles` (rol, holat, `must_change_password`) → `groups` / `group_members`.
- **Kontent:** `courses` → `modules` → `topics` → `lessons` (+ `lesson_materials`, `lesson_progress`, `lesson_read_overrides`);
  `course_groups` (kurs qaysi guruhlarga), `course_teachers`.
- **Baholash:** `assignments` (kind: task | quiz; assessment, quarter, rubric, proctored) → `submissions`, `submission_files`, `grades`;
  `quiz_questions`, `quiz_attempts`, `quiz_violations`; `assignment_topics`.
- **Jadval va davomat:** `rooms`, `schedule_slots`, `class_sessions`, `attendance`.
- **To'lovlar:** `group_fees`, `student_discounts`, `group_member_periods`, `charge_adjustments`, `payments`.
- **Arena:** `arena_sets`, `arena_problems`, `arena_tests` (yashirin), `arena_sessions`, `arena_submissions`, `arena_progress`,
  `arena_profiles`, `arena_ledger`, `arena_items`, `arena_purchases`, `arena_badges`, `arena_group_codes`, `arena_weekly_winners`.
- **Xizmat:** `audit_logs`, `app_settings`, `telegram_links`, `announcements`; `private.*` (login urinishlari, Telegram navbati, kompilyator sarfi).

## 4. Asosiy oqimlar (flows)
- **Kirish:** login → server action → cheklov (login/IP) → Supabase Auth → JWT'da rol va markaz → birinchi kirishda parol almashtirish.
- **Imtihon:** o'qituvchi `exam_open(id, minutes)` → topshiriq nashr qilinadi, `due_at = now + N` → o'quvchi `start_quiz` → javoblar avtomatik saqlanadi → qoidabuzarlik `quiz_violation` (qulf) → kod `quiz_unlock` yoki tugma `quiz_staff_unlock` → vaqt tugasa `finish_quiz_attempt` (avtomatik ball) → ochiq javoblarni o'qituvchi baholaydi.
- **Arena:** darslik (kamida 20 daqiqa) → mavzu testi → masalalar ketma-ket ochiladi → kod serverda Judge0 orqali yashirin testlarda tekshiriladi → XP va tanga.
- **Javoblar eksporti:** `quiz_answers_export` (har o'quvchidan eng yaxshi urinish) → Excel varag'i yoki Word (.docx, `docx` kutubxonasi).

## 5. Xavfsizlik
- RLS barcha jadvallarda; yozish faqat ruxsat tekshiradigan RPC orqali yoki ustun grantlari bilan.
- `SUPABASE_SECRET_KEY`, `TELEGRAM_BOT_TOKEN`, `JUDGE0_TOKEN`, `CRON_SECRET` — faqat Vercel'da (Sensitive).
- Login cheklovi: login bo'yicha 5 xato → 15 daqiqa; IP bo'yicha 15 daqiqada 50 xato.
- Imtihon materiallari: Original topshiriq va rasmlari `can_view_assignment` dan o'tmaguncha berilmaydi.
- Audit jurnali faqat baza va server tomonidan yoziladi.
- Har kecha baza zaxirasi (GitHub Actions artefakti).

## 6. Papkalar tuzilmasi
Batafsil — `README.md` → «Papka tuzilmasi». Qisqacha: `src/app` (marshrutlar), `src/components`, `src/lib`
(server actions, data, validation, exports), `src/i18n`, `supabase/migrations`, `supabase/tests/database`,
`supabase/seed` (bir martalik kontent), `content/assignment-images`, `scripts` (hooklar va kontent generatorlari).
