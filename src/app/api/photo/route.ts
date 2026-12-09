import sharp from "sharp";
import { photoSource } from "@/lib/photo";

/** A catalogue photo, resized for brochures. Only Reelly's own photo store, so it can't be used to fetch anything else. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const path = q.get("src") ?? "";
  const width = q.get("w") === "900" ? 900 : 1600;
  const src = new URL(photoSource(path));
  if (!path || src.hostname !== "reelly-backend.s3.amazonaws.com") return new Response("Not found", { status: 404 });
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(20_000), redirect: "error", cache: "no-store" });
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > 40_000_000) throw new Error("no photo");
    const img = await sharp(Buffer.from(await res.arrayBuffer()), { limitInputPixels: 120_000_000 })
      .rotate()
      .resize(width, width, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(img), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
  } catch {
    // Too big or an odd format: let the browser load the original.
    return Response.redirect(src, 302);
  }
}
