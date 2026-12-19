# Research

> Faza 2. Har bir fakt manba havolasi va tekshirilgan sana bilan. Faktlar va fikrlar alohida.

- **Sana:** 2026-12-19 (retrospektiv)

> **Diqqat:** loyihaning tadqiqot bosqichi alohida hujjatsiz, qurish paytida chatda o'tgan.
> Bu yerda faqat o'sha paytda tekshirilgan va loyihada ishlatilgan narsalar yozildi. Narxlar va limitlar
> har oy o'zgaradi: katta qarordan oldin havolalarni qayta tekshiring va sanani yangilang.
> Yangi tadqiqot (masalan, Supabase tarifini oshirish, OPEN_QUESTIONS #4) shu faylga qo'shiladi.

## 1. O'xshash loyihalar
| Loyiha | Havola | Nimasi yaxshi | Nimasi yomon (bizning holat uchun) |
|---|---|---|---|
| Moodle | https://moodle.org | To'liq LMS, test va baholash | O'rnatish va saqlash og'ir, o'zbekcha interfeys va BSB/ChSB jurnali yo'q |
| Google Classroom | https://classroom.google.com | Bepul, oddiy | Har o'quvchiga Google akkaunt kerak, imtihon himoyasi va kod tekshiruvi yo'q |
| Codeforces / acm.timus | https://codeforces.com | Kuchli kod tekshiruvi | Maktab sinfi, darslik va baholar bilan bog'lanmaydi |

## 2. Qiyin qismlar va ularni hal qilish usullari
- **Kod tekshiruvi:** Judge0 CE (o'zimiz o'rnatish, `docs/judge0-setup.md`) yoki Judge0-mos xizmat (onlinecompiler.io). Tanlov: `decisions.md` 2026-12-13.
- **Imtihon himoyasi:** brauzerda `visibilitychange`, `blur`, copy/paste hodisalari; qulf serverda saqlanadi. Cheklov: brauzer to'liq nazorat qila olmaydi, bu faqat qiyinlashtiradi.
- **Word eksport:** `docx` npm paketi (v9) — serverda .docx yaratadi.

## 3. Stack va vositalar
| Variant | Afzalligi | Kamchiligi | Narx / bepul limit | Manba |
|---|---|---|---|---|
| Next.js + Supabase + Vercel | Bitta TS kod, RLS, auth, storage, push'da deploy | Bepul bazada CPU kam | Bepul tariflar (limitlarni tekshiring) | https://supabase.com/pricing, https://vercel.com/pricing |
| Django + VPS | To'liq nazorat | Serverni o'zingiz saqlaysiz | VPS oylik to'lov | — |
| Firebase | Tez boshlash | SQL va murakkab hisobotlar qiyin | Bepul limit bor | https://firebase.google.com/pricing |

## 4. AI modellar / API lar
Platformada AI API ishlatilmaydi. Kontent (testlar, javob kalitlari) Claude yordamida tayyorlanib, o'qituvchi tekshiradi.

## 5. Tavsiya (fikr)
Bir maktab uchun bepul tariflar yetarli, lekin imtihon kunlari bazaga yuklama tushadi. Keyingi katta qarordan
oldin Supabase Pro va yuklama sinovini solishtirish kerak (Stage 18).

## Manbalar
- [Supabase pricing](https://supabase.com/pricing) — havola, narxlar qayta tekshirilmagan (2026-12-19)
- [Vercel pricing](https://vercel.com/pricing) — havola, narxlar qayta tekshirilmagan (2026-12-19)
- [Judge0 CE](https://github.com/judge0/judge0) — 2026-12-13 da o'rnatish yo'riqnomasi uchun ishlatilgan
- [docx (npm)](https://www.npmjs.com/package/docx) — 2026-12-15
