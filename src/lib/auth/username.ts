import { AUTH_EMAIL_DOMAIN } from "@/lib/env";

/** Bazadagi profiles_username_format cheklovi bilan bir xil. */
export const USERNAME_PATTERN = /^[a-z0-9]+([._-][a-z0-9]+)*$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return username.length >= 3 && username.length <= 32 && USERNAME_PATTERN.test(username);
}

/** Supabase Auth email talab qiladi — foydalanuvchi uni hech qachon koʻrmaydi. */
export function usernameToEmail(username: string): string {
  return `${username}@${AUTH_EMAIL_DOMAIN}`;
}
