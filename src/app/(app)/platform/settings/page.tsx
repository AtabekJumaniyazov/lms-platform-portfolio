import { notFound } from "next/navigation";
import { PageHeader, formatDateTime } from "@/components/page";
import { SettingsForm } from "@/components/settings/settings-form";
import { TelegramStatusCard } from "@/components/telegram/telegram-pages";
import { requireRole } from "@/lib/auth/session";
import { getAppSettings } from "@/lib/settings/data";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.settings.title }));

export default async function PlatformSettingsRoute() {
  await requireRole("super_admin");
  const settings = await getAppSettings();
  if (!settings) notFound();
  const s = m.settings;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={s.title} description={s.subtitle} />
      <p className="text-xs text-muted-foreground">
        {format(s.lastUpdated, { date: formatDateTime(settings.updatedAt) })}
        {settings.updatedBy ? ` · ${settings.updatedBy}` : ""}
      </p>
      {/* Saqlangandan keyin forma bazadagi (normallashtirilgan) qiymatlar bilan qayta ochiladi */}
      <SettingsForm
        key={settings.updatedAt}
        initial={{
          platformName: settings.platformName,
          maxUploadMb: String(settings.maxUploadMb),
          maxVideoMb: String(settings.maxVideoMb),
          allowedExtensions: settings.allowedExtensions.join(", "),
          videoCompletePercent: String(Math.round(settings.videoCompleteRatio * 100)),
          loginMaxFailures: String(settings.loginMaxFailures),
          loginLockMinutes: String(settings.loginLockMinutes),
          loginIpMaxFailures: String(settings.loginIpMaxFailures),
          attendanceEditDays: String(settings.attendanceEditDays),
        }}
      />
      <TelegramStatusCard />
    </div>
  );
}
