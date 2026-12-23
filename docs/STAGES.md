# Rivojlanish bosqichlari (Stages)

> Har bosqich 1–3 kunlik ish. Har bosqich oxirida: VERSION + CHANGELOG + `docs_check.py` + git tag.
>
> **Retrospektiv:** 1–16-bosqichlar shablon qabul qilinishidan oldin (2026-12-07 … 2026-12-16) bajarilgan.
> Versiyalar 2026-12-19 da berildi va teglar o'sha commitlarga qo'yildi. Bajarilgan bosqichlarning
> batafsil ro'yxati — `CHANGELOG.md`. Yangi bosqichlar shu fayl oxiriga qo'shiladi.

| Bosqich | Nomi | Versiya | Commit | Holat |
|---|---|---|---|---|
| 1–5 | Asos: auth, rollar, markazlar, kurslar, topshiriqlar, hisobotlar | 0.1.0 | e178842 | ✅ |
| 6 | Jadval, xonalar, davomat | 0.2.0 | 49e82fc | ✅ |
| 7 | Oylik to'lovlar | 0.3.0 | d148d2f | ✅ |
| 8 | Onlayn testlar | 0.4.0 | 8c507f8 | ✅ |
| 9 | Telegram xabarnomalar | 0.5.0 | 63b8cf0 | ✅ |
| 10 | Dasturlash arenasi | 0.6.0 | a26d92a | ✅ |
| 11 | Boolean va IF to'plamlari | 0.7.0 | 83fe130 | ✅ |
| — | "Xorazm" dizayn tizimi | 0.8.0 | 007fa3e | ✅ |
| 12 | For, While, Array; zaxira | 0.9.0 | 5e9e791 | ✅ |
| 13 | Arena himoyalari va rag'batlar | 0.10.0 | 0ce17e5 | ✅ |
| 14 | Nazoratlar: Formativ, BSB, ChSB | 0.11.0 | 37c4e3e | ✅ |
| 15 | Imtihon boshqaruvi, 4-BSB (6–11) | 0.12.0 | 5ae6de2 | ✅ |
| 15b | 2-ChSB demo testlar | 0.13.0 | dafbef8 | ✅ |
| 16 | Javoblar eksporti, 9-B imtihoni | 0.14.0 | 271c018 | ✅ |
| 16.1 | Yuklama tuzatishlari (fra1, plpgsql) | 0.14.1 | 9248e5f | ✅ |
| 16.2 | Imtihon qulfi tuzatishlari | 0.14.2 | c77bd95 | ✅ |
| — | Shablon ish tartibi | 0.15.0 | 71aa438 | ✅ |
| — | /api/health, login CAPTCHA | 0.16.0 | da14d5d | ✅ |
| 17 | Xavfsizlik + dars jadvali | 0.17.0 | 22485a2 | ✅ |
| 18.1 | Yuklama: tez ruxsat tekshiruvi | 0.17.1 | 6203896 | ✅ |
| 19 | Yangi navigatsiya | 0.18.0 | 4341dde | ✅ |

---

## Stage 17 — Dars jadvali va davomat (haqiqiy jadval) · 0.17.0 ✅ (2026-12-21, jadval 18.01.2027 dan)
**Maqsad:** maktabning haqiqiy dars jadvalini kiritish, o'qituvchi har darsda davomat belgilaydi, ota-onaga Telegram xabari boradi.
**Vazifalar:**
- [ ] Egadan jadvalni olish (sinf, kun, soat, xona) — `OPEN_QUESTIONS.md` #1
- [ ] 6, 7, 9, 10, 11-sinf guruhlarini yaratish va kurslarga bog'lash (#2)
- [ ] Jadvalni kiritish (seed yoki admin sahifasi orqali), to'qnashuvlar tekshiruvi
- [ ] Davomat → Telegram xabari oqimini haqiqiy guruhda sinash
**Tayyor deb hisoblanadi (Definition of Done):**
- [ ] har bir sinf jadvali saytda ko'rinadi, to'qnashuv yo'q
- [ ] pgTAP va vitest testlari o'tadi
- [ ] VERSION = 0.16.0, CHANGELOG yozildi, `git tag -a v0.16.0`
- [ ] o'zbekcha ishga tushirish va sinash yo'riqnomasi berildi

## Stage 18 — Yuklama: butun sinf bir vaqtda kirganda qotmasin · 0.17.1 (1-qadam), o'lchov kutilmoqda
**Boshlang'ich o'lchov (2026-12-19, pg_stat_statements):** my_course_progress o'rtacha 307 ms (maks 7.6 s), my_assignments 225 ms (maks 7.7 s), course_content_counts 339 ms (maks 5.1 s), kurslar ro'yxati 198–257 ms. Bo'sh paytda xuddi shu so'rov ~20 ms — sekinlik yuklama paytida bepul bazaning protsessori yetmasligidan.

**1-qadam (2026-12-22, lokal nusxa, 155 foydalanuvchi):** ruxsat funksiyalari plpgsql'ga o'tkazildi. O'quvchi bosh sahifasining barcha so'rovlari 24.0 → 5.4 ms; 30 mijoz bir vaqtda 425 → 103 ms, sekundiga 70 → 292 sahifa. Jonli bazaga 2026-12-22 10:29 da qo'llandi (demo o'quvchi, yuklamasiz: progress 1.3 ms, topshiriqlar 1.9 ms, jadval 0.9 ms); 132 foydalanuvchining kurs, guruh va topshiriq ko'rinishi mustaqil hisob bilan mos. Haqiqiy darsdagi o'lchov kutilmoqda.
**Sinov cheklovi:** login'da CAPTCHA bor, shuning uchun virtual o'quvchilar jonli saytga kira olmaydi. Jonli natija haqiqiy dars paytida pg_stat_statements orqali o'lchanadi.

## Stage 18 (eski reja) — Barqarorlik: /health va yuklama sinovi
**Maqsad:** butun sinf bir vaqtda imtihon ishlaganda sayt yiqilmasligiga ishonch hosil qilish.
**Vazifalar:**
- [x] `GET /api/health` — 200 va versiya (fc56bc3)
- [ ] 30 ta virtual o'quvchi bilan yuklama sinovi (test markazida)
- [ ] Natijaga qarab: Supabase tarifini oshirish yoki so'rovlarni yengillashtirish (#4)
**Tayyor deb hisoblanadi (Definition of Done):**
- [ ] /health deploydan keyin tekshiriladi (`DEPLOY.md`)
- [ ] yuklama sinovi natijasi `lessons.md` / `decisions.md` da
- [ ] VERSION = 0.17.0, CHANGELOG, tag

## Stage 19 — Yangi navigatsiya · 0.18.0 ✅ (2026-12-23)
**Maqsad:** menyu, yorliqlar va qidiruv zamonaviy, telefonda qulay va butun saytda bir xil bo'lsin.
**Vazifalar:**
- [x] Kompyuter: suzuvchi lajvard panel, guruhlangan bo'limlar, yig'iladigan holat, Ctrl+K qidiruv
- [x] Telefon: pastki menyu (4 bo'lim) va "Barcha bo'limlar" oynasi
- [x] Sahifa ichidagi yorliqlar, "orqaga" havolasi va sahifa raqamlari — bitta komponent
- [x] Test paytida navigatsiya yashirinadi
**Tayyor deb hisoblanadi (Definition of Done):**
- [x] 236 vitest testi, tsc, eslint va production build o'tadi
- [x] 13 sahifada avtomatik axe tekshiruvi (WCAG A/AA): 0 kamchilik
- [x] 4 rolning barcha bo'limlari 360 va 390 px da yon tomonga surilmaydi
- [x] mashq testi va himoyalangan testda qulf ham, qoidabuzarlik ham qayd etilmadi (lokal nusxa)
- [x] egasi ko'rib chiqdi va push'ga ruxsat berdi (2026-12-23 18:19)
- [ ] `v0.18.0` tegi GitHub'da
