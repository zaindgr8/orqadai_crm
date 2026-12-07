import type { NextRequest } from "next/server";
import { handleRest } from "@/server/api/rest";

/** Orqad AI CRM REST API. See src/server/api/rest.ts and /api/v1/openapi.json. */
type Ctx = { params: Promise<{ path: string[] }> };
const handle = async (req: NextRequest, ctx: Ctx) => handleRest(req, (await ctx.params).path);

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
