"use client";

import { useSyncExternalStore } from "react";
import { RAIL_KEY } from "./rail-script";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isRail = () => document.documentElement.dataset.nav === "rail";

export function useRail(): [rail: boolean, toggle: () => void] {
  const rail = useSyncExternalStore(subscribe, isRail, () => false);
  return [rail, toggleRail];
}

function toggleRail() {
  const next = !isRail();
  if (next) document.documentElement.dataset.nav = "rail";
  else delete document.documentElement.dataset.nav;
  try {
    localStorage.setItem(RAIL_KEY, next ? "rail" : "full");
  } catch {
    // saqlab boʻlmasa ham joriy sahifada ishlaydi
  }
  listeners.forEach((listener) => listener());
}
