"use client";

import { useEffect, useRef } from "react";

// Cloudflare Turnstile ("I am not a robot") for forms that send a password to
// Supabase Auth. Supabase checks the token itself (Auth > Bot protection), so a
// password cannot be guessed by calling the Auth API directly.
// Without NEXT_PUBLIC_TURNSTILE_SITE_KEY nothing is rendered and forms work as before.

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export const turnstileEnabled = SITE_KEY !== "";

/** Renders the widget and a hidden `captchaToken` input. Change `resetKey` after each submit: a token works once. */
export function Turnstile({ resetKey }: { resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    if (!turnstileEnabled || !box.current) return;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current || widget.current) return;
        widget.current = api.render(box.current, {
          sitekey: SITE_KEY,
          language: "auto",
          callback: (token: string) => input.current && (input.current.value = token),
          "expired-callback": () => input.current && (input.current.value = ""),
          "error-callback": () => input.current && (input.current.value = ""),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (widget.current && window.turnstile) {
      if (input.current) input.current.value = "";
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  if (!turnstileEnabled) return null;
  return (
    <div className="flex justify-center">
      <div ref={box} />
      <input ref={input} type="hidden" name="captchaToken" defaultValue="" />
    </div>
  );
}
