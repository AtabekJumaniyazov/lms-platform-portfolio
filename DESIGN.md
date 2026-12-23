# Dizayn tizimi — "Xorazm"

Platforma Al-Xorazmiy nomidagi maktab uchun. Vizual dunyo — Xiva (Ichan qalʼa):
ganch devor, lajvard va firuza koshinlar, jez usturlob. Kunduzgi rejim — ganch va
koshin, tungi rejim — Xiva osmoni.

## Ranglar (`src/app/globals.css`)

| Token | Kunduz | Tun | Maʼnosi |
|---|---|---|---|
| `background` (ganch) | `#f1f3ef` | `#0c1226` | sahifa foni |
| `foreground` (siyoh) | `#162036` | `#e7ebf3` | matn |
| `primary` (lajvard) | `#1c4c9c` | `#8ab0f5` | asosiy amal, tanlangan holat |
| `firuza` | `#0b7a78` | `#45c7c0` | koshin bezagi, arena minoralari |
| `success` | `#096c6a` | `#45c7c0` | bajarildi, yechildi, muvaffaqiyat (matn) |
| `zar` (usturlob jezi) | `#8f6414` | `#e3b45b` | **faqat** oʻyin mukofotlari: XP, tanga, daraja |
| `lajvard-deep` | `#0f2a5c` | `#0a1838` | kirish paneli, sovrin foni |
| `sidebar` | `#0f2a5c` | `#121d40` | navigatsiya: chap panel va telefondagi pastki menyu |

Barcha matn ranglari fon va karta ustida WCAG AA (≥4.5:1) — hisoblab tekshirilgan.
Grafik seriyalari (`series-1..4`) alohida, dataviz validatoridan oʻtgan; oʻzgartirilmaydi.

## Shriftlar

- **Onest** — interfeys va matn (lotin, oʻzbekcha "ʻ" va kirill bor).
- **Alegreya** — faqat sahifa sarlavhalari, kirish sarlavhasi, daraja raqami (`font-display`).
- Kod — CodeMirror'ning oʻz monospace shrifti.

Ikkalasi ham npm (`@fontsource-variable/*`) orqali oʻz serverimizdan beriladi.

## Bezak

Yagona naqsh — sakkiz qirrali yulduz va xoch (xotam) girihi: `.girih` (fon) va
`.girih-frieze` (ingichka koshin tasma). Rang matn rangidan olinadi. Tamgʻa — oʻsha
yulduz (`BrandMark`). Boshqa bezak qoʻshilmaydi.

## Navigatsiya

- **Kompyuter (≥1024px)** — chetdan ajralgan lajvard panel (`Sidebar`). Boʻlimlar guruhlarga boʻlingan, faol boʻlim —
  ganch rangli plitka. Panel ikonkalargacha yigʻiladi, holat brauzerda qoladi. Past ekranda qatorlar ixchamlashadi.
- **Telefon va planshet** — pastki menyu (`Dock`): rol uchun toʻrt asosiy boʻlim va "Menyu". Til va mavzu ham shu oynada.
- **Qidiruv** — yuqori qatordagi maydon yoki Ctrl+K (`CommandMenu`): barcha boʻlimlar va bir nechta amal.
- **Sahifa ichida** — faqat `TabNav` (yorliqlar), `BackLink` (orqaga) va `Pagination`. Yangi turdagi yorliqlar qoʻshilmaydi.
- **Belgi** — sakkiz qirrali yulduz: boʻlim almashganda bir qadam (45°) aylanib siljiydi, sahifa kutilganda aylanib turadi.
- **Test paytida** pastki menyu va qidiruv yashirinadi, himoyalangan testda chap panel ham (`.exam-hide`, `.exam-hide-proctored`).
- Bosilgan boʻlim darhol faol koʻrinadi, sahifa kelishini kutmaydi. Harakat 240–320 ms, `prefers-reduced-motion` da yoʻq.

## 3D va harakat

Uchta joyda, har biri bitta "muallif lahzasi":

1. **Kirish sahifasi** — jez usturlob (Three.js). Halqa oʻrnashadi → rete aylanib keladi
   → yulduzlar paydo boʻladi (GSAP). Faqat ≥1024px ekranda yuklanadi.
2. **Arena xaritasi** — mavzular minora koʻrinishida; yechilgan ulush firuza/lajvard
   koshin bilan qoplanadi, tugagan mavzu tepasi jez. Minoralar yoʻl tartibida koʻtariladi.
   Yorliqlar — oddiy havolalar (klaviatura, ekran oʻquvchi).
3. **Yangi daraja** — jez girih yulduzi aylanib keladi, daraja raqami yulduz oʻrnashishi
   bilan yangisiga oʻtadi.

Qoidalar: ish sahifalarida (jadval, forma, admin) sahifa ochilish animatsiyasi yoʻq;
oʻtishlar 150–250 ms. Har bir 3D sahna ekrandan chiqsa yoki tab yashirilsa toʻxtaydi.
`prefers-reduced-motion` — harakatsiz bitta kadr. WebGL boʻlmasa sahifa 3D'siz ishlaydi.
