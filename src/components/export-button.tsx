import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";

/**
 * Excel faylini yuklab olish. Oddiy havola (Link emas): javob — fayl, sahifa emas.
 * Ruxsat va maʼlumotlar doirasini /exports/* route'lari serverda (sessiya + RLS) tekshiradi.
 */
export function ExportButton({ href }: { href: string }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={href} download title={m.exports.downloadHint}>
        <DownloadIcon /> {m.exports.download}
      </a>
    </Button>
  );
}
