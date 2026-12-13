"use server";

import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// Kunlik kirish tangasi. Sana va miqdor serverda (arena_daily_checkin) hisoblanadi; takroriy chaqiruv xavfsiz.

export type CheckinResult = { awarded: number; day: number; streak: number; next: number };

export async function dailyCheckinAction(): Promise<CheckinResult | null> {
  await requireRole("student");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_daily_checkin");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  return {
    awarded: Number(o.awarded) || 0,
    day: Number(o.day) || 0,
    streak: Number(o.streak) || 0,
    next: Number(o.next) || 0,
  };
}
