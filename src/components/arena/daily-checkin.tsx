"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { dailyCheckinAction } from "@/lib/arena/checkin";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

/** Oʻquvchi kuniga bir marta kirganda tanga oladi (server idempotent; bu yerda faqat ortiqcha soʻrovni kamaytirish). */
export function DailyCheckin({ userId }: { userId: string }) {
  useEffect(() => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date());
    const key = `lms-checkin:${userId}`;
    try {
      if (window.localStorage.getItem(key) === day) return;
    } catch {
      // saqlash imkoni boʻlmasa ham server takrorlanishdan himoyalaydi
    }
    void dailyCheckinAction().then((r) => {
      if (!r) return;
      try {
        window.localStorage.setItem(key, day);
      } catch {
        // eʼtiborsiz
      }
      if (r.awarded > 0) {
        toast.success(format(m.arena.dailyBonus, { coins: r.awarded, day: r.day, next: r.next }), { duration: 6000 });
      }
    });
  }, [userId]);
  return null;
}
