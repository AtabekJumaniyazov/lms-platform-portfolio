# Bosqichlarni sinash yo'riqnomalari

> README dan ko'chirildi (2026-12-19). Har bosqich oxirida shu faylga o'zbekcha yo'riqnoma qo'shiladi.
> Yangi bosqichlar: `docs/STAGES.md`.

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

## 9. 6-bosqichni sinash (dars jadvali va davomat)

Migratsiyalar (`20261209051621_schedule_core`, `…054918_schedule_rpc`, `…055008_schedule_reports`) loyihaga
allaqachon qoʻllangan — qoʻshimcha sozlash kerak emas. Pastdagi misollar demo maʼlumotlar bilan.

**Markaz admini** (`demo.admin`):
1. Menyu → **Jadval** → **Xonalar** yorligʻi → **Xona qoʻshish**: masalan “101-xona” (sigʻim 15) va “102-xona”.
   Bir xil nomli ikkinchi xona qoʻshib boʻlmaydi.
2. *Guruhlar* → **Python-1** → pastda **Haftalik jadval** → **Kun qoʻshish**: Dushanba 14:00–15:30, 101-xona,
   *Qaysi sanadan* — 2 hafta oldingi sana (oʻtgan mashgʻulotlar ham yaratiladi); yana **bugungi hafta kuni**
   (masalan Shanba 10:00–11:30) — davomatni bugun sinash uchun. Saqlangach *Yaqin mashgʻulotlar* (14 kun) va
   *Oxirgi mashgʻulotlar* roʻyxatlari toʻladi.
3. **Toʻqnashuv:** **Web-1** ga Dushanba 14:30–16:00, 101-xona qoʻshing → saqlanmaydi: “«101-xona» shu vaqtda band —
   «Python-1» guruhining mashgʻuloti (Dushanba, 14:00–15:30)”. Boshqa xona tanlasangiz — saqlanadi.
   Agar Web-1 ga `demo.ustoz1` ni ham qoʻshsangiz, xonasiz ham saqlanmaydi: “oʻqituvchi shu vaqtda «Python-1»
   guruhida dars beradi”.
4. **Jadval** sahifasi: hafta koʻrinishi (‹ › va *Bu hafta*), guruh / xona / oʻqituvchi filtrlari. Mashgʻulotni
   bosing → mashgʻulot sahifasi:
   - **Koʻchirish** — boshqa sana/vaqt/xona (toʻqnashuv tekshiriladi), jadvalda “Koʻchirilgan” belgisi;
   - **Bekor qilish** (sabab bilan) va **Tiklash**;
   - sarlavhadagi **Qoʻshimcha mashgʻulot** — jadvaldan tashqari dars (faqat shunisini **Oʻchirish** mumkin).
5. **Dam olish kuni** → sana va sabab → shu kundagi markazning barcha mashgʻulotlari bekor qilinadi (davomat
   belgilanganlari oʻzgarmaydi, natija xabarda).
6. Bugungi mashgʻulotda **Davomat**: *Hammasi keldi* → kerakli oʻquvchilarni *Kelmadi / Kechikdi / Sababli* ga
   oʻzgartiring, ixtiyoriy izoh (💬) va mavzu → **Davomatni saqlash**. Admin oʻtgan istalgan mashgʻulotni ham
   tuzata oladi; ertangi mashgʻulotga belgi qoʻyib boʻlmaydi.
7. *Hisobotlar* → **Davomat**: guruh × oy jurnali (+ keldi, K kechikdi, Y kelmadi, S sababli; bekor qilingan
   ustun “–”), oʻquvchi boʻyicha jami va foiz, pastda har mashgʻulotda kelganlar soni; yuqorida oʻrtacha davomat,
   oʻtgan, belgilanmagan va kelmaganlar. **Excel** — shu jadval.
8. *Hisobotlar → Guruhlar* jadvalida **Davomat** ustuni; oʻquvchi kartasida guruhlar boʻyicha davomat.
   Bosh sahifada — *Bugungi mashgʻulotlar* va 30 kunlik davomat foizi.
9. *Audit jurnali* → toifa **Jadval va davomat**: xona, jadval, koʻchirish, bekor qilish, dam olish kuni va
   oʻtgan kun davomatining oʻzgarishi (“Ali: Kelmadi → Sababli”).

**Oʻqituvchi** (`demo.ustoz1`):
10. Bosh sahifa → *Bugungi mashgʻulotlar* → mashgʻulotni oching → davomat qoʻying. **Jadval** — faqat oʻz guruhlari
    (koʻchirish/bekor qilish tugmalari yoʻq).
11. 3 kundan eski mashgʻulot davomatini oʻzgartirib boʻlmaydi — “muddati tugagan” xabari (super admin
    *Sozlamalar → Davomat* da 0–30 kun qilib oʻzgartiradi). Boshqa guruh mashgʻulotini URL orqali ochib boʻlmaydi.

**Oʻquvchi** (`demo.oquvchi1`):
12. Menyu → **Jadval**: haftalik mashgʻulotlari (bekor qilingani belgilangan) va **Davomatim** — oy boʻyicha foiz,
    kelgan/kelmagan/sababli soni va har bir mashgʻulotdagi belgi. Bosh sahifada — *Keyingi mashgʻulotlar*.

**Izolyatsiya:** admin boshqa markaz xonasi/jadvalini koʻrmaydi; oʻqituvchi faqat oʻz guruhlariga davomat qoʻyadi;
oʻquvchi boshqalarning davomatini koʻrmaydi va `/admin/schedule` ni ochsa oʻz sahifasiga qaytariladi.

## 10. 7-bosqichni sinash (oylik toʻlovlar)

Migratsiyalar (`20261212041522_payments`, `…041541_payments_audit`) qoʻllangan. Mavjud oʻquvchilar uchun guruhga
qoʻshilgan kunidan boshlab aʼzolik davri avtomatik yaratildi.

**Markaz admini** (`demo.admin`):
1. *Guruhlar* → **Python-1** → **Oylik toʻlov** kartasi → **Narxni oʻzgartirish**: 500 000, joriy oydan.
   Oʻtgan oyni tanlab boʻlmaydi — oʻtgan hisoblar oʻzgarmaydi.
2. Shu kartada oʻquvchiga **Chegirma**: 10% (sabab bilan) yoki qatʼiy summa. Jadvalda joriy oy holati koʻrinadi.
3. Menyu → **Toʻlovlar** → **Oylik hisob**: har bir oʻquvchi × guruh uchun hisob (chegirma va “oyning 47%” kabi
   ulush belgilari bilan), toʻlangan, holat, balans; guruh, holat va oy filtrlari; yuqorida jami koʻrsatkichlar.
4. **Toʻlov qabul qilish** (sahifa tepasida yoki qatordagi *Toʻlov*): summa, sana, usul (naqd/karta/oʻtkazma).
   Xabardagi **Kvitansiya** — chop etsa boʻladigan sahifa. Toʻlov eng eski qarzga yoziladi; masalan 700 000
   toʻlansa, 500 000 bitta oyni yopadi, 200 000 keyingisiga oʻtadi; ortiqchasi “Oldindan …” boʻlib koʻrinadi.
5. Qatordagi ✎ — **oylik hisobni tuzatish** (yangi summa + sabab; “Qoʻlda” belgisi). *Avtomatik hisobga qaytarish* —
   tuzatishni olib tashlaydi.
6. **Qarzdorlar**: jami qarz, necha oy toʻlanmagan, oxirgi toʻlov sanasi. **Toʻlovlar jurnali**: oy boʻyicha barcha
   toʻlovlar → **Bekor qilish** (sabab majburiy): toʻlov oʻchmaydi, “Bekor qilingan” boʻlib qoladi va hisobdan chiqadi.
7. Oʻquvchi ismini bosing → **Toʻlov kartasi**: guruhlar boʻyicha oylar, balans, barcha toʻlovlar. Hisobotlardagi
   oʻquvchi kartasida ham **Toʻlov kartasi** tugmasi bor.
8. Har sahifada **Excel**. Bosh sahifada — shu oy tushumi va jami qarz. *Audit jurnali* → toifa **Toʻlovlar**.
9. **Oy oʻrtasida qoʻshilish:** yangi oʻquvchini guruhga qoʻshing — joriy oy uchun hisob qolgan mashgʻulotlar ulushiga
   qarab chiqadi (jadval boʻlmasa — qolgan kunlar ulushi). Guruhdan chiqarilsa, keyingi oylarga hisob chiqmaydi.

**Oʻqituvchi** (`demo.ustoz1`): guruh sahifasida **Toʻlov qarzdorlari** — faqat ism va necha oy, summalarsiz.
Toʻlovlar boʻlimi yoʻq.

**Oʻquvchi** (`demo.oquvchi1`): menyu → **Toʻlovlarim** — oylik hisoblari, balansi, toʻlovlari va kvitansiyasi.
Bekor qilingan toʻlovlar va boshqalarning maʼlumoti koʻrinmaydi.

**Izolyatsiya:** boshqa markaz admini toʻlovni koʻrmaydi va bekor qila olmaydi; toʻlovi bor guruhni oʻchirib
boʻlmaydi; `/admin/payments` ni ochgan oʻqituvchi/oʻquvchi oʻz sahifasiga qaytariladi, `/exports/payments` — 403.

## 11. 8-bosqichni sinash (onlayn testlar)

Migratsiyalar (`20261212075128_quizzes`, `…075205_quizzes_audit`) qoʻllangan. Test — darsdagi topshiriqning bir turi:
natija baholar jurnali, “Tekshirish” roʻyxati, hisobotlar va Excel'ga avtomatik tushadi.

**Oʻqituvchi** (`demo.ustoz1`, kurs oʻqituvchisi) yoki **admin**:
1. *Kurslar* → kurs → dars → **Topshiriqlar** kartasi → **Test qoʻshish** → nom → test muharriri ochiladi.
2. Savol qoʻshing: **Bitta toʻgʻri**, **Bir nechta toʻgʻri** (ball faqat toʻliq toʻgʻri toʻplamga), **Qisqa javob**
   (bir nechta qabul qilinadigan javob; harf/boʻsh joy farqi va `3,5 = 3.5` hisobga olinmaydi), **Ochiq javob**
   (qoʻlda baholanadi). Har savolga ball; matnda Markdown. **Savollarni saqlash** — test bali = ballar yigʻindisi.
3. Sozlamalar: ochilish/yopilish vaqti, vaqt chegarasi (daqiqa), urinishlar soni (eng yaxshisi hisoblanadi),
   savol va variantlarni aralashtirish, toʻgʻri javoblarni koʻrsatish (darhol / yopilgach / hech qachon),
   **Oʻquvchilarga ochiq** → **Saqlash**. Savolsiz testni nashr qilib boʻlmaydi.
4. Oʻquvchi boshlagandan keyin savollar qulflanadi (sozlamalar emas) — **Nusxa olish** yangi yashirin test yaratadi.
5. **Natijalar**: oʻquvchilar, har urinish bali, eng yaxshi ball; savollar tahlili (necha foiz toʻliq ball, oʻrtacha);
   **Excel** (3 varaq). Urinishni bosing → javoblar va toʻgʻri javoblar; ochiq savollarga ball + izoh →
   **Baholash**. **Bekor qilish** (sabab bilan, audit jurnalida) — urinish hisobdan chiqadi, oʻquvchi qayta ishlaydi.
6. Ochiq savolli test topshirilsa, **Tekshirish** roʻyxatida paydo boʻladi — bosilganda baholash sahifasi ochiladi.

**Oʻquvchi** (`demo.oquvchi1`): *Topshiriqlarim* → test → **Testni boshlash**. Taymer server vaqti boʻyicha;
javoblar 1,5 soniyada avtomatik saqlanadi (sahifani yangilasa ham yoʻqolmaydi, **Davom ettirish**). Vaqt tugasa —
avtomatik topshiriladi. **Yakunlash** → natija (sozlamaga koʻra toʻgʻri javoblar bilan). Toʻgʻri javoblar brauzerga
test davomida umuman yuborilmaydi.

**Tekshiruvlar:** ochilishdan oldin / yopilgandan keyin / urinishlar tugaganda boshlab boʻlmaydi; boshqa guruh
oʻqituvchisi natijani koʻrmaydi; oʻquvchi `quiz_questions` jadvalini oʻqiy olmaydi (RLS).

## 12. 9-bosqich: Telegram xabarnomalar

Migratsiyalar (`20261212091234_telegram`, `…091254_telegram_audit`) qoʻllangan. Bot tokeni hech qachon
bazaga yoki gitga yozilmaydi — faqat Vercel muhit oʻzgaruvchilarida.

**Sozlash (bir marta):**
1. Telegram'da **@BotFather** → `/newbot` → nom va `..._bot` bilan tugaydigan username. Bergan tokenni nusxalang.
2. Vercel → loyiha → *Settings → Environment Variables*: `TELEGRAM_BOT_TOKEN` = token (Sensitive);
   `CRON_SECRET` = kamida 16 belgili tasodifiy satr (Sensitive). Saqlang → *Deployments* → oxirgisi → **Redeploy**.
3. Super admin → *Sozlamalar* → **Telegram bot** kartasi: token ✓, bot nomi → **Webhookni oʻrnatish** → webhook ✓.
4. Kunlik ishlar (muddat eslatmasi, oyning 5-kuni qarz eslatmasi, oʻqituvchi/admin xulosasi) har kuni
   08:00 da (Toshkent) `vercel.json` dagi Cron orqali ishlaydi.

**Ulanish:** har kim *Profil* → **Telegram'ni ulash** → bot ochiladi → **Start**. Oʻquvchi profilida —
**Ota-ona uchun havola** (7 kun, bir martalik); admin ham *Telegram → Ulanishlar*da istalgan oʻquvchi uchun
havola oladi. Botda: `/settings` — xabar turlari, `/lang` — til, `/stop` — uzish. Oʻquvchi ota-ona ulanishini
uza olmaydi va jimlata olmaydi (faqat ota-onaning oʻzi yoki admin).

**Xabarlar:** davomat (kelmadi/kechikdi), baho va qayta ishlash, yangi topshiriq/test, toʻlov, dars bekor
qilindi/koʻchirildi/tiklandi — darhol; muddat, qarz, oʻqituvchi va admin xulosalari — har kuni ertalab.
Admin: *Telegram → Eʼlonlar* — butun markaz yoki guruhlar; oʻquvchi/ota-ona/oʻqituvchi; yetkazilganlar soni.
Audit jurnalida — **Telegram** toifasi.


## 13. 10-bosqich: Dasturlash arenasi

Migratsiyalar (`20261212164621_arena`, `…170630_arena_import`) qoʻllangan. Har mavzu: **darslik** (dars) →
**test** (100 savollik bazadan tasodifiy 20 ta, oʻtish — 60%) → **masalalar** (ketma-ket ochiladi).

- **Tekshiruv:** Judge0 CE maktab kompyuterida, tunnel orqali — `docs/judge0-setup.md`. Vercel'da `JUDGE0_URL`,
  `JUDGE0_TOKEN` (Sensitive). Yashirin testlar (`arena_tests`) REST orqali hech kimga koʻrinmaydi — faqat
  server (service_role) oladi. Natija faqat `arena_finish_submission` (service_role) orqali yoziladi.
- **Himoya:** toʻliq ekran, nusxa/joylashtirish va F5/F11/F12 bloki, fokus yoʻqolishi — qoidabuzarlik (serverda
  jurnal). Chegaradan oshsa sessiya serverda bloklanadi. Chiqish — maqsad (standart 5 masala) yoki guruhning
  **oʻqituvchi kodi** (bcrypt xesh). Ochiq sessiyada oʻquvchi ilovaning boshqa sahifalariga oʻta olmaydi.
- **Oʻyin:** XP va darajalar, unvonlar, tangalar, kunlik streak va himoya, 13 ta nishon, doʻkon (avatar, ramka,
  ism rangi), haftalik/oylik/umumiy reyting, maslahat (3 xatodan keyin bepul yoki 15 tanga).
- **Mazmun:** admin → *Arena* → **Mazmun paketlari** → *Import qilish* — kurs, 2 darslik, 2×100 savol, 75 masala va
  2786 yashirin test markazga yuklanadi. Kursga guruh biriktiring (*Kurslar* → kurs → *Guruhlar*).
- **Oʻqituvchi/admin:** natijalar jadvali (oʻquvchi × masala), yuborilgan kodlar, qoidabuzarliklar jurnali, faol
  sessiyalarni ochish/yakunlash, tanga sovrinlari, mavzu sozlamalari, guruh kodlari.

Masalalar manbasi — robocontest.uz (Beginner, Integer toʻplamlari; muallif Otabek Aralov Abduxamitovich). Har bir
masala uchun namuna yechim yozilib, barcha testlar unga solishtirilgan; darslikdagi kod misollari Python, C++,
Java va JavaScript'da ishga tushirib tekshirilgan.

## 14. 11-bosqich: Boolean, Boolean2, IF, If2 va tilga ajratilgan testlar

Migratsiya `20261212175605_quiz_languages` qoʻllangan.

- **Testda til tanlash:** savollar tillarga ajratilgan (`quiz_questions.language`: python, cpp, java, javascript;
  boʻsh — umumiy). Oʻquvchi testni boshlashda tilni tanlaydi; urinishga faqat shu til va umumiy savollardan
  tasodifiy 20 ta tushadi. Har mavzuda har til uchun 100 ta savol (30 umumiy + 70 tilga xos); kod savollari
  har tilda alohida yozilgan va javoblari dasturni ishga tushirib hisoblangan.
- **Yangi mavzular:** Boolean (40), Boolean2 (40), IF (53), If2 (31) — darslik, test bazasi, masalalar va
  yashirin testlar (jami 239 masala, 8920 test). Admin → *Arena* → «Mazmun paketlari» → **Yangilash**.
- **Tekshiruvchi:** `nocase` — soʻzli javoblarda katta-kichik harf farqlanmaydi (`yes` = `YES`).

