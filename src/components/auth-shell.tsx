import { Brand, BrandMark } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { AuthSky } from "@/components/three/auth-sky";
import { ThemeToggle } from "@/components/theme-toggle";
import { getPlatformName } from "@/lib/settings/data";
import { m } from "@/i18n";

/**
 * Kirish va parol sahifalari uchun umumiy koʻrinish. Chapda — Xiva tungi osmoni va
 * 3D usturlob (faqat keng ekranda), ostida girih naqshi; oʻngda — ganch rangli forma.
 * Matnli boʻlgani uchun soʻrov vaqtida chiziladi — foydalanuvchi tanlagan tilda.
 */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const platformName = await getPlatformName();
  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <aside className="dark relative hidden overflow-hidden bg-lajvard-deep text-foreground lg:flex lg:flex-col lg:justify-between">
        {/* Girih — usturlob ortidagi koshin devor, pastga qarab soʻnadi */}
        <div
          aria-hidden
          className="girih pointer-events-none absolute inset-0 text-firuza opacity-[0.13] [--girih-size:88px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,transparent_10%,var(--lajvard-deep)_75%)]"
        />
        <AuthSky className="absolute inset-0" />

        <div className="relative p-10">
          <Brand inverted name={platformName} className="text-white" />
        </div>

        <div className="auth-rise relative max-w-xl p-10 pt-0">
          <h2 className="font-display text-[2.75rem] leading-[1.08] font-semibold text-balance text-white">
            {m.auth.brandTitle}
          </h2>
          <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#c6d2ec]">{m.auth.brandText}</p>
          <ul className="mt-7 space-y-3">
            {m.auth.brandFeatures.map((feature) => (
              <li key={feature} className="flex items-center gap-3 text-sm text-[#dbe4f6]">
                <BrandMark className="size-3.5 shrink-0 text-zar-bright" />
                {feature}
              </li>
            ))}
          </ul>
          <div aria-hidden className="girih-frieze mt-10 text-zar-bright/60" />
          <p className="mt-4 text-xs text-[#8d9cc0]">© {platformName}</p>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between p-4 lg:justify-end">
          <Brand className="min-w-0 lg:hidden" name={platformName} />
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>
        <div aria-hidden className="girih-frieze mx-6 text-primary/30 lg:hidden" />
        <div className="flex flex-1 items-center justify-center px-6 pt-8 pb-16">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </main>
    </div>
  );
}
