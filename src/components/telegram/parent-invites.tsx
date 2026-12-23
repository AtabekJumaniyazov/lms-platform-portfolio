"use client";

import { useState, useTransition } from "react";
import { Loader2Icon, PrinterIcon, QrCodeIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { createParentInvitesAction, type ParentInvite } from "@/lib/telegram/actions";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

const t = () => m.telegram.web;

/** Guruh boʻyicha ota-ona taklifnomalari: tayyorlash va chop etish (A4 ga 6 ta). */
export function ParentInvites({ groups }: { groups: { id: string; name: string }[] }) {
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ group: string; expiresAt: string; items: ParentInvite[] } | null>(null);

  function create() {
    startTransition(async () => {
      const r = await createParentInvitesAction(groupId);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setResult({ group: r.group, expiresAt: r.expiresAt, items: r.items });
      toast.success(format(t().invitesDone, { n: r.items.length }));
    });
  }

  const until = result?.expiresAt ? new Date(result.expiresAt).toLocaleDateString("ru-RU") : "";

  return (
    <div className="space-y-6">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCodeIcon className="size-4 text-muted-foreground" aria-hidden /> {t().invitesTitle}
          </CardTitle>
          <CardDescription>{t().invitesHint}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t().invitesGroup}</span>
            <NativeSelect value={groupId} onChange={(e) => setGroupId(e.target.value)} className="min-w-48">
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button onClick={create} disabled={pending || !groupId}>
            {pending ? <Loader2Icon className="animate-spin" /> : <QrCodeIcon />} {t().invitesCreate}
          </Button>
          {result && result.items.length > 0 ? (
            <Button variant="outline" onClick={() => window.print()}>
              <PrinterIcon /> {t().invitesPrint}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {result ? (
        result.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t().invitesNone}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-0">
            {result.items.map((item) => (
              <article
                key={item.username}
                className="flex break-inside-avoid gap-4 rounded-lg border p-4 print:rounded-none print:border-dashed print:p-5"
              >
                <div
                  className="size-32 shrink-0 bg-white p-1 [&>svg]:size-full"
                  aria-hidden
                  dangerouslySetInnerHTML={{ __html: item.qr }}
                />
                <div className="min-w-0 space-y-1.5 text-sm">
                  <p className="font-semibold">{t().invitesSlipTitle}</p>
                  <p>{format(t().invitesSlipFor, { name: item.name, group: result.group })}</p>
                  <p className="text-xs text-muted-foreground print:text-black">{t().invitesSlipText}</p>
                  <p className="break-all font-mono text-[10px] text-muted-foreground print:text-black">{item.url}</p>
                  <p className="text-xs text-muted-foreground print:text-black">
                    {format(t().invitesValid, { date: until })}
                    {item.parents > 0 ? (
                      <span className="print:hidden"> · {format(t().invitesLinked, { n: item.parents })}</span>
                    ) : null}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
