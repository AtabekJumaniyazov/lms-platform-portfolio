import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { homeForRole } from "@/lib/auth/roles";
import { m } from "@/i18n";

/**
 * Bosh sahifa faqat yoʻnaltiradi. Odatda proxy buni JWT'dagi rol boʻyicha
 * oldinroq bajaradi; bu yerda — rolni bazadan oʻqib (zaxira yoʻl).
 */
export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <RoleRedirect />
    </Suspense>
  );
}

async function RoleRedirect(): Promise<null> {
  const user = await requireUser();
  redirect(homeForRole(user.role));
}

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-muted-foreground" aria-busy="true">
      <Loader2Icon className="size-6 animate-spin" aria-hidden />
      <span className="sr-only">{m.common.loading}</span>
    </div>
  );
}
