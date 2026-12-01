import { z } from "zod";
import * as schema from "../db/schema";

/** Body for POST /api/v1/leads (website forms, portals, Zapier). Field names are kept stable for existing setups. */
export const LeadBody = z
  .object({
    name: z.string().trim().min(1).max(200),
    phone: z.string().max(40).optional().nullable(),
    email: z.email().max(200).optional().nullable(),
    source: z.enum(schema.leadSourceEnum.enumValues).optional(),
    purpose: z.enum(schema.purposeEnum.enumValues).optional(),
    propertyType: z.string().max(80).optional().nullable(),
    area: z.string().max(120).optional().nullable(),
    bedrooms: z.number().int().min(0).max(20).optional().nullable(),
    budgetMin: z.number().int().min(0).optional().nullable(),
    budgetMax: z.number().int().min(0).optional().nullable(),
    message: z.string().max(4000).optional().nullable(),
    externalRef: z.string().max(200).optional().nullable(),
  })
  .refine((b) => b.phone || b.email, { message: "phone or email is required" });
