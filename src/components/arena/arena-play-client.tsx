"use client";

import dynamic from "next/dynamic";

// Arena faqat brauzerda chiziladi: kod, til va himoya holati brauzer xotirasidan oʻqiladi
export const ArenaPlayClient = dynamic(() => import("./arena-play").then((mod) => mod.ArenaPlay), {
  ssr: false,
  loading: () => <div className="h-dvh animate-pulse bg-muted/30" />,
});
