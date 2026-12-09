"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive" aria-hidden>
        <AlertTriangleIcon className="size-5" />
      </span>
      <h1 className="text-xl font-semibold">{m.errors.errorTitle}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{m.errors.errorText}</p>
      {error.digest ? <p className="font-mono text-xs text-muted-foreground">#{error.digest}</p> : null}
      <div className="flex gap-2">
        <Button onClick={reset}>{m.common.tryAgain}</Button>
        <Button asChild variant="outline">
          <Link href="/">{m.common.goHome}</Link>
        </Button>
      </div>
    </main>
  );
}
