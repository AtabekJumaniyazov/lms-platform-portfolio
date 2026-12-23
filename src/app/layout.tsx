import type { Viewport } from "next";
import { RAIL_SCRIPT } from "@/components/app-shell/rail-script";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { defaultLocale, m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";
import { getPlatformName } from "@/lib/settings/data";
import { format } from "@/lib/utils";
import "@fontsource-variable/onest";
import "@fontsource-variable/alegreya";
import "./globals.css";

export const generateMetadata = localizedMetadata(async () => {
  const name = await getPlatformName();
  return {
    title: { default: format(m.meta.title, { name }), template: `%s · ${name}` },
    description: m.meta.description,
    robots: { index: false, follow: false },
  };
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1226" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={defaultLocale} suppressHydrationWarning>
      <body className="min-h-dvh">
        <script dangerouslySetInnerHTML={{ __html: RAIL_SCRIPT }} />
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
