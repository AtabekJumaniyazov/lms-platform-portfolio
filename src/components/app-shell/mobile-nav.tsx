"use client";

import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/lib/auth/roles";
import { m } from "@/i18n";
import { NavLinks } from "./nav-links";

export function MobileNav({
  role,
  organizationName,
  brandName,
}: {
  role: Role;
  organizationName: string | null;
  brandName: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={m.common.openMenu}>
          <MenuIcon />
        </Button>
      </SheetTrigger>
      <SheetContent closeLabel={m.common.back} className="gap-6 p-4">
        <SheetTitle asChild>
          <div className="px-2 pt-1">
            <Brand name={brandName} />
          </div>
        </SheetTitle>
        <SheetDescription className="sr-only">{m.common.menu}</SheetDescription>
        <NavLinks role={role} onNavigate={() => setOpen(false)} />
        {organizationName ? (
          <p className="mt-auto truncate px-3 text-xs text-muted-foreground">{organizationName}</p>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
