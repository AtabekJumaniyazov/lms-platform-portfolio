"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Box = { x: number; y: number; w: number; h: number };

/** Boshqa sahifadagi oʻsha yorliqlar qatori ham belgini eski joyidan siljitishi uchun. */
const remembered = new Map<string, Box>();

/**
 * Faol band ortida siljiydigan belgi. `[data-nav-active]` elementining oʻrni oʻlchanib, konteynerga
 * CSS oʻzgaruvchilari sifatida yoziladi (--ind-x, --ind-y, --ind-w, --ind-h); harakatni CSS bajaradi.
 * React holati ham, animatsiya kutubxonasi ham kerak emas. Oʻlchangach konteyner `data-placed` oladi —
 * ungacha (server HTML'i) faol band oʻz foni bilan koʻrinadi.
 */
export function useIndicator<T extends HTMLElement>(active: string | null, memory?: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;

    const write = (box: Box) => {
      root.style.setProperty("--ind-x", `${box.x}px`);
      root.style.setProperty("--ind-y", `${box.y}px`);
      root.style.setProperty("--ind-w", `${box.w}px`);
      root.style.setProperty("--ind-h", `${box.h}px`);
    };

    const place = () => {
      const el = root.querySelector<HTMLElement>("[data-nav-active]");
      if (!el || el.offsetWidth === 0) {
        delete root.dataset.placed;
        return;
      }
      const box: Box = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      if (root.dataset.placed === undefined) {
        // Birinchi marta: eski joy maʼlum boʻlsa oʻsha yerdan siljiydi, boʻlmasa harakatsiz qoʻyiladi
        write((memory ? remembered.get(memory) : undefined) ?? box);
        root.getBoundingClientRect();
        root.dataset.placed = "";
      }
      write(box);
      if (memory) remembered.set(memory, box);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    return () => observer.disconnect();
  }, [active, memory]);

  return ref;
}

/**
 * Bosilgan havola darhol faol koʻrinadi, sahifa kelishini kutmaydi. `base` (joriy sahifa yoki faol
 * yorliq) oʻzgarishi bilan niyat oʻz-oʻzidan bekor boʻladi.
 */
export function useIntent(base: string) {
  const [state, setState] = useState<{ base: string; target: string | null }>({ base, target: null });
  if (state.base !== base) setState({ base, target: null });
  return {
    intent: state.base === base ? state.target : null,
    setIntent: (target: string) => setState({ base, target }),
  };
}
