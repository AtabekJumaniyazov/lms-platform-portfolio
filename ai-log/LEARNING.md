# Bilim bo'shliqlari jurnali (Learning log)

> AI siz so'ramagan texnik qaror qilganda yoki siz bilmagan narsa chiqqanda shu yerga yozadi.
> Bu fayl portfoliongizning eng qimmatli qismi: u nimani **o'rganganingizni** ko'rsatadi.
> `savol` buyrug'i bilan `needs review` mavzulari bo'yicha o'zingizni tekshiring.

<!-- Format:
## YYYY-MM-DD — <Mavzu> (masalan: SQLite va PostgreSQL)
- **Faza / stage:**
- **Qaror / vaziyat:** nima bo'ldi
- **Nega:** oddiy tilda tushuntirish
- **Muqobil:** nima tanlanmadi va qachon u yaxshiroq bo'lardi
- **Tekshiruv savoli:** ...
- **Holat:** needs review | understood
-->

## 2026-12-19 — Semantik versiyalash (SemVer) va git tag
- **Faza / stage:** shablonni qabul qilish (0.15.0)
- **Qaror / vaziyat:** o'tgan 38 commitga retrospektiv versiyalar berildi (0.1.0 … 0.14.2) va har bir release commitiga `git tag -a` qo'yildi.
- **Nega:** versiya "qaysi holat ishlagan edi?" degan savolga javob beradi. Xato chiqsa, `v0.14.1` ga qaytish oson; CHANGELOG esa har versiyada nima o'zgarganini aytadi. MINOR (0.x.0) — yangi imkoniyat, PATCH (0.0.x) — tuzatish.
- **Muqobil:** versiyasiz faqat commit hash bilan ishlash — kichik loyihada mumkin, lekin foydalanuvchi va o'qituvchilarga "qaysi versiya" deb aytib bo'lmaydi.
- **Tekshiruv savoli:** 9-B imtihonidagi qulf xatosini tuzatish nega 0.15.0 emas, 0.14.2 bo'ldi?
- **Holat:** understood (2026-12-22: birinchi savolda adashdi, tushuntirishdan keyin yangi misolda to'g'ri javob berdi)

## 2026-12-19 — Rollback: kod va baza alohida qaytadi
- **Faza / stage:** shablonni qabul qilish (docs/DEPLOY.md)
- **Qaror / vaziyat:** DEPLOY.md da ikki xil orqaga qaytarish yozildi: Vercel Instant Rollback (kod) va yangi migratsiya / zaxiradan tiklash (baza).
- **Nega:** Vercel eski deployni bir daqiqada qaytaradi, lekin baza migratsiyasi o'zi qaytmaydi. Eski kod yangi bazada (yoki aksincha) ishlamasligi mumkin.
- **Muqobil:** butun zaxirani ishlab turgan bazaga qo'yish — oxirgi kunning barcha javoblari yo'qoladi, shuning uchun faqat alohida bazaga tiklab, keraklisini ko'chiramiz.
- **Tekshiruv savoli:** kodni Vercel'da orqaga qaytardingiz, lekin keyingi push xatoni yana olib keldi. Nega va nima qilish kerak edi?
- **Holat:** understood (2026-12-22: "faqat sayt kodi qaytadi, baza o'zgarmaydi" — to'g'ri)

## 2026-12-19 — Prompt hook faqat CLI vositalarda ishlaydi
- **Faza / stage:** shablonni qabul qilish
- **Qaror / vaziyat:** `ai-log/raw/` ni hook yozadi (Claude Code, Codex, Gemini CLI). Claude ilovasida (claude.ai) hook ishlamaydi, shuning uchun prompt `ai-log/sessions/` ga so'zma-so'z ko'chiriladi.
- **Nega:** hook — vosita har prompt oldidan ishga tushiradigan skript; claude.ai sizning repo sozlamalaringizni o'qimaydi.
- **Muqobil:** loyihada Claude Code (terminal) bilan ishlash — unda raw jurnal avtomatik to'ladi.
- **Tekshiruv savoli:** `ai-log/raw/` va `ai-log/sessions/` ning farqi nima?
- **Holat:** needs review

## 2026-12-21 — Himoya qayerda turishi kerak (CAPTCHA)
- **Faza / stage:** xavfsizlik tuzatishi (mustaqil tekshiruvdan keyin)
- **Qaror / vaziyat:** login cheklovi faqat bizning saytda edi; Supabase Auth API'ga to'g'ridan-to'g'ri murojaat qilib, uni chetlab o'tish mumkin edi. Cloudflare Turnstile qo'shildi, tokenni Supabase o'zi tekshiradi.
- **Nega:** himoya hujumchi chetlab o'ta olmaydigan joyda bo'lishi kerak. Publishable kalit ochiq, shuning uchun Supabase'ga istalgan odam so'rov yubora oladi — tekshiruv ham o'sha yerda bo'lishi shart.
- **Muqobil:** faqat o'zimizning cheklov (chetlab o'tiladi); hCaptcha (rasmli topishmoq — sinf bir vaqtda kirganda sekin).
- **Tekshiruv savoli:** nega CAPTCHA tokenini bizning server emas, Supabase tekshiradi?
- **Holat:** needs review

## 2026-12-21 — Ustun darajasidagi ruxsat (column grant)
- **Faza / stage:** 0.17.0 xavfsizlik
- **Qaror / vaziyat:** o'quvchi `quiz_attempts` jadvalidan butun qatorni o'qiy olardi, jumladan `results` (har savol bali). Endi `grant select (ustunlar ro'yxati)` bilan faqat kerakli ustunlar ochiq; ballar faqat RPC orqali, test sozlamasiga qarab beriladi.
- **Nega:** RLS "qaysi qatorlarni" ko'rishni hal qiladi, "qaysi ustunlarni" emas. Qatorning bir qismi maxfiy bo'lsa, ustun ruxsati yoki RPC kerak.
- **Muqobil:** natijalarni alohida jadvalga ko'chirish (ko'proq o'zgarish, bir xil natija).
- **Tekshiruv savoli:** RLS siyosati to'g'ri bo'lsa ham, nega o'quvchi `results` ustunini ko'ra olardi?
- **Holat:** needs review

## 2026-12-21 — Sayt va baza bir hududda (latency)
- **Faza / stage:** 0.14.1 (retrospektiv), savol rejimi
- **Qaror / vaziyat:** Vercel funksiyalari Gonkong (hkg1) dan Frankfurt (fra1) ga ko'chirildi; baza Frankfurtda (eu-central-1).
- **Nega:** bitta sahifa bazaga 5–10 marta murojaat qiladi; har murojaat Gonkong–Frankfurt yo'lida ~200 ms. Bir hududda bu ~1–2 ms.
- **Muqobil:** bazani ko'chirish (yangi loyiha va ma'lumot ko'chirish kerak edi).
- **Tekshiruv savoli:** sahifa bazaga 8 marta murojaat qilsa va har biri 200 ms bo'lsa, faqat yo'lga qancha vaqt ketadi?
- **Holat:** needs review (2026-12-21: egasi javob bera olmadi, tushuntirildi)

## 2026-12-23 — Litsenziya: pullik komponentni ochiq repoga qo'yib bo'lmaydi
- **Faza / stage:** Stage 19 (0.18.0)
- **Qaror / vaziyat:** codexrui.com komponentlari o'rniga navigatsiya noldan yozildi.
- **Nega:** saytda ko'ringan kod "bepul" degani emas. Har bir kutubxona yoki shablonning litsenziyasi bor: MIT kabi ochiq litsenziyalar nusxalashga ruxsat beradi, CodeXr litsenziyasi esa kodni ochiq GitHub repoga qo'yishni taqiqlaydi. Bizning portfolio nusxasi ochiq.
- **Muqobil:** litsenziyani sotib olib, kodni faqat yopiq repoda ishlatish; yoki MIT litsenziyali kutubxona (Radix — bizda bor).
- **Tekshiruv savoli:** internetdan yoqqan komponentni loyihaga qo'shishdan oldin birinchi nimani tekshirasiz?
- **Holat:** needs review

## 2026-12-23 — CSS grid: ustun nega ekrandan chiqib ketadi
- **Faza / stage:** Stage 19 (0.18.0)
- **Qaror / vaziyat:** o'qituvchi bosh sahifasi telefonda yon tomonga surilardi. 48 ta grid'ga `grid-cols-1` qo'shildi, yangi test buni qo'riqlaydi.
- **Nega:** ustun yozilmasa, uning kengligi `auto` bo'ladi va ichidagi eng uzun matndan torayolmaydi. `grid-cols-1` = `minmax(0, 1fr)`: ustun ekran kengligidan oshmaydi, uzun matn esa "…" bilan qisqaradi.
- **Muqobil:** sahifaga `overflow-x: hidden` qo'yish — xatoni yashiradi, tugmaning bir qismi ko'rinmay qoladi.
- **Tekshiruv savoli:** nega `lg:grid-cols-2` ning o'zi telefon uchun yetarli emas?
- **Holat:** needs review
