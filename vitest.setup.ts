import { AsyncLocalStorage } from "node:async_hooks";

// Next.js server muhitidagi kabi: soʻrov konteksti (cookies) AsyncLocalStorage orqali.
// next modullari yuklanishidan oldin oʻrnatiladi — i18n testlari tilni shu orqali aniqlaydi.
(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage = AsyncLocalStorage;
