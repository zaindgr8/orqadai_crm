import type { Package } from "@/server/db/schema";
import type { PackageOption } from "./access-form";

export const packageOption = (p: Package): PackageOption => ({
  id: p.id, name: p.name, products: p.products, modules: p.engageModules.length ? p.engageModules : ["whatsapp", "calls"],
  autoListing: p.autoListing, seats: p.seats, months: p.months, annualPrice: p.annualPrice,
});
