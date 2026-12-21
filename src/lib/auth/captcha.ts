/** Turnstile token from the form, passed to Supabase Auth (which verifies it). Undefined when the widget is off. */
export function captchaOptions(formData: FormData): { captchaToken: string } | undefined {
  const token = formData.get("captchaToken");
  return typeof token === "string" && token.length > 0 && token.length <= 4096 ? { captchaToken: token } : undefined;
}
