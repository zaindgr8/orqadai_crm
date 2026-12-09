import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";

/** A logo or agent photo. Public, because clients see it on brochures without signing in. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const [row] = await db.select({ data: schema.brandImages.data, mime: schema.brandImages.mime }).from(schema.brandImages).where(eq(schema.brandImages.id, id)).limit(1).catch(() => []);
  if (!row) return new Response("Not found", { status: 404 });
  // Every upload gets a new id, so this can be kept for good.
  return new Response(new Uint8Array(row.data), { headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
