# Deploy

> Boshqa odam shu fayl bo'yicha loyihani noldan ishga tushira olishi kerak.

- **Jonli havola:** https://lms-platform-mocha.vercel.app
- **Hosting:** Vercel Hobby (funksiyalar `fra1`), Supabase Free (Postgres, `eu-central-1`)
- **Kerakli environment o'zgaruvchilar:** `.env.example` ga qarang. Vercel'da hammasi **Sensitive** bo'lishi kerak
  (`NEXT_PUBLIC_*` dan tashqari). Haqiqiy qiymatlar hech qachon repoga yoki chatga yozilmaydi.

## Noldan ishga tushirish
1. Supabase'da yangi loyiha (region `eu-central-1`).
2. Migratsiyalarni tartib bilan qo'llash: `supabase/migrations/*.sql` (Supabase CLI: `supabase db push`, yoki SQL Editor'da birma-bir).
3. Supabase → Authentication → Hooks → **Custom Access Token Hook** = `public.custom_access_token_hook`.
4. Supabase → Authentication → Providers → Email: ochiq ro'yxatdan o'tishni **o'chirish** (Allow new users to sign up = off).
5. Birinchi super adminni yaratish — `README.md` → «O'rnatish».
6. Vercel'da GitHub repodan loyiha yaratish, Framework = Next.js, env o'zgaruvchilarni kiritish.
7. Telegram: BotFather'dan token → `TELEGRAM_BOT_TOKEN`; webhook manzilini `/api/telegram/webhook` ga o'rnatish.
8. GitHub → Settings → Secrets → `SUPABASE_DB_URL` (kechki zaxira uchun).

## Har kungi deploy
1. Lokal tekshiruvlar: `npx tsc --noEmit -p .`, `npx eslint <o'zgargan fayllar>`, `npx vitest run`, `npm run build`.
2. Baza o'zgarsa: migratsiya + pgTAP testlari lokal Postgres'da → `apply_migration` → lokal faylni remote versiyasi bilan qayta nomlash.
3. `git push origin master` → Vercel avtomatik quradi va chiqaradi (egasining ruxsati bilan, `decisions.md` 2026-12-19).
4. Deploydan keyin: Vercel → Deployments → **Ready**; saytga kirib asosiy sahifani ochish; Logs'da xato yo'qligini ko'rish.
5. Release bo'lsa: `git tag -a vX.Y.Z -m "..." && git push --tags`.

## Rollback (orqaga qaytarish)
**Ilova (kod):**
1. Vercel → Project → **Deployments** → oxirgi ishlagan deploy → **⋯ → Instant Rollback** (yoki "Promote to Production"). Bir daqiqadan kam.
2. Keyin repoda ham tuzatish: `git revert <commit>` va push, aks holda keyingi push xatoni qaytaradi.

**Baza (migratsiya):**
- Migratsiyalar avtomatik orqaga qaytmaydi. Yangi migratsiya yozib, o'zgarishni bekor qilish (masalan, funksiyaning eski versiyasini qayta `create or replace`).
- Ma'lumot yo'qolgan bo'lsa: GitHub → Actions → «Baza zaxirasi» → oxirgi artefakt → `pg_restore` / `psql` bilan **alohida** bazaga tiklab, kerakli qatorlarni ko'chirish. To'g'ridan-to'g'ri ishlab turgan bazaga butun zaxirani qo'ymang.
- Ilova kodi va baza bir-biriga mos bo'lishi kerak: kodni qaytarganda, yangi RPC'ga bog'liq joylar ishlamay qolishi mumkin — avval qaysi migratsiya bilan kelganini `CHANGELOG.md` dan tekshiring.

## Kuzatish
- Vercel Hobby'da loglar faqat **1 soat** saqlanadi: imtihon paytida Logs'ni jonli kuzating ("timeout", "500").
- Supabase → Reports / Logs: sekin so'rovlar.
- `GET /health` hali yo'q (Stage 18).
