"use client";

import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";
import { useRail } from "./rail";

/** Chap panelni yigʻish / yoyish (faqat kompyuterda). Holat brauzerda eslab qolinadi. */
export function RailToggle() {
  const [rail, toggle] = useRail();
  const label = rail ? m.nav.expand : m.nav.collapse;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-expanded={!rail}
      aria-label={label}
      title={label}
      className="exam-hide-proctored -ml-2 hidden rounded-full text-muted-foreground lg:inline-flex"
    >
      {rail ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
    </Button>
  );
}
