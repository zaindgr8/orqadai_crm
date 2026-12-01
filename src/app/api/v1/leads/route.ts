import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { ingestLead } from "@/server/leads/core";

/**
 * Public lead intake endpoint for portals, websites, ad platforms and
 * automation tools. Authenticated with the organisation API key.
 *
 *   POST /api/v1/leads
 *   x-api-key: pm_live_...
 *   { "name": "...", "phone": "...", "source": "property_finder", ... }
 */
const LeadBody = z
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

export async function POST(request: Request) {
  const apiKey = request.headers.get("x-api-key");
  if (!apiKey) return NextResponse.json({ error: "missing x-api-key header" }, { status: 401 });

  const [org] = await db
    .select({ id: schema.organizations.id })
    .from(schema.organizations)
    .where(eq(schema.organizations.apiKey, apiKey))
    .limit(1);
  if (!org) return NextResponse.json({ error: "invalid api key" }, { status: 401 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "body must be JSON" }, { status: 400 });
  }

  const parsed = LeadBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid lead", issues: z.treeifyError(parsed.error) }, { status: 422 });
  }

  const result = await ingestLead(db, org.id, parsed.data);
  return NextResponse.json(result, { status: result.duplicate ? 200 : 201 });
}
