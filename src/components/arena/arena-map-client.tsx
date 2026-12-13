"use client";

import dynamic from "next/dynamic";

/** Three.js faqat brauzerda: xarita server tomonda chizilmaydi (oʻrnida boʻsh joy qoladi). */
export const ArenaMapClient = dynamic(() => import("./arena-map").then((mod) => mod.ArenaMap), {
  ssr: false,
  loading: () => <div className="h-[320px] rounded-lg border bg-gradient-to-b from-accent/70 to-zar-soft/40 sm:h-[360px]" />,
});
