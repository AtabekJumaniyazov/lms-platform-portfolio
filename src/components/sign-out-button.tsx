import { LogOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";

/** JavaScript'siz ham ishlaydi: oddiy POST forma. */
export function SignOutButton({ className, variant = "ghost" }: { className?: string; variant?: "ghost" | "outline" }) {
  return (
    <form action="/auth/signout" method="post" className={className}>
      <Button type="submit" variant={variant} className="w-full">
        <LogOutIcon /> {m.common.signOut}
      </Button>
    </form>
  );
}
