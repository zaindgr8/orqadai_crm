import { z } from "zod";
import { MODULES, type ModuleKey } from "@/engage/lib/auth/modules";
import { LIVE_PRODUCTS, type ProductKey } from "./products";

const Fields = z.object({
  name: z.string().trim().max(120).default(""),
  packageId: z.union([z.uuid(), z.literal("").transform(() => null)]).default(null),
  products: z.array(z.enum(LIVE_PRODUCTS as [ProductKey, ...ProductKey[]])).min(1, "Pick at least one product"),
  modules: z.array(z.enum(MODULES)),
  autoListing: z.boolean(),
  seats: z.coerce.number("Enter the number of seats").int("Seats must be a whole number").min(1, "At least 1 seat").max(5000, "At most 5,000 seats"),
  /** The last day, Dubai time. */
  accessUntil: z
    .string()
    .trim()
    .default("")
    .transform((v) => (v === "" ? null : new Date(`${v}T23:59:59+04:00`)))
    .refine((d) => d === null || !Number.isNaN(d.getTime()), "Enter a valid date"),
  annualPrice: z
    .string()
    .trim()
    .default("")
    .transform((v) => (v === "" ? null : Number(v.replace(/[,\s]/g, ""))))
    .pipe(z.number("Enter the price as a number").int("Enter the price without fils").min(0).max(1_000_000_000).nullable()),
  adminNote: z.string().trim().max(2000).default("").transform((v) => v || null),
});
export type Access = z.infer<typeof Fields>;

/** Reads the admin panel's "package and access" fields. */
export function parseAccess(fd: FormData): { data: Access } | { error: string } {
  const r = Fields.safeParse({
    ...Object.fromEntries(fd),
    products: fd.getAll("products"),
    modules: fd.getAll("modules"),
    autoListing: fd.get("autoListing") === "on",
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form" };
  const data = r.data;
  if (!data.products.includes("engage")) return { data: { ...data, modules: [] as ModuleKey[], autoListing: false } };
  if (!data.modules.length) return { error: "Pick at least one part of Engage" };
  return { data };
}
