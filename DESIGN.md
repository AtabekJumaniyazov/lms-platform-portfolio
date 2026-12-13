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
| `firuza` / `success` | `#0b7a78` | `#45c7c0` | bajarildi, yechildi, muvaffaqiyat |
| `zar` (usturlob jezi) | `#8f6414` | `#e3b45b` | **faqat** oʻyin mukofotlari: XP, tanga, daraja |
| `lajvard-deep` | `#0f2a5c` | `#0a1838` | kirish paneli, sovrin foni |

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
