"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Nusxalash tugmasi: bosilgach 2 soniya "nusxalandi" belgisini koʻrsatadi. */
export function CopyButton({
  value,
  label = m.common.copy,
  showLabel = false,
  className,
  variant = "outline",
}: {
  value: string;
  label?: string;
  showLabel?: boolean;
  className?: string;
  variant?: "outline" | "ghost" | "default" | "secondary";
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      type="button"
      variant={variant}
      size={showLabel ? "default" : "icon"}
      className={cn(!showLabel && "size-9", className)}
      onClick={async () => {
        if (await copyText(value)) setCopied(true);
        else toast.error(m.common.copyFailed);
      }}
      aria-label={showLabel ? undefined : copied ? m.common.copied : label}
      title={copied ? m.common.copied : label}
    >
      {copied ? <CheckIcon className="text-success" /> : <CopyIcon />}
      {showLabel ? (copied ? m.common.copied : label) : null}
    </Button>
  );
}
