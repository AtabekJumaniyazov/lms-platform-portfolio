import { z } from "zod";
import { m } from "@/i18n";
import { TELEGRAM_CATEGORIES } from "@/lib/telegram/render";
import { idSchema } from "./users";

const t = () => m.telegram.web;

export const mutedSchema = z
  .array(z.enum(TELEGRAM_CATEGORIES))
  .max(TELEGRAM_CATEGORIES.length)
  .transform((list) => [...new Set(list)].sort());

export const announcementSchema = z
  .object({
    body: z
      .string({ error: () => t().bodyInvalid })
      .transform((s) => s.replace(/\r\n/g, "\n").trim())
      .pipe(z.string().min(1, { error: () => t().bodyInvalid }).max(3000, { error: () => t().bodyInvalid })),
    scope: z.enum(["all", "groups"], { error: () => m.mutations.invalidValue }),
    groupIds: z.array(idSchema).max(200).transform((ids) => [...new Set(ids)]),
    audience: z
      .array(z.enum(["student", "parent", "teacher"]))
      .transform((list) => [...new Set(list)])
      .refine((list) => list.length > 0, { error: () => t().audienceRequired }),
  })
  .superRefine((value, ctx) => {
    if (value.scope === "groups" && value.groupIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["groupIds"], message: t().groupsRequired });
    }
  });
