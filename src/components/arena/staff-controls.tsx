"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CodeIcon, CoinsIcon, KeyRoundIcon, LockOpenIcon, SquareIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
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
import {
  awardCoinsAction,
  importArenaPackAction,
  setGroupCodeAction,
  staffSessionAction,
  updateArenaSetAction,
} from "@/lib/arena/actions";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

const a = () => m.arena;

export function GroupCodeButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <KeyRoundIcon className="size-4" />
        {a().setCode}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{format(a().setCodeTitle, { group: groupName })}</DialogTitle>
            <DialogDescription>{a().codeHelp}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await setGroupCodeAction(groupId, code);
                if (!res.ok) {
                  toast.error(res.error);
                  return;
                }
                toast.success(a().codeSaved);
                setCode("");
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <Label htmlFor={`code-${groupId}`}>{a().newCode}</Label>
            <Input
              id={`code-${groupId}`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              minLength={6}
              maxLength={16}
              pattern="[A-Za-z0-9]{6,16}"
              required
            />
            <p className="text-xs text-muted-foreground">{a().codeFormat}</p>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {m.common.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SessionButtons({ sessionId, locked, studentName }: { sessionId: string; locked: boolean; studentName: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1">
      {locked ? (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await staffSessionAction(sessionId, "unlock");
              if (!res.ok) toast.error(res.error);
              else {
                toast.success(a().unlocked);
                router.refresh();
              }
            })
          }
        >
          <LockOpenIcon className="size-4" />
          {a().unlockSession}
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
        <SquareIcon className="size-4" />
        {a().endSession}
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={a().endSession}
        description={format(a().endSessionConfirm, { name: studentName })}
        confirmLabel={a().endSession}
        destructive
        onConfirm={async () => {
          const res = await staffSessionAction(sessionId, "end");
          if (res.ok) router.refresh();
          return res.ok ? { ok: true } : res;
        }}
      />
    </div>
  );
}

export function AwardButton({ studentId, courseId, studentName }: { studentId: string; courseId: string; studentName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [coins, setCoins] = useState("10");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="icon" variant="ghost" className="size-7" title={a().award} onClick={() => setOpen(true)}>
        <CoinsIcon className="size-4 text-zar" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{a().awardTitle}</DialogTitle>
            <DialogDescription>{studentName}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await awardCoinsAction(studentId, courseId, Number(coins), note);
                if (!res.ok) {
                  toast.error(res.error);
                  return;
                }
                toast.success(a().awarded);
                setOpen(false);
                setNote("");
                router.refresh();
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`coins-${studentId}`}>{a().coinsAmount}</Label>
              <Input
                id={`coins-${studentId}`}
                type="number"
                min={-500}
                max={500}
                step={1}
                value={coins}
                onChange={(e) => setCoins(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`note-${studentId}`}>{a().awardNoteLabel}</Label>
              <Input
                id={`note-${studentId}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                minLength={2}
                maxLength={300}
                required
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {a().award}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SetSettingsForm({
  setId,
  initial,
}: {
  setId: string;
  initial: { isPublished: boolean; quizPassPercent: number; sessionGoal: number; lockAfterViolations: number };
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const num = (key: "quizPassPercent" | "sessionGoal" | "lockAfterViolations") => ({
    value: String(v[key]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [key]: Number(e.target.value) }),
  });
  return (
    <form
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateArenaSetAction(setId, v);
          if (!res.ok) toast.error(res.error);
          else {
            toast.success(a().saved);
            router.refresh();
          }
        });
      }}
    >
      <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={v.isPublished}
          onChange={(e) => setV({ ...v, isPublished: e.target.checked })}
        />
        {a().isPublished}
      </label>
      <div className="space-y-1.5">
        <Label htmlFor="pass">{a().passPercent}</Label>
        <Input id="pass" type="number" min={0} max={100} required {...num("quizPassPercent")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="goal">{a().goalLabel}</Label>
        <Input id="goal" type="number" min={1} max={50} required {...num("sessionGoal")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lock">{a().lockAfter}</Label>
        <Input id="lock" type="number" min={1} max={20} required {...num("lockAfterViolations")} />
      </div>
      <div className="flex items-end">
        <Button type="submit" disabled={pending}>
          {m.common.save}
        </Button>
      </div>
    </form>
  );
}

export function ViewCodeButton({ title, language, source }: { title: string; language: string; source: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="icon" variant="ghost" className="size-7" title={a().viewCode} onClick={() => setOpen(true)}>
        <CodeIcon className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{language}</DialogDescription>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto rounded-md border bg-muted/50 p-3 font-mono text-sm">{source}</pre>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PackImportButton({ packKey, installed }: { packKey: string; installed: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Button size="sm" variant={installed ? "outline" : "default"} onClick={() => setConfirm(true)}>
        {installed ? a().updatePack : a().importPack}
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={installed ? a().updatePack : a().importPack}
        description={installed ? a().updatePackConfirm : a().importPackConfirm}
        confirmLabel={installed ? a().updatePack : a().importPack}
        onConfirm={async () => {
          const res = await importArenaPackAction(packKey);
          if (!res.ok) return res;
          toast.success(format(a().imported, { n: res.data.problems }));
          if (res.data.quizSkipped) toast.info(a().importedQuizSkipped);
          router.refresh();
          return { ok: true };
        }}
      />
    </>
  );
}
