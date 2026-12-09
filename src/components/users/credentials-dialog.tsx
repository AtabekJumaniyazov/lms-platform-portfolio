"use client";

import { KeyRoundIcon, DownloadIcon, TriangleAlertIcon } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Credentials } from "@/lib/users/types";
import { m } from "@/i18n";

const u = m.users;

function loginUrl(): string {
  return typeof window === "undefined" ? "/login" : `${window.location.origin}/login`;
}

function asText(list: Credentials[]): string {
  const blocks = list.map((c) => `${c.fullName}\n${u.username}: ${c.username}\n${u.tempPassword}: ${c.password}`);
  return `${blocks.join("\n\n")}\n\n${u.loginPage}: ${loginUrl()}`;
}

/** CSV katagi: qoʻshtirnoq va formula inʼyeksiyasidan himoya (=, +, -, @ bilan boshlansa). */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(list: Credentials[]) {
  const header = [u.fullName, u.username, u.tempPassword].map(csvCell).join(",");
  const rows = list.map((c) => [c.fullName, c.username, c.password].map(csvCell).join(","));
  // BOM (U+FEFF) — Excel UTF-8'ni (oʻ, gʻ) toʻgʻri ochishi uchun
  const bom = String.fromCharCode(0xfeff);
  const blob = new Blob([bom + [header, ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${u.csvFileName}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Field({ id, label, value, mono }: { id: string; label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          value={value}
          className={mono ? "font-mono tracking-wide" : undefined}
          onFocus={(event) => event.currentTarget.select()}
        />
        <CopyButton value={value} label={`${label}: ${m.common.copy}`} />
      </div>
    </div>
  );
}

/**
 * Yangi yoki tiklangan kirish maʼlumotlari. Parol faqat shu oynada koʻrinadi:
 * u hech qayerda saqlanmaydi va qayta koʻrsatilmaydi.
 */
export function CredentialsDialog({
  credentials,
  description,
  warning,
  failures,
  onClose,
}: {
  credentials: Credentials[] | null;
  description: string;
  warning?: string;
  failures?: string[];
  onClose: () => void;
}) {
  const list = credentials ?? [];
  const single = list.length === 1 ? list[0] : null;

  return (
    <Dialog open={credentials !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className={single ? "max-w-md" : "max-w-2xl"} onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRoundIcon className="size-5 text-primary" aria-hidden /> {u.credentialsTitle}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {single ? (
          <div className="grid gap-4">
            <p className="font-medium">{single.fullName}</p>
            <Field id="cred-username" label={u.username} value={single.username} />
            <Field id="cred-password" label={u.tempPassword} value={single.password} mono />
          </div>
        ) : (
          <div className="max-h-[50vh] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">{u.fullName}</th>
                  <th className="px-3 py-2 font-medium">{u.username}</th>
                  <th className="px-3 py-2 font-medium">{u.tempPassword}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.userId} className="border-t">
                    <td className="px-3 py-2">{c.fullName}</td>
                    <td className="px-3 py-2 font-mono text-xs">{c.username}</td>
                    <td className="px-3 py-2 font-mono text-xs tracking-wide">{c.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {failures && failures.length > 0 ? (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertDescription>
              <ul className="list-disc space-y-0.5 pl-4">
                {failures.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        {warning ? (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription className="text-foreground">{warning}</AlertDescription>
          </Alert>
        ) : null}

        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription className="text-foreground">{u.credentialsOnce}</AlertDescription>
        </Alert>

        <DialogFooter>
          {list.length > 1 ? (
            <Button type="button" variant="outline" onClick={() => downloadCsv(list)}>
              <DownloadIcon /> {u.downloadCsv}
            </Button>
          ) : null}
          {list.length > 0 ? <CopyButton value={asText(list)} label={u.copyAll} showLabel /> : null}
          <Button type="button" onClick={onClose}>
            {u.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
