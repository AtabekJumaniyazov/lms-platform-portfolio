"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

const AstrolabeScene = dynamic(() => import("./astrolabe-scene").then((mod) => mod.AstrolabeScene), {
  ssr: false,
});

const QUERY = "(min-width: 1024px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** 3D usturlob faqat keng ekranda (panel koʻrinadigan joyda) yuklanadi — telefonda batareya va trafik tejaladi. */
export function AuthSky({ className }: { className?: string }) {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  return wide ? <AstrolabeScene className={className} /> : null;
}
