import { CheckCircle2Icon } from "lucide-react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { getPlatformName } from "@/lib/settings/data";
import { m } from "@/i18n";

/**
 * Kirish va parol sahifalari uchun umumiy koʻrinish. Matnli boʻlgani uchun soʻrov vaqtida
 * (dinamik qism ichida) chiziladi — foydalanuvchi tanlagan tilda.
 */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const platformName = await getPlatformName();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-primary p-10 text-white lg:flex lg:flex-col lg:justify-between dark:bg-[oklch(0.3_0.12_266)]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_top_left,black_20%,transparent_70%)]"
        />
        <Brand inverted className="relative" name={platformName} />
        <div className="relative max-w-md space-y-6">
          <h2 className="text-3xl leading-tight font-semibold text-balance">{m.auth.brandTitle}</h2>
          <p className="text-base leading-relaxed text-white/80">{m.auth.brandText}</p>
          <ul className="space-y-3">
            {m.auth.brandFeatures.map((feature) => (
              <li key={feature} className="flex items-center gap-3 text-sm text-white/90">
                <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
                {feature}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">© {platformName}</p>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between p-4 lg:justify-end">
          <Brand className="min-w-0 lg:hidden" name={platformName} />
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </main>
    </div>
  );
}
