# PRD — Product Requirements Document

> Faza 1 da birinchi versiya (nima va nega), Faza 3 da batafsil versiya.
> Stakeholder hal qilishi kerak bo'lgan savollar → `OPEN_QUESTIONS.md`. Taxminlar **ASSUMPTION** deb belgilanadi.

- **Versiya:** 1.0 · **Sana:** 2026-12-19 · **Holat:** retrospektiv (platforma 0.14.2 gacha qurilgan, hujjat keyin tiklandi)

> Bu PRD 2026-12-07 dan 2026-12-16 gacha chatdagi suhbatlar va qurilgan platforma asosida tiklandi.
> Yangi talab chiqqanda shu fayl yangilanadi.

## 1. Muammo
Al-Xorazmiy nomidagi ixtisoslashtirilgan maktab (Nukus filiali) informatika o'qituvchisi bir necha sinf
(5–11) bilan ishlaydi. Darslik, topshiriq, nazorat ishlari (Formativ, BSB, ChSB), baholar, davomat va
ota-onalar bilan aloqa turli joylarda yuritiladi: qog'oz, Telegram guruhlar, Google Forms, Excel.
Natijada:
- o'quvchi topshiriqlari va baholari bir joyda emas, nazorat jurnalini yig'ish ko'p vaqt oladi;
- testlarda o'quvchilar AI va boshqa oynalardan foydalanadi, nazorat qilish qiyin;
- olimpiadaga tayyorgarlik (masala yechish) uchun avtomatik tekshiruvchi va motivatsiya yo'q;
- ota-onalar farzandining davomati va baholarini o'z vaqtida bilmaydi.

## 2. Maqsad va muvaffaqiyat mezonlari
- Barcha sinflarning kurslari, nazoratlari va baholari bitta saytda; o'qituvchi chorak jurnalini bir bosishda ko'radi va Excel/Word'ga oladi.
- Avtomatik tekshiriladigan qismlar (test, qisqa javob, kod) o'qituvchi vaqtini tejaydi.
- Imtihon vaqtida himoya: boshqa oynaga o'tish, nusxa olish qayd etiladi va testni qulflaydi.
- Bir sinf (24+ o'quvchi) bir vaqtda kirganda sayt xatosiz ishlaydi.
- Metrikalar: nazoratni tekshirishga ketadigan vaqt; o'quvchilarning arenada yechgan masalalari; imtihon paytidagi xatolar soni (Vercel Logs).

## 3. Foydalanuvchilar (personas)
| Rol | Kim | Asosiy ehtiyoj |
|---|---|---|
| Super admin | Platforma egasi (informatika o'qituvchisi) | Markazlar, adminlar, sozlamalar, o'qish vaqti, progressni tiklash |
| Admin | Markaz (maktab) administratori | Foydalanuvchilar, guruhlar, jadval, to'lovlar, hisobotlar, Telegram |
| O'qituvchi | Fan o'qituvchisi | Kurs kontenti, topshiriq va testlar, baholash, nazoratni ochish/yopish, davomat |
| O'quvchi | 5–11-sinf o'quvchisi | Darslik, topshiriq, test, arena, o'z baholari va jadvali |
| Ota-ona | O'quvchining ota-onasi (saytga kirmaydi) | Telegram orqali davomat, baho va to'lov xabarlari |

## 4. Asosiy foydalanish ssenariylari (user stories)
- Men o'qituvchi sifatida nazorat ishini imtihon vaqtida ochmoqchiman va 60 daqiqadan keyin avtomatik yopilishini xohlayman, chunki Original variant oldindan ko'rinmasligi kerak.
- Men o'qituvchi sifatida har o'quvchining javoblarini alohida sahifada (Word) olmoqchiman, chunki ularni chop etib tekshiraman va saqlayman.
- Men o'quvchi sifatida darslikni o'qib, testdan o'tib, masalalarni ketma-ket yechmoqchiman va tanga/XP yig'moqchiman.
- Men admin sifatida guruh bo'yicha ota-onalar uchun QR taklifnoma chop etmoqchiman, chunki ular Telegram'da xabar olsin.
- Men super admin sifatida bitta o'quvchiga darslik o'qish vaqtini kamaytirmoqchiman.

## 5. Funksional talablar
| ID | Talab | Muhimlik |
|---|---|---|
| F1 | Login + parol bilan kirish, ochiq ro'yxatdan o'tish yo'q, birinchi kirishda parol almashtirish | Must |
| F2 | Rollar: super admin, admin, o'qituvchi, o'quvchi; har bir ruxsat serverda (RLS) | Must |
| F3 | Kurs → modul → mavzu → dars; video, materiallar, Markdown matn | Must |
| F4 | Topshiriqlar: fayl/matn, muddat, urinishlar, rubrika bilan baholash | Must |
| F5 | Testlar: bitta/ko'p tanlov, qisqa javob (avtomatik), ochiq javob (qo'lda) | Must |
| F6 | Nazoratlar: Formativ 10, BSB 50, ChSB 40, chorak jurnali | Must |
| F7 | Imtihon boshqaruvi: qo'lda ochish (N daqiqa), yopish, yashirish | Must |
| F8 | Test himoyasi: boshqa oyna / nusxa → qulf, o'qituvchi kodi yoki tugma bilan ochiladi | Must |
| F9 | Javoblarni eksport: Excel va Word (har o'quvchi alohida sahifa) | Should |
| F10 | Dars jadvali, xonalar, davomat | Should |
| F11 | Oylik to'lovlar, chegirmalar, qarzdorlar | Should |
| F12 | Telegram xabarnomalar (o'quvchi, ota-ona, o'qituvchi, admin) | Should |
| F13 | Dasturlash arenasi: avtomatik kod tekshiruvi, o'yin elementlari | Should |
| F14 | Hisobotlar, audit jurnali, Excel eksport | Should |
| F15 | Uch til: o'zbek (lotin), rus, ingliz | Should |

## 6. Nofunksional talablar
- **Xavfsizlik:** maxfiy kalitlar faqat serverda; har bir ruxsat bazada (RLS + RPC); audit jurnali.
- **Yuklama:** bir sinf (24–36 o'quvchi) bir vaqtda kirib test ishlaganda xatosiz ishlashi kerak.
- **Til:** uz (asosiy), ru, en. Sanalar va vaqtlar — Toshkent vaqti.
- **Qurilmalar:** maktab kompyuterlari (Windows 11, brauzer) va telefonlar.
- **Narx:** bepul tariflar (Vercel Hobby, Supabase Free) — iloji boricha.

## 7. Doiradan tashqari (Out of scope)
- Onlayn to'lov (Click/Payme) — hozircha yo'q.
- Ochiq ro'yxatdan o'tish va ommaviy kurslar.
- Video qo'ng'iroqlar / jonli darslar.

## 8. Ekranlar / sahifalar ro'yxati
Batafsil marshrutlar ro'yxati — `README.md` (Papka tuzilmasi). Asosiylari: kirish, rol bosh sahifalari,
kurslar va dars, topshiriqlar, testlar, nazoratlar jurnali, imtihon boshqaruvi, arena, jadval, to'lovlar,
hisobotlar, audit, Telegram, platforma sozlamalari.

## 9. Texnik yo'nalish
Batafsil: `ARCHITECTURE.md`, `decisions.md`.

## 10. Xavf va taxminlar
- **Bepul baza kuchsiz:** 15.12 da 24 o'quvchi bir vaqtda kirganda so'rovlar vaqt chegarasidan chiqdi (`lessons.md`). Imtihonlarni guruh-guruh boshlash tavsiya qilinadi.
- **ASSUMPTION:** 9–11-sinflarda o'quvchi faqat bitta yo'nalishda (yo'nalish guruhi orqali).
- **ASSUMPTION:** 2-ChSB demo javob kaliti hujjatlarda yo'q edi, AI tuzdi; o'qituvchi tasdiqladi (2026-12-14).
