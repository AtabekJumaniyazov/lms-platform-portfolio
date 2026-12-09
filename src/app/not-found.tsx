import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";

export default function NotFound() {
  return (
    <Suspense>
      <NotFoundContent />
    </Suspense>
  );
}

/** Matnlar foydalanuvchi tilida boʻlishi uchun soʻrov vaqtida chiziladi. */
async function NotFoundContent() {
  await connection();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-semibold tracking-tight text-primary">404</p>
      <h1 className="text-xl font-semibold">{m.errors.notFoundTitle}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{m.errors.notFoundText}</p>
      <Button asChild>
        <Link href="/">{m.common.goHome}</Link>
      </Button>
    </main>
  );
}
