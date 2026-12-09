import type { NextRequest } from "next/server";
import type { SearchParams } from "@/lib/data/filters";

/** Route handler soʻrovidagi query parametrlari — sahifalardagi kabi filtr funksiyalari uchun. */
export function searchParamsOf(request: NextRequest): SearchParams {
  const params: SearchParams = {};
  for (const [key, value] of request.nextUrl.searchParams) {
    if (!(key in params)) params[key] = value;
  }
  return params;
}
