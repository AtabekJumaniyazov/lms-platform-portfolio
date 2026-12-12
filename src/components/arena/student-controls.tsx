"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CoinsIcon, PlayIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buyItemAction, equipItemAction, startArenaSessionAction } from "@/lib/arena/actions";
import { m } from "@/i18n";

export function StartArenaButton({ setId }: { setId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await startArenaSessionAction(setId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          router.push(`/arena/play/${setId}`);
        })
      }
    >
      <PlayIcon className="size-4" />
      {m.arena.startArena}
    </Button>
  );
}

export function ShopButton({
  itemKey,
  price,
  state,
  affordable,
}: {
  itemKey: string;
  price: number;
  state: "buy" | "owned" | "equipped" | "max";
  affordable: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const a = m.arena;

  if (state === "equipped") {
    return (
      <Button size="sm" variant="secondary" disabled className="w-full">
        {a.equipped}
      </Button>
    );
  }
  if (state === "max") {
    return (
      <Button size="sm" variant="outline" disabled className="w-full">
        {a.freezeFull}
      </Button>
    );
  }
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? m.mutations.unknown);
      else {
        toast.success(okText);
        router.refresh();
      }
    });
  if (state === "owned") {
    return (
      <Button size="sm" variant="outline" className="w-full" disabled={pending} onClick={() => run(() => equipItemAction(itemKey), a.equippedToast)}>
        {a.equip}
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      className="w-full"
      disabled={pending || !affordable}
      onClick={() => run(() => buyItemAction(itemKey), a.bought)}
    >
      <CoinsIcon className="size-3.5" />
      {price}
    </Button>
  );
}
