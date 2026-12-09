# LMS — oʻquv markazlari uchun platforma

Bir nechta oʻquv markazi (multi-tenant) uchun oʻquv boshqaruv tizimi: kurslar, darslar,
topshiriqlar, baholash, hisobotlar va audit. Interfeys — oʻzbek (lotin), rus va ingliz tillarida.

**Holat:** (a) loyiha, autentifikatsiya va rollar ✅ · (b) foydalanuvchilar, guruhlar va oʻquv markazlari ✅ ·
(c) kurslar, modul/mavzu/dars, video va materiallar ✅ · (d) topshiriqlar, tekshirish va baholar jurnali ✅ ·
(e) hisobotlar, faollik grafiklari, Excel eksport, audit jurnali, platforma sozlamalari, rus va ingliz tillari ✅.

## Texnologiyalar

| Qatlam | Tanlov |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind CSS 4, shadcn/ui uslubidagi komponentlar |
| Backend | Supabase: PostgreSQL + RLS, Auth, Storage |
| Hosting | Vercel (funksiyalar `fra1` — Supabase `eu-central-1` ga yaqin) |
| Tekshiruv | Zod (server va klient), pgTAP (315 ta baza testi), Vitest (117 ta test) |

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
      teacher|admin/reports[/courses|/activity|/students/id]  hisobotlar: guruh, kurs, faollik, oʻquvchi kartasi
      admin/audit, platform/audit               audit jurnali (admin — oʻz markazi, super admin — hammasi)
      platform/settings                         platforma sozlamalari (faqat super admin)
    exports/            Excel (.xlsx) yuklab olish: foydalanuvchilar, baholar jurnali, hisobotlar, audit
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
- **Platforma sozlamalari** (nom, fayl limitlari, login cheklovi) — faqat super admin (RLS), har oʻzgarish auditda.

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

## 4. 1-bosqichni sinash

1. `/login` — `superadmin` va vaqtinchalik parol bilan kiring → `/change-password` ga yoʻnaltiriladi.
2. Yangi parol oʻrnating (kamida 8 belgi, harf + raqam) → `/platform` ochiladi; *Tizim holati* kartasida
   uchala band ham yashil boʻlishi kerak.
3. Chiqing va demo hisoblar bilan kiring: `demo.admin` → `/admin`, `demo.ustoz1` → `/teacher`,
   `demo.oquvchi1` → `/student`. Har biri faqat oʻz boʻlimini koʻradi (`/platform` ni ochsangiz — oʻz sahifasiga qaytaradi).
4. Notoʻgʻri parolni 5 marta kiriting → 15 daqiqalik blok xabari chiqadi.
5. SQL Editor'da foydalanuvchini bloklang:
   `update public.profiles set status = 'blocked' where username = 'demo.oquvchi5';` → u kira olmaydi
   („Hisobingiz bloklangan“). Qaytarish: `status = 'active'`.
6. Qorongʻi/yorugʻ mavzu va telefon oʻlchamini tekshiring.

## 5. 2-bosqichni sinash (foydalanuvchilar va guruhlar)

**Super admin** (`superadmin`):
1. *Oʻquv markazlari* → **Markaz qoʻshish**: nom yozing (kod avtomatik taklif qilinadi) → markaz roʻyxatda.
2. Qator menyusidan (⋯) *Tahrirlash*, *Faoliyatini toʻxtatish* / *Faollashtirish*. Toʻxtatilgan markaz
   foydalanuvchilari kira olmaydi („Oʻquv markazingiz faoliyati vaqtincha toʻxtatilgan“).
3. *Administratorlar* → **Administrator qoʻshish**: markazni tanlang, ism-familiya yozing (login avtomatik).
   Oynada login va vaqtinchalik parol chiqadi — **nusxalab oling**, u qayta koʻrsatilmaydi.
4. Yangi admin bilan kiring → parolni almashtiradi → `/admin` ochiladi.

**Markaz admini** (`demo.admin` yoki yangi admin):
5. *Guruhlar* → **Guruh qoʻshish** → guruh sahifasi ochiladi. **Aʼzo qoʻshish**: qidiring, belgilang, qoʻshing.
6. Guruh sahifasidagi **Foydalanuvchi qoʻshish** — yangi oʻquvchi shu guruhga darhol qoʻshiladi.
7. **Roʻyxat bilan qoʻshish**: har qatorga bitta ism (Excel'dan ham nusxalash mumkin) → loginlar va
   parollar jadvali, **CSV yuklab olish** tugmasi bilan.
8. *Foydalanuvchilar*: qidiruv (ism yoki login), rol va holat filtrlari, sahifalash (25 tadan).
   Qator menyusi: tahrirlash (ism, login), parolni tiklash, bloklash/blokdan chiqarish, arxivlash, oʻchirish
   (faqat hali kirmagan hisob).
9. Bloklangan oʻquvchi kira olmaydi; tizimda boʻlsa, keyingi sahifada „Kirish cheklangan“ chiqadi.
10. Boshqa markaz foydalanuvchisini koʻrish yoki boshqarish mumkin emas (RLS) — `demo` markazi admini
    faqat oʻz markazini koʻradi.

**Oʻqituvchi** (`demo.ustoz1`):
11. *Guruhlarim* → faqat oʻzi dars beradigan guruhlar va ularning oʻquvchilari (tahrirlash tugmalari yoʻq).

## 6. 3-bosqichni sinash (kurslar, darslar, video)

**Markaz admini** (`demo.admin`):
1. *Kurslar* → **Kurs qoʻshish**: nom, tavsif, oʻqituvchi (`demo.ustoz1`) va guruh(lar)ni belgilang → kurs sahifasi ochiladi.
2. **Modul qoʻshish** → modul ichida **Mavzu qoʻshish** → mavzuda **Dars qoʻshish** (dars tahrirlash sahifasi ochiladi).
3. Dars sahifasida: nom va matn (Markdown; *Koʻrinishi* tugmasi bilan tekshiring) → **Saqlash**.
4. *Video*: istalgan YouTube video havolasini qoʻying **yoki** *Fayl yuklash* — MP4/WebM,
   50 MB gacha (yuklash foizi koʻrinadi).
5. *Materiallar*: **Fayl yuklash** (bir nechta faylni birdan tanlash mumkin) va **Havola qoʻshish**.
6. **Nashr qilish** (dars) → kurs sahifasida **Nashr qilish** (kurs). Qator menyusi (⋯): yuqoriga/pastga, boshqa
   mavzu/modulga koʻchirish, yashirish, oʻchirish.
7. **Oʻquvchi koʻrinishi** tugmasi — darsni oʻquvchi koʻzi bilan koʻrish (progress yozilmaydi).

**Oʻqituvchi** (`demo.ustoz1`):
8. *Kurslar* → oʻzi biriktirilgan kursni tahrirlay oladi („Tahrirlaysiz“); oʻqituvchi va guruh biriktirish tugmalari yoʻq.
9. Guruhiga biriktirilgan, lekin oʻzi oʻqituvchisi boʻlmagan kurs — „Faqat koʻrish“.

**Oʻquvchi** (kursga biriktirilgan guruh aʼzosi, masalan `demo.oquvchi1`):
10. *Mening kurslarim* / bosh sahifa → kurs, progress va **Boshlash / Davom ettirish** tugmasi.
11. Video dars: video 90% koʻrilganda dars avtomatik „tugatilgan“ boʻladi; qayta ochsangiz, toʻxtagan joyidan davom etadi.
    Videosiz dars — **Darsni tugatdim** tugmasi.
12. Nashr qilinmagan dars va qoralama kurs oʻquvchiga koʻrinmaydi; boshqa guruh oʻquvchisi kursni umuman koʻrmaydi.

## 7. 4-bosqichni sinash (topshiriqlar va baholash)

**Oʻqituvchi yoki admin** (dars tahrirlash sahifasi):
1. Dars sahifasidagi *Topshiriqlar* kartasida **Topshiriq qoʻshish**: nom, shart (Markdown), muddat, maksimal ball,
   javob turi (matn va/yoki fayl), fayl turlari (*Hujjatlar*, *Kod* kabi tayyor toʻplamlar bor), hajm va soni,
   “muddatdan keyin ham qabul qilish” va **Oʻquvchilarga ochiq** belgisi → **Yaratish**.
2. Topshiriq menyusi (⋯): tahrirlash, yashirish/nashr qilish, tartib, oʻchirish. Oʻquvchi ish topshirgan
   topshiriqni oʻchirib boʻlmaydi — faqat yashiriladi.

**Oʻquvchi** (`demo.oquvchi1`; kurs, dars va topshiriq nashr qilingan boʻlishi kerak):
3. Dars sahifasining pastida *Topshiriqlar* roʻyxati → topshiriqni oching (yoki menyudagi *Topshiriqlarim*).
4. Javob yozing va/yoki fayl biriktiring (yuklash foizi koʻrinadi) → **Yuborish**. Holat — “Tekshirilmoqda”.
5. Tekshirilguncha **Javobni tahrirlash** mumkin (fayl olib tashlash/qoʻshish, matnni oʻzgartirish).
6. Muddat oʻtgan boʻlsa: ruxsat bor — javob “Kechikkan” deb belgilanadi; ruxsat yoʻq — forma yopiladi.

**Oʻqituvchi** (oʻquvchi guruhining oʻqituvchisi, masalan `demo.ustoz1`):
7. *Tekshirish* — tekshirilishi kerak boʻlgan ishlar (eng eskisi birinchi); holat, kurs va ism boʻyicha filtr.
8. Ishni oching: javob matni, fayllar (yuklab olish), urinishlar tarixi. Ball va izoh → **Baholash**
   yoki **Qayta ishlashga qaytarish** (ball ixtiyoriy). **Keyingi ish** tugmasi navbatdagi ishga oʻtadi.
9. Oʻquvchi qaytarilgan ishni tuzatib yuboradi — bu yangi urinish; eski urinish va izoh tarixda qoladi.
   Baholangan ishni oʻquvchi qayta yubora olmaydi.
10. *Baholar jurnali*: kursni (va guruhni) tanlang — oʻquvchilar × topshiriqlar jadvali, jami foiz va oʻrtacha ball.
    Katakni bossangiz — ish ochiladi.

**Oʻquvchi:** 11. *Baholarim* — kurslar boʻyicha ballar va izohlar; bosh sahifada — yaqin muddatli topshiriqlar.

**Izolyatsiya:** boshqa guruh oʻqituvchisi bu ishlarni koʻrmaydi va baholay olmaydi; admin — faqat oʻz markazinikini.

## 8. 5-bosqichni sinash (hisobotlar, audit, eksport, sozlamalar, tillar)

**Til** (istalgan sahifa, kirish sahifasi ham):
1. Yuqoridagi til tugmasi (UZ / RU / EN) → *Oʻzbekcha*, *Русский* yoki *English*: sahifa qayta yuklanadi va butun
   interfeys (menyu, xabarlar, sanalar, Excel ustunlari) tanlangan tilda. Tanlov brauzerda va profilda saqlanadi —
   boshqa qurilmadan kirganda ham shu til ochiladi.

**Markaz admini** (`demo.admin`):
2. Bosh sahifa → *Soʻnggi 30 kun faolligi* grafigi: ochilgan va tugatilgan darslar, topshirilgan ishlar, baholar.
   Sichqonchani grafik ustida yurgizing (yoki Tab bilan grafikka oʻting va ←/→ bosing) — kun qiymatlari chiqadi;
   **Jadval** tugmasi — xuddi shu maʼlumot jadval koʻrinishida.
3. *Hisobotlar* → **Guruhlar**: guruh va kurs filtri, oʻquvchi qidiruvi. Har bir oʻquvchi uchun: darslar
   oʻzlashtirilishi, topshirgan ishlari, qarzdorlik, ball, oxirgi faollik; “Eʼtibor kerak” belgisi — 2 va undan ortiq
   topshiriq muddati oʻtgan yoki 7 kundan beri faollik yoʻq.
4. Oʻquvchi ismini bosing → **Oʻquvchi kartasi**: kurslar boʻyicha progress, barcha topshiriqlar (ishni ochish
   havolasi bilan), 30 kunlik faollik.
5. **Kurslar**: darslar boʻyicha nechta oʻquvchi ochgan/tugatgan, topshiriqlar boʻyicha topshirgan, baholangan,
   kechikkan va topshirmaganlar, oʻrtacha ball.
6. **Faollik**: davr (7, 30, 90 kun yoki 12 oy — 12 oy haftalik koʻrsatiladi), guruh va kurs filtri.
7. **Excel** tugmasi — har bir hisobotda, oʻquvchi kartasida, *Baholar jurnali*, *Foydalanuvchilar* va *Audit jurnali*
   sahifalarida: joriy filtrlar bilan .xlsx fayl yuklanadi (sanalar Toshkent vaqtida, foizlar foiz formatida;
   foydalanuvchilar roʻyxatida parol yoʻq).
8. *Audit jurnali*: markazdagi muhim oʻzgarishlar — kim, qachon, nima qildi (foydalanuvchi yaratish/bloklash,
   guruh aʼzoligi, kurs, baholar, parol tiklash, login oʻzgarishi); oʻzgargan maydonlar “Avvalgi → Yangi” koʻrinishida.
   Toifa, sana oraligʻi va qidiruv filtrlari.

**Oʻqituvchi** (`demo.ustoz1`):
9. *Hisobotlar* — faqat oʻz guruhlari va kurslari; bosh sahifada faollik grafigi. Boshqa guruh hisobotini URL orqali
   ochib boʻlmaydi (“Sahifa topilmadi”).

**Super admin** (`superadmin`):
10. Bosh sahifa: *Markazlar faolligi* jadvali (soʻnggi 30 kun: oʻquvchilar, 7 kunda kirganlar, nashr qilingan kurslar,
    tugatilgan darslar, ishlar, baholar) va butun platforma faollik grafigi.
11. *Audit jurnali* — barcha markazlar (markaz filtri bilan), jumladan sozlamalar oʻzgarishi.
12. *Sozlamalar*: platforma nomi (menyu, kirish sahifasi va brauzer yorligʻida darhol oʻzgaradi), fayl va video
    hajmi limitlari, ruxsat etilgan fayl turlari, video “koʻrilgan” hisoblanadigan ulushi, login cheklovi qiymatlari
    → **Saqlash**. Oʻzgarish audit jurnalida koʻrinadi.

> Fayl limitini 50 MB dan oshirsangiz, Supabase → *Storage* → bucket sozlamalarida ham limitni oshiring
> (Free tarifda bucket limiti 50 MB).

**Izolyatsiya:** admin boshqa markaz hisoboti va auditini koʻrmaydi, oʻqituvchi — boshqa guruhlarnikini;
oʻquvchi `/admin/reports` ni ochsa oʻz sahifasiga qaytariladi, `/exports/...` havolalari unga 403 qaytaradi.
