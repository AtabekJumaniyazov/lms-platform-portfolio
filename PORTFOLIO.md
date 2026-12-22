# Portfolio: LMS — Al-Xorazmiy maktabi (Nukus filiali) uchun o'quv platformasi

> Bu faylni **o'zingiz** yozasiz. AI faqat savol beradi va matnni silliqlashga yordam beradi.
> Ish beruvchi "nima qurdingiz?" emas, "**nimani o'rgandingiz va qanday fikrlaysiz?**" deb qiziqadi.

## 1. Bir jumlada
Bu platforma maktab o'qituvchilari va o'quvchilari uchun topshiriqlar, testlar va baho jadvallari muammosini hal qiladi: qog'oz testlar va Excel shablonlar o'rniga hammasi bitta saytda.

## 2. Havolalar
- Jonli sayt: https://lms-platform-mocha.vercel.app
- Repo (ochiq portfolio nusxasi): https://github.com/AtabekJumaniyazov/lms-platform-portfolio
- Dizayn: `DESIGN.md` ("Xorazm" dizayn tizimi)
- Demo video (1–2 daqiqa): <URL>

## 3. Mening rolim va jarayon
**Nega kerak edi.** Oldin faqat ixtisoslashgan fanlarni ko'ra olar edik. Baholar Excel shablonda, testlar qog'ozda edi: ularni printerdan chiqarish, keyin baholab Excelga kiritish ko'p vaqt olardi. Endi barcha fanlarni aniq boshqaramiz va topshiriqlarni ham shu saytdan beramiz.

**Kim uchun.** Maktabimizda 5–11-sinflar (a, b, c), 21 ta sinf, taxminan 450 o'quvchi va 45 dan ortiq o'qituvchi foydalanishi mumkin.

**Mening rolim.** Asosiy g'oyalarni va talablarni o'zim berdim, AI ularni bajardi. Har bir bosqichni o'zim sinab ko'rdim, keyin o'quvchilarda sinadim.

## 4. Texnik qarorlar
| Qaror | Nima tanladim | Nega | Muqobil |
|---|---|---|---|
| Stack | Next.js 16 + TypeScript | Bitta tilda ham sayt, ham server; har push'da avtomatik deploy | Django + VPS (serverni o'zim saqlashim kerak edi) |
| Ma'lumotlar bazasi | Supabase (Postgres + RLS) | Ruxsatlar bazaning o'zida tekshiriladi; auth va fayllar bitta bepul xizmatda | Firebase (SQL va murakkab hisobotlar qiyin) |
| Hosting | Vercel, `fra1` (Frankfurt) | Bepul; baza ham Frankfurtda — har so'rov tezroq | Boshqa hudud (15.12 da sekinlikka sabab bo'ldi) |
| Kod tekshiruvi | onlinecompiler.io (Judge0 API) | Maktabda doim yoniq kompyuter kerak emas | O'zimiz o'rnatgan Judge0 |
| Login himoyasi | Cloudflare Turnstile | Parolni API orqali taxmin qilishni yopadi, bepul | Faqat sayt ichidagi cheklov (chetlab o'tilardi) |

Batafsil: `docs/decisions.md`

## 5. Nimani o'rgandim (eng muhim bo'lim)

> *5–7-bo'limlar egasining iltimosi bilan loyiha jurnallari asosida yozildi va egasi tomonidan tekshirilib tasdiqlandi (2026-12-21).*

> `ai-log/LEARNING.md` dan eng muhim 3–5 tasini tanlang va o'z so'zlaringiz bilan yozing.

1. **Himoya hujumchi chetlab o'ta olmaydigan joyda bo'lishi kerak.** Login'dagi "5 xato — 15 daqiqa kutish" faqat bizning sahifada ishlardi; Supabase'ga to'g'ridan-to'g'ri so'rov yuborib uni chetlab o'tish mumkin edi. Shuning uchun ruxsatlar bazada (RLS) tekshiriladi, CAPTCHA tokenini esa Supabase o'zi tekshiradi. Qayerda: `supabase/migrations/`, `src/components/turnstile.tsx`.
2. **Sayt va baza yaqin bo'lishi kerak.** Funksiyalar Gonkongda, baza Frankfurtda edi — har so'rov uzoq yo'l bosib o'tardi. Bir sinf bir vaqtda kirganda sayt sekinlashdi. Hududni `fra1` ga ko'chirish va tez-tez chaqiriladigan funksiyalarni plpgsql'ga o'tkazish so'rovni 0.9 s dan 0.18 s gacha tezlashtirdi. Qayerda: `vercel.json`, `docs/decisions.md`.
3. **RLS qatorni himoya qiladi, ustunni emas.** O'quvchi o'z test urinishini ko'ra olishi kerak, lekin har savol bo'yicha balini emas. Buning uchun ustun darajasidagi ruxsat (column grant) kerak bo'ldi. Qayerda: `supabase/migrations/20261221054221_security_hardening.sql`.
4. **Versiya va orqaga qaytish.** Har bosqich — versiya (0.1.0 … 0.17.1), CHANGELOG va teg. Xato chiqsa, Vercel'da oxirgi ishlagan versiyaga bir daqiqada qaytish mumkin; baza esa alohida migratsiya bilan qaytadi. Qayerda: `docs/DEPLOY.md`.
5. **Haqiqiy foydalanuvchida sinash.** Imtihon himoyasi testlarda to'g'ri ishladi, lekin haqiqiy sinfda sahifani yangilash ham "chiqib ketish" deb sanalib, testlar qulflandi. Endi muhim imkoniyatni avval kichik guruhda sinab ko'raman.

## 6. AI bilan qanday ishladim
- Loyiha qanchaga tushdi: noma'lum — Claude ilovasi token sonini ko'rsatmaydi (`ai-log/COSTS.md`); Claude obunasi orqali.
- Promptlar soni: 52 ta (2026-12-19 dan, jurnal yuritila boshlangandan beri), o'rtacha baho: 3.5 (birinchi kun) → 4.2 (oxirgi kun) (`ai-log/PROGRESS.md`). Eng zaif tomonim — cheklovlarni aytish (2.5 → 3.8).
- Eng yaxshi promptim va nega: "ochirdim va push qil" (5/5) — holatni ham, ruxsatni ham bitta qisqa xabarda berdim, AI darhol to'g'ri ishni qildi.
- AI xato qilgan joy va men uni qanday topdim: CAPTCHA'ni yoqish bo'yicha AI barcha qadamlarni birdaniga berdi. Men Supabase'dagi sozlamani saytdagi kod yangilanishidan oldin yoqdim va hech kim kira olmay qoldi. Men "kira olmadim" deb yozdim, AI Supabase loglaridan sababni topdi ("no captcha_token found"), CAPTCHA o'chirildi va kirish tiklandi. Saboq `docs/lessons.md` ga yozildi: tashqi sozlamani faqat kod saytda ishlayotgani tekshirilgandan keyin yoqish va qadamlarni bittadan berish.

## 7. Qiyinchiliklar
**15-dekabr, 9-B Sun'iy intellekt imtihoni.** 24 o'quvchi bir vaqtda kirdi va taxminan 12:50–13:10 oralig'ida sayt sekinlashdi, yuzlab so'rovlar vaqt chegarasidan chiqdi. Sabablar: sayt funksiyalari bazadan uzoq hududda edi va bepul bazaning protsessori yetmadi. O'sha kuni funksiyalar Frankfurtga ko'chirildi va eng ko'p chaqiriladigan so'rovlar tezlashtirildi; shundan keyin xato takrorlanmadi.

Xuddi shu imtihonda 24 urinishdan 22 tasi qulflanib qoldi. Sabab: sahifani yangilash va sichqonchaning o'ng tugmasi ham "imtihondan chiqish" deb hisoblangan. Ertasi kuni bu tuzatildi, "vaqtni uzaytirish" boshlangan urinishlarga ham ta'sir qiladigan qilindi va o'quvchilar imtihonni qaytadan ishlaydigan bo'ldi.

Xulosa: butun sinf bir vaqtda kiradigan imtihondan oldin yuklama sinovi kerak, imtihon himoyasini esa sahifani yangilash, yopish va o'ng tugma bilan alohida sinab ko'rish kerak. Bu ikkalasi `docs/lessons.md` ga yozildi va yuklama bo'yicha alohida bosqich ochildi. Uning birinchi qadami (0.17.1) sinov nusxasida bosh sahifa so'rovlarini 24 ms dan 5.4 ms gacha tezlashtirdi.

## 8. Keyingi qadam
Keyingi loyihalarda ikki bo'shliqni to'ldirmoqchiman:
- **Mobil ilova** — shu platformaning mavjud API'si bilan ishlaydigan o'quvchi ilovasi (React Native yoki Flutter): mobil interfeys, internetsiz ishlash, do'konga chiqarish.
- **Ma'lumotlar tahlili** — o'quvchilar natijalari bo'yicha dashboard: ma'lumot oqimi (pipeline), rejalashtirilgan hisoblash, grafiklar.
