<h1 align="center">LMS — Al-Xorazmiy maktabi uchun o'quv platformasi</h1>

<p align="center">
  Informatika o'qituvchisi, o'quvchilari va markaz adminlari uchun kurslar, nazoratlar, imtihon himoyasi va dasturlash arenasi.<br>
  <sub>Versiya 0.18.0 · web · Next.js 16, Supabase, Vercel</sub>
</p>

<p align="center"><a href="https://lms-platform-mocha.vercel.app"><b>Jonli sayt</b></a> · <a href="#part-2-for-engineers">Dasturchilar uchun</a></p>

---

> **Portfolio nusxasi.** Bu ochiq repo asl (yopiq) loyihaning toza nusxasi. Maktab imtihon materiallari (BSB/ChSB savollari, javob kalitlari, rasmlar), ularning generatorlari va arena masalalarining toʻliq toʻplami yashirin testlari bilan olib tashlangan; arenada faqat namuna sifatida 3 ta masala qoldirilgan. Kod, migratsiyalar, testlar, hujjatlar va AI bilan ishlash jurnali (`ai-log/`) toʻliq.

# Part 1: the product

<p align="center">
  <img src="docs/readme/login.jpg" alt="Kirish sahifasi: 3D astrolabe va Cloudflare tekshiruvi" width="48%">
  <img src="docs/readme/student-home.jpg" alt="O'quvchining bosh sahifasi" width="48%">
</p>
<p align="center">
  <img src="docs/readme/lesson.jpg" alt="Kurs darsi va mundarija" width="48%">
  <img src="docs/readme/arena.jpg" alt="Dasturlash arenasi: mavzular minorasi" width="48%">
</p>
<p align="center">
  <img src="docs/readme/phone.jpg" alt="Telefonda: pastki menyu va barcha bo'limlar oynasi" width="74%">
</p>
<p align="center"><sub>Rasmlarda faqat o'ylab topilgan ma'lumotlar bor (demo o'quvchi va lokal nusxa). Haqiqiy o'quvchilar ko'rsatilmagan.</sub></p>

## Nazoratlar bir joyda, qog'ozsiz

Informatika o'qituvchisi 5–11-sinflar bilan ishlaydi: darsliklar, topshiriqlar, chorak nazoratlari (Formativ, BSB, ChSB),
baholar va ota-onalar bilan aloqa turli joylarda — qog'oz, Telegram guruhlar, Excel. Chorak jurnalini yig'ish
ko'p vaqt oladi, testlarda esa o'quvchilar boshqa oynalardan javob qidiradi.

Platforma hammasini bitta saytga yig'adi: o'qituvchi kurs va nazoratni joylaydi, imtihonni o'zi ochib-yopadi,
test qismlari avtomatik baholanadi, ochiq javoblar rubrika bilan tekshiriladi, natijalar Excel va Word'ga olinadi.
Ochiq ro'yxatdan o'tish yo'q: akkauntlarni faqat admin yaratadi.

## Imtihonni o'qituvchi boshqaradi

O'qituvchi nazoratni N daqiqaga ochadi, kerak bo'lsa vaqtni uzaytiradi yoki darhol yopadi. Original variant va uning
rasmlari imtihon ochilmaguncha hech kimga ko'rinmaydi. Test paytida boshqa oynaga o'tish yoki nusxa olish qayd
etiladi va testni qulflaydi; uni o'qituvchi kodi yoki tugma bilan ochadi.

## Har o'quvchining javobi alohida sahifada

"Javoblar (Word)" har bir o'quvchi uchun alohida sahifa yaratadi: savol, javob, ball va to'g'ri javob. Excel'da esa
butun sinf bitta jadvalda. Chorak jurnali Formativ 10, BSB 50, ChSB 40 ball bo'yicha hisoblanadi.

## Olimpiadaga tayyorgarlik: dasturlash arenasi

O'quvchi darslikni o'qiydi, mavzu testidan o'tadi va 370 dan ortiq masalani ketma-ket yechadi. Kod serverda yashirin
testlarda tekshiriladi; XP, tanga, seriya va haftalik g'oliblar o'quvchini rag'batlantiradi.

## Ota-onalar Telegram'da

Davomat, baho va to'lov xabarlari Telegram bot orqali o'quvchi, ota-ona, o'qituvchi va adminga boradi.
Ota-onalar guruh QR taklifnomasi orqali ulanadi.

---

# Part 2: for engineers

## Texnologiyalar

| Qatlam | Tanlov |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind CSS 4, shadcn/ui uslubidagi komponentlar |
| Backend | Supabase: PostgreSQL + RLS, Auth, Storage |
| Hosting | Vercel (funksiyalar `fra1` — Supabase `eu-central-1` ga yaqin) |
| Tekshiruv | Zod (server va klient), pgTAP (900 ta baza testi), Vitest (207 ta test) |

## Papka tuzilmasi

```
src/
  app/
    login/              kirish sahifasi + server action (cheklov bilan)
    change-password/    birinchi kirishda majburiy / ixtiyoriy parol almashtirish
    inactive/           bloklangan / arxivlangan / markazi toʻxtatilgan hisoblar
    auth/signout/       chiqish (faqat POST)
    (app)/              ilova qobigʻi: platform, admin, teacher, student, profile
      platform/organizations, platform/admins   super admin: markazlar va administratorlar
      admin/users, admin/groups[/id]            markaz admini: foydalanuvchilar va guruhlar
      admin/courses[/id[/lessons/id]]           kurslar, mundarija, dars muharriri (oʻqituvchida ham xuddi shunday)
      teacher/groups[/id]                       oʻqituvchi: oʻz guruhlari (faqat koʻrish)
      student/courses[/id[/lessons/id]]         oʻquvchi: kurslar, progress, video darslar
      student/assignments[/id], student/grades  oʻquvchi: topshiriqlar, javob yuborish, baholar
      teacher|admin/submissions[/id]            tekshirish roʻyxati va baholash sahifasi
      teacher|admin/gradebook                   baholar jurnali (kurs × topshiriq)
      teacher|admin/reports[/courses|/attendance|/activity|/students/id]  hisobotlar: guruh, kurs, davomat jurnali, faollik, oʻquvchi kartasi
      admin/schedule[/rooms], teacher/schedule  haftalik dars jadvali, xonalar (admin)
      admin|teacher/sessions/[id]               mashgʻulot: davomat, koʻchirish/bekor qilish (admin)
      student/schedule                          oʻquvchi: jadvali va oylik davomati
      admin/payments[/debtors|/journal|/students/id|/receipts/id]  toʻlovlar: oylik hisob, qarzdorlar, jurnal, karta, kvitansiya
      student/payments[/receipts/id]            oʻquvchi: oylik hisoblari, toʻlovlari va kvitansiyalari
      admin/audit, platform/audit               audit jurnali (admin — oʻz markazi, super admin — hammasi)
      platform/settings                         platforma sozlamalari (faqat super admin)
    exports/            Excel (.xlsx) yuklab olish: foydalanuvchilar, baholar jurnali, hisobotlar, davomat jurnali, audit
    materials/[id]      dars materialini yuklab olish (RLS -> qisqa muddatli imzolangan havola)
    submissions/files/[id]  oʻquvchi ishidagi faylni yuklab olish (xuddi shunday)
  components/           UI komponentlar (ui/ — asosiy, app-shell/ — menyu, users/, groups/, reports/ — grafiklar)
  i18n/                 tarjimalar: uz.ts (asosiy), ru.ts, en.ts; til cookie'da va profilda saqlanadi
  lib/
    auth/               sessiya (DAL), rollar, yoʻnaltirish, xatolar
    supabase/           server / brauzer / admin (secret key) klientlari, proxy
    validation/         Zod sxemalari
    users/              hisob yaratish/tiklash xizmati (Auth Admin API), login taklifi, vaqtinchalik parol
    courses/            kurs amallari (server actions), YouTube havolasi, fayl yoʻllari, Storage tozalash
    assignments/        topshiriq, javob va baholash amallari; muddat/ball hisoblari
    payments/           toʻlov amallari va summa yordamchilari
    schedule/           jadval va davomat amallari, sana (Toshkent) yordamchilari, davomat jurnali hisoblari
    data/               roʻyxat va hisobot soʻrovlari (RLS orqali), filtrlar va sahifalash
    exports/            Excel varaqlari va javob (oʻz XLSX yozuvchimiz — lib/xlsx.ts)
    settings/           platforma sozlamalari va nomi
  proxy.ts              sessiyani yangilash va rol boʻyicha yoʻnaltirish
  types/database.ts     Supabase generatsiya qilgan turlar
supabase/
  migrations/           sxema, funksiyalar, RLS, RPC, Storage, boshlangʻich foydalanuvchilar
  tests/database/       pgTAP testlari
```

## Xavfsizlik modeli (qisqacha)

- **Ochiq roʻyxatdan oʻtish yoʻq.** Foydalanuvchini faqat yuqori rol yaratadi; `auth.users` triggeri
  rol va markazni faqat server yozadigan `app_metadata` dan oladi.
- **Login = username + parol.** Supabase Auth uchun ichki email: `username@lms.local` (foydalanuvchi koʻrmaydi,
  hech qanday xat yuborilmaydi).
- **Har bir tekshiruv serverda:** RLS barcha jadvallarda, yozish — faqat ruxsat tekshiradigan RPC funksiyalar
  yoki ustun darajasidagi grantlar orqali. Frontend faqat qulaylik uchun yashiradi.
- **Custom Access Token Hook** JWT'ga `user_role`, `org_id`, `must_change_password` qoʻshadi va bloklangan
  foydalanuvchiga (yoki markazi toʻxtatilganga) token bermaydi.
- **Login cheklovi:** login boʻyicha (5 xato → 15 daqiqa) va IP boʻyicha (15 daqiqada 50 xato) — qiymatlar
  *Sozlamalar* sahifasida (super admin) oʻzgartiriladi.
- **Maxfiy kalit** (`SUPABASE_SECRET_KEY`) faqat serverda: login cheklovi va Auth Admin API uchun.
- **Foydalanuvchini boshqarish tartibi:** avval foydalanuvchi sessiyasi bilan bazadagi tekshiruv
  (`assert_can_create_user` / `assert_can_manage_user` — kim kimni boshqara olishini faqat baza hal qiladi),
  shundan keyingina Auth Admin API (yaratish, parol, login, oʻchirish) va audit yozuvi.
- **Vaqtinchalik parol** kriptografik tasodifiy, faqat bir marta koʻrsatiladi va hech qayerda saqlanmaydi.
  Parol tiklanganda foydalanuvchining barcha sessiyalari yopiladi, keyingi kirishda almashtirish majburiy.
- **Oʻchirish** faqat hali kirmagan (xato yaratilgan) hisob uchun; qolganlari arxivlanadi — baholar tarixi saqlanadi.
- **Kurs kontenti:** admin — oʻz markazidagi barcha kurslar; oʻqituvchi — faqat oʻzi biriktirilgan kursni tahrirlaydi
  (guruhiga biriktirilgan boshqa kursni faqat koʻradi); oʻquvchi — faqat oʻz guruhiga biriktirilgan, nashr qilingan
  kursning nashr qilingan darslarini koʻradi. Hammasini RLS hal qiladi.
- **Fayllar** (video, materiallar) yopiq bucket'larda. Brauzer ularni serverdan olingan imzolangan havola bilan
  toʻgʻridan-toʻgʻri Storage'ga yuklaydi; koʻrish/yuklab olish — RLS tekshiruvidan keyin beriladigan qisqa muddatli
  havola orqali. Dars, mavzu, modul yoki kurs oʻchirilganda ularning fayllari ham tozalanadi.
- **Dars matni** Markdown; xom HTML koʻrsatilmaydi (skript joylab boʻlmaydi). YouTube'dan faqat video ID saqlanadi,
  pleyer youtube-nocookie.com orqali.
- **Topshiriqlar:** oʻquvchi faqat `submit_assignment` orqali yuboradi — muddat, kechikish, urinishlar, fayl turi va
  fayl hajmi (Storage'dagi haqiqiy hajm) bazada tekshiriladi. Fayl oʻquvchining oʻz papkasiga
  (`markaz/oʻquvchi/topshiriq/`) yuklanadi, uni faqat egasi, uni kuzatuvchi oʻqituvchi va markaz admini oʻqiy oladi.
  Baholash — faqat `grade_submission` (oʻqituvchi — oʻz guruhidagi oʻquvchi, admin — oʻz markazi); har bir baho
  oʻzgarishi audit jurnaliga yoziladi. Oʻquvchilar ish topshirgan topshiriq (va uning darsi) oʻchirilmaydi.
- **Hisobotlar va eksport:** barcha hisobot soʻrovlari foydalanuvchi sessiyasi bilan (SECURITY INVOKER RPC) —
  admin faqat oʻz markazini, oʻqituvchi faqat oʻz guruhlarini koʻradi; Excel fayllar ham aynan shu soʻrovlardan
  serverda yasaladi (rol tekshiruvi + RLS). Foydalanuvchilar roʻyxatida parollar yoʻq.
- **Audit jurnali** faqat baza triggerlari va server tomonidan yoziladi (foydalanuvchi oʻzgartira olmaydi);
  admin — oʻz markazi yozuvlari, super admin — hammasi. Texnik maydonlar (ID, vaqt belgilari) koʻrsatilmaydi.
- **Platforma sozlamalari** (nom, fayl limitlari, login cheklovi, davomat muddati) — faqat super admin (RLS),
  har oʻzgarish auditda.
- **Jadval va davomat:** xona, haftalik jadval va mashgʻulotlarni faqat markaz admini boshqaradi — faqat RPC
  funksiyalar orqali, xona/guruh/oʻqituvchi toʻqnashuvi bazada tekshiriladi. Davomatni `save_attendance` qabul qiladi:
  oʻqituvchi — faqat oʻz guruhida, mashgʻulot kuni va keyingi *N* kun ichida (sozlamalarda, standart 3);
  admin — cheklovsiz. Kelajakdagi yoki bekor qilingan mashgʻulotga belgi qoʻyilmaydi; oʻtgan kun davomatining
  har bir oʻzgarishi audit jurnaliga yoziladi. Oʻquvchi faqat oʻz belgilarini koʻradi. Sanalar — Toshkent vaqti.
- **Toʻlovlar:** narx, chegirma, tuzatish va toʻlovni faqat markaz admini kiritadi — faqat RPC orqali (jadvallarga
  toʻgʻridan-toʻgʻri yozish yopiq). Oʻtgan oylar narxi oʻzgarmaydi; toʻlov oʻchirilmaydi, sababi bilan bekor
  qilinadi; hammasi audit jurnalida. Oylik hisob bazada hisoblanadi (narx tarixi, chegirma, aʼzolik davrlari va
  mashgʻulotlar soni). Oʻquvchi faqat oʻz hisobini, oʻqituvchi faqat guruhidagi qarzdorlarni summasiz koʻradi.

## 1. Supabase sozlash

Migratsiyalar loyihaga allaqachon qoʻllangan. Yangi loyiha uchun: `supabase link` + `supabase db push`
(yoki `supabase/migrations/` dagi fayllarni tartib bilan SQL Editor'da bajaring).

Dashboard'da quyidagilarni bir marta sozlang:

1. **Authentication → Hooks → Customize Access Token (JWT) Claims** → *Postgres function* →
   `public.custom_access_token_hook` → yoqing.
2. **Authentication → Sign In / Providers**: *Allow new users to sign up* — **oʻchiring**;
   Email provider yoqilgan qolsin, *Confirm email* — oʻchiq.
3. **Authentication → Rate Limits**: *Sign-ups and sign-ins* qiymatini kamida **300** ga koʻtaring
   (barcha kirishlar Vercel serveri orqali oʻtadi; oʻz cheklovimiz login/IP boʻyicha alohida ishlaydi).
4. **Project Settings → API Keys** → *Secret keys* → kalit yarating va uni Vercel'ga `SUPABASE_SECRET_KEY`
   sifatida qoʻshing (pastda). Usiz kirish ishlamaydi: login cheklovi va parol almashtirish shu kalitni ishlatadi.

**Birinchi super admin** (SQL Editor'da, parolni oʻzingiz tanlang — birinchi kirishda baribir almashtirasiz):

```sql
select private.create_auth_user('superadmin', 'VaqtinchalikParol2026', 'Ism Familiya', 'super_admin');
```

**Demo maʼlumotlar** (ixtiyoriy: 1 markaz, 1 admin, 2 oʻqituvchi, 5 oʻquvchi, 2 guruh; loginlar `demo.` bilan
boshlanadi: `demo.admin`, `demo.ustoz1`, `demo.ustoz2`, `demo.oquvchi1` … `demo.oquvchi5`):

```sql
select private.seed_demo('DemoParol2026');
```

Bu ikki funksiyani faqat SQL Editor (postgres roli) chaqira oladi — ilova va API ulardan foydalana olmaydi.

## 2. Vercel'ga joylash

Kod GitHub'dagi `AtabekJumaniyazov/lms-platform` (private) repoda turadi va Vercel loyihasiga ulangan.
`master` branchiga qilingan har bir push avtomatik **production** deploy boʻladi, boshqa branchlar esa
**preview** deploy boʻladi. Build xato bilan tugasa, sayt oldingi versiyada qolaveradi.

Vercel Hobby tarifida private repodan deploy qilish uchun commit muallifi hisob egasi boʻlishi kerak
(GitHub: `AtabekJumaniyazov`). Boshqa muallifning commiti Vercel'da *Blocked* holatida toʻxtaydi.

Environment Variables (Production + Preview):

| Kalit | Turi | Izoh |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Plain | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Plain | `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | **Sensitive** | `sb_secret_...` — hech qachon `NEXT_PUBLIC_` emas |

Kalit qoʻshilgach yoki oʻzgargach — **Redeploy** qiling (env qiymatlari build paytida oʻqiladi).

## 3. Lokal ishga tushirish

```bash
npm install
cp .env.example .env.local   # qiymatlarni toʻldiring
npm run dev                  # http://localhost:3000
```

Tekshiruvlar:

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # Vitest (yoʻnaltirish, parol siyosati, tarjimalar, hisobotlar, Excel)
npm run build       # production build
```

Baza testlari (pgTAP, Supabase CLI bilan lokal stack'da): `supabase test db`.

## Sinash yo'riqnomalari

Har bir bosqichni qo'lda sinash: [docs/TESTING.md](docs/TESTING.md).

## Deploy

Qarang: [docs/DEPLOY.md](docs/DEPLOY.md) (rollback bilan).

## Hujjatlar

[PRD](docs/PRD.md) · [Arxitektura](docs/ARCHITECTURE.md) · [Bosqichlar](docs/STAGES.md) · [Qarorlar](docs/decisions.md) · [Saboqlar](docs/lessons.md) · [Ochiq savollar](docs/OPEN_QUESTIONS.md) · [Changelog](CHANGELOG.md) · [Nimani o'rgandim](PORTFOLIO.md) · AI bilan ishlash qoidalari: [AGENTS.md](AGENTS.md)

<sub>Mohirdev end-to-end shabloni asosida yuritiladi, qarang: guide/README.md.</sub>
