"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DESIGNS, type BrochureDesign } from "@/lib/brochure-design";
import { removeBrandImageAction, saveBrandStyleAction, uploadBrandImageAction, type BrandImageKind } from "./brand-actions";

/** Shrinks the picked image in the browser (and turns SVG into PNG), so big phone photos upload fine. */
async function shrink(file: File, kind: BrandImageKind): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 900, h = img.naturalHeight || 500;
    const scale = Math.min(1, 1200 / Math.max(w, h)) * (file.type === "image/svg+xml" ? Math.max(1, 900 / w) : 1);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, kind === "logo" ? "image/png" : "image/jpeg", 0.9));
    if (!blob) throw new Error("no image");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImageUpload({ kind, src, label, hint, userId }: { userId?: string; kind: BrandImageKind; src: string | null; label: string; hint: string }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn().catch(() => ({ error: "That image couldn't be saved. Try a different PNG or JPG." }));
      if (r.error) setError(r.error);
      else router.refresh();
    });

  return (
    <div className="flex items-center gap-4">
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-line ${kind === "photo" ? "h-20 w-20 rounded-full" : "h-20 w-36 rounded-lg p-2"}`}
        // A checked backing shows see-through logos of any colour.
        style={kind === "logo" ? { background: "repeating-conic-gradient(#9a9aa5 0 25%, #8b8b97 0 50%) 0 0/16px 16px" } : undefined}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={label} className={kind === "photo" ? "h-full w-full object-cover" : "max-h-full max-w-full object-contain"} />
        ) : (
          <span className={`text-xs ${kind === "logo" ? "text-white" : "text-slate-400"}`}>None yet</span>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-slate-500">{hint}</p>
        <input
          ref={pick}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          aria-label={label}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            run(async () => {
              const fd = new FormData();
              const img = await shrink(f, kind);
              fd.set("file", new File([img], kind, { type: img.type }));
              return uploadBrandImageAction(kind, fd, userId);
            });
          }}
        />
        <div className="mt-2 flex gap-3">
          <button type="button" disabled={busy} className="btn-secondary h-8 px-3 text-xs" onClick={() => pick.current?.click()}>{busy ? "Saving…" : src ? "Change" : "Upload"}</button>
          {src && <button type="button" disabled={busy} className="text-xs text-slate-500 hover:underline" onClick={() => run(() => removeBrandImageAction(kind, userId))}>Remove</button>}
        </div>
        {error && <p className="mt-1 text-xs text-coral-dark">{error}</p>}
      </div>
    </div>
  );
}

export function BrandStyleForm({ accent, design }: { accent: string | null; design: BrochureDesign }) {
  const [d, setD] = useState<BrochureDesign>(design);
  const [own, setOwn] = useState(accent !== null);
  const [color, setColor] = useState(accent ?? DESIGNS[design].accent);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="space-y-3">
      <div>
        <p className="label">Brochure design</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(DESIGNS) as BrochureDesign[]).map((k) => (
            <button key={k} type="button" onClick={() => { setD(k); if (!own) setColor(DESIGNS[k].accent); }} className={`rounded-lg border px-3 py-2 text-left text-sm ${d === k ? "border-brand ring-2 ring-brand/20" : "border-line"}`}>
              <span className="font-medium">{DESIGNS[k].label}</span> <span className="text-xs text-slate-500">{DESIGNS[k].hint}</span>
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-brand" checked={own} onChange={(e) => { setOwn(e.target.checked); if (!e.target.checked) setColor(DESIGNS[d].accent); }} />
        Use our brand colour
        {own && <input type="color" aria-label="Brand colour" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 rounded border border-line" />}
      </label>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} className="btn-primary" onClick={() => start(async () => setMsg((await saveBrandStyleAction(own ? color : null, d)).error ?? "Saved"))}>{busy ? "Saving…" : "Save"}</button>
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
    </div>
  );
}
