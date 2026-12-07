"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * A dependency-free interactive map: OpenStreetMap tiles laid out with Web Mercator maths.
 * Drag to pan, scroll / pinch / buttons to zoom, click a pin for the project card.
 * Nearby pins group into numbered clusters that zoom in when clicked.
 * Pins are coloured by price band (cheapest third, middle, most expensive).
 */
export type MapPin = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  band: 0 | 1 | 2 | null;
  label?: string;
  sub?: string;
  image?: string | null;
};

const TILE = 256;
const MIN_Z = 3;
const MAX_Z = 18;
const BAND = ["bg-emerald-500", "bg-amber-400", "bg-coral"] as const;

/** Lat/lng to world pixels at zoom 0 (0..256). */
function world(lat: number, lng: number) {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * TILE, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE };
}

type View = { x: number; y: number; z: number }; // centre in zoom-0 world pixels, fractional zoom
/** Popup top: above the pin if it fits, else below, else kept inside the map. */
function popTop(y: number, h: number, img: boolean) {
  const ch = img ? 232 : 136;
  if (y - 16 - ch >= 4) return y - 16 - ch;
  if (y + 16 + ch <= h - 4) return y + 16;
  return Math.max(4, Math.min(h - ch - 4, y + 16));
}
const clampZ = (z: number) => Math.max(MIN_Z, Math.min(MAX_Z, z));

function fit(pts: { x: number; y: number }[], w: number, h: number, single: boolean, pad = 0.8): View {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const dx = Math.max(maxX - minX, 1e-9), dy = Math.max(maxY - minY, 1e-9);
  const z = single || pts.length === 1 ? 14 : Math.min(15, Math.log2(Math.min((w * pad) / dx, (h * pad) / dy)));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: clampZ(z) };
}

export function OffplanMap({
  pins,
  height = "aspect-[960/520]",
  single = false,
  highlight = null,
  onView,
}: {
  pins: MapPin[];
  height?: string;
  single?: boolean;
  /** Pin to emphasise, e.g. the card under the mouse in the list. */
  highlight?: number | null;
  /** Called (debounced) with the ids in view after the user moves the map; null when back at the fitted view. */
  onView?: (ids: number[] | null) => void;
}) {
  const pts = useMemo(
    () => pins.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) > 1).map((p) => ({ ...p, ...world(p.lat, p.lng) })),
    [pins],
  );
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);
  const [moved, setMoved] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const [full, setFull] = useState(false);

  // Track the box size.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit to the pins when they change (new filters) or the box first gets a size.
  const key = pts.map((p) => p.id).join(",");
  const fitted = useRef("");
  useEffect(() => {
    if (!size.w || !pts.length) return;
    const k = `${key}|${full}`;
    if (fitted.current === k && view) return;
    fitted.current = k;
    setView(fit(pts, size.w, size.h, single));
    setMoved(false);
    setOpen(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size.w, size.h, full]);

  // Escape closes full screen / the popup.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (open != null) setOpen(null);
      else setFull(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  // Report what's in view.
  useEffect(() => {
    if (!onView || !view || !size.w) return;
    const t = setTimeout(() => {
      if (!moved) return onView(null);
      const s = 2 ** view.z;
      const ids = pts
        .filter((p) => Math.abs((p.x - view.x) * s) <= size.w / 2 && Math.abs((p.y - view.y) * s) <= size.h / 2)
        .map((p) => p.id);
      onView(ids);
    }, 200);
    return () => clearTimeout(t);
  }, [view, moved, size, pts, onView]);

  /** Zoom by dz keeping the screen point (px, py) still. */
  const zoomAt = useCallback(
    (dz: number, px?: number, py?: number) => {
      setView((v) => {
        if (!v) return v;
        const z = clampZ(v.z + dz);
        const ox = (px ?? size.w / 2) - size.w / 2, oy = (py ?? size.h / 2) - size.h / 2;
        const wx = v.x + ox / 2 ** v.z, wy = v.y + oy / 2 ** v.z;
        return { x: wx - ox / 2 ** z, y: wy - oy / 2 ** z, z };
      });
      setMoved(true);
    },
    [size],
  );

  // Wheel: always on the explorer map; on small embedded maps only with ⌘/Ctrl (trackpad pinch sends ctrl) so the page still scrolls.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let hintTimer: ReturnType<typeof setTimeout>;
    const onWheel = (e: WheelEvent) => {
      if (single && !full && !e.ctrlKey && !e.metaKey) {
        setHint(true);
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => setHint(false), 1200);
        return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : 1;
      zoomAt(-(e.deltaY * unit) / (e.ctrlKey ? 100 : 300), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(hintTimer);
    };
  }, [zoomAt, single, full]);

  // Drag and pinch with pointer events.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ dist: 0, pinch: 0 });
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-nodrag]")) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.current.dist = 0;
    drag.current.pinch = 0;
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      for (const id of pointers.current.keys()) if (!box.current?.hasPointerCapture(id)) box.current?.setPointerCapture(id);
      if (drag.current.pinch) {
        const r = box.current!.getBoundingClientRect();
        zoomAt(Math.log2(d / drag.current.pinch), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      }
      drag.current.pinch = d;
      drag.current.dist = 99;
      return;
    }
    const dx = now.x - prev.x, dy = now.y - prev.y;
    drag.current.dist += Math.abs(dx) + Math.abs(dy);
    if (drag.current.dist < 4) return;
    // Capture only once it's a real drag, so plain clicks still reach pins and buttons.
    if (!box.current?.hasPointerCapture(e.pointerId)) box.current?.setPointerCapture(e.pointerId);
    setView((v) => (v ? { ...v, x: v.x - dx / 2 ** v.z, y: v.y - dy / 2 ** v.z } : v));
    setMoved(true);
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) drag.current.pinch = 0;
  };
  const wasDrag = () => drag.current.dist >= 4;

  if (!pts.length) return null;

  // Layout of tiles and pins for the current view.
  const v = view;
  const tz = v ? Math.max(0, Math.min(MAX_Z, Math.round(v.z))) : 0;
  const tiles: { k: string; src: string; left: number; top: number; size: number }[] = [];
  const shown: { id: number; x: number; y: number; members: typeof pts }[] = [];
  if (v && size.w) {
    // Two layers: a coarser one underneath (few tiles, loads fast) so there are never
    // grey gaps while the sharp layer for the current zoom is still downloading.
    for (const z of tz > MIN_Z ? [tz - 1, tz] : [tz]) {
      const n = 2 ** z;
      const ts = TILE * 2 ** (v.z - z); // on-screen tile size at this layer
      const cx = v.x * n * (ts / TILE), cy = v.y * n * (ts / TILE);
      const left = cx - size.w / 2, top = cy - size.h / 2;
      for (let tx = Math.floor(left / ts); tx <= Math.floor((left + size.w) / ts); tx++)
        for (let ty = Math.floor(top / ts); ty <= Math.floor((top + size.h) / ts); ty++)
          if (ty >= 0 && ty < n) {
            const wx = ((tx % n) + n) % n;
            tiles.push({ k: `${z}/${tx}/${ty}`, src: `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`, left: tx * ts - left, top: ty * ts - top, size: ts });
          }
    }

    // Cluster pins that would overlap on screen (grid of 44px cells).
    const s = 2 ** v.z;
    const cells = new Map<string, typeof pts>();
    for (const p of pts) {
      const x = (p.x - v.x) * s + size.w / 2, y = (p.y - v.y) * s + size.h / 2;
      if (x < -40 || y < -40 || x > size.w + 40 || y > size.h + 40) continue;
      const c = single || v.z >= 16 ? `${p.id}` : `${Math.floor(x / 44)}:${Math.floor(y / 44)}`;
      const list = cells.get(c) ?? [];
      list.push(p);
      cells.set(c, list);
    }
    for (const members of cells.values()) {
      const mx = members.reduce((a, p) => a + p.x, 0) / members.length;
      const my = members.reduce((a, p) => a + p.y, 0) / members.length;
      shown.push({ id: members[0].id, x: (mx - v.x) * s + size.w / 2, y: (my - v.y) * s + size.h / 2, members });
    }
  }
  const sel = open != null ? pts.find((p) => p.id === open) : null;
  const selPos = sel && v ? { x: (sel.x - v.x) * 2 ** v.z + size.w / 2, y: (sel.y - v.y) * 2 ** v.z + size.h / 2 } : null;

  const btn = "flex h-8 w-8 items-center justify-center bg-white text-base font-semibold text-ink hover:bg-canvas disabled:opacity-40";
  return (
    <div className={full ? "fixed inset-0 z-50 bg-black/40 p-3 sm:p-6" : ""} onClick={full ? (e) => e.target === e.currentTarget && setFull(false) : undefined}>
      <div
        ref={box}
        className={`relative w-full touch-none select-none overflow-hidden rounded-xl bg-[#e8eef0] ${full ? "h-full shadow-2xl" : height} cursor-grab active:cursor-grabbing`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={() => !wasDrag() && setOpen(null)}
      >
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={t.k}
            src={t.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none select-none"
            style={{ left: t.left, top: t.top, width: t.size + 0.5, height: t.size + 0.5 }}
          />
        ))}

        {shown.map((c) => {
          if (c.members.length > 1) {
            return (
              <button
                key={`c${c.id}`}
                type="button"
                title={`${c.members.length} projects — click to zoom in`}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-ink/90 font-semibold text-white shadow-md ring-4 ring-ink/15 transition hover:scale-110"
                style={{ left: c.x, top: c.y, width: 26 + Math.min(14, c.members.length), height: 26 + Math.min(14, c.members.length), fontSize: 12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (wasDrag()) return;
                  const f = fit(c.members, size.w, size.h, false, 0.5);
                  setView({ ...f, z: clampZ(Math.max(f.z, (v?.z ?? 10) + 1)) });
                  setMoved(true);
                }}
              >
                {c.members.length}
              </button>
            );
          }
          const p = c.members[0];
          const hot = p.id === highlight || p.id === open;
          const dot = (
            <span
              className={`block rounded-full border-2 border-white shadow ring-1 ring-black/10 transition-transform ${p.band == null ? "bg-ink" : BAND[p.band]} ${hot ? "h-5 w-5 scale-110 ring-4 ring-ink/25" : "h-3.5 w-3.5"}`}
            />
          );
          return (
            <button
              key={p.id}
              type="button"
              aria-label={p.name}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 p-1 ${hot ? "z-20" : "hover:z-10"}`}
              style={{ left: c.x, top: c.y }}
              onClick={(e) => {
                e.stopPropagation();
                if (!wasDrag() && !single) setOpen(p.id === open ? null : p.id);
              }}
            >
              {dot}
              {!single && open !== p.id && (
                <span className={`pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-white shadow ${hot ? "block" : "hidden group-hover:block"}`}>
                  {p.name}{p.label ? ` · ${p.label}` : ""}
                </span>
              )}
            </button>
          );
        })}

        {sel && selPos && (
          <div
            data-nodrag
            className="absolute z-30 w-60 -translate-x-1/2 overflow-hidden rounded-xl bg-white text-left shadow-xl ring-1 ring-black/10"
            style={{ left: Math.max(124, Math.min(size.w - 124, selPos.x)), top: popTop(selPos.y, size.h, !!sel.image) }}
            onClick={(e) => e.stopPropagation()}
          >
            {sel.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={sel.image} alt="" className="h-24 w-full object-cover" />
            )}
            <button type="button" aria-label="Close" className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-sm text-slate-600 shadow hover:text-ink" onClick={() => setOpen(null)}>×</button>
            <div className="p-3">
              <p className="font-bold leading-tight">{sel.name}</p>
              {sel.sub && <p className="mt-0.5 text-xs text-slate-500">{sel.sub}</p>}
              {sel.label && <p className="mt-1 text-sm font-semibold">{sel.label}</p>}
              <div className="mt-2 flex gap-2">
                <Link href={`/offplan/${sel.id}`} className="btn-primary h-8 flex-1 justify-center px-2 text-xs">Open project</Link>
                <button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={() => { setView((x) => (x ? { x: sel.x, y: sel.y, z: Math.max(x.z, 15) } : x)); setMoved(true); }}>Zoom here</button>
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div data-nodrag className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-lg shadow ring-1 ring-black/10 divide-y divide-line">
          <button type="button" className={btn} aria-label="Zoom in" disabled={!!v && v.z >= MAX_Z} onClick={() => zoomAt(1)}>+</button>
          <button type="button" className={btn} aria-label="Zoom out" disabled={!!v && v.z <= MIN_Z} onClick={() => zoomAt(-1)}>−</button>
          <button type="button" className={btn} aria-label="Show all projects" title="Show all" onClick={() => { setView(fit(pts, size.w, size.h, single)); setMoved(false); setOpen(null); }}>
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /></svg>
          </button>
          <button type="button" className={btn} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"} onClick={() => setFull((f) => !f)}>
            {full ? (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 3v4H3M13 3v4h4M17 13h-4v4M3 13h4v4" /></svg>
            ) : (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" /></svg>
            )}
          </button>
        </div>

        {hint && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30 text-sm font-semibold text-white">
            Use ⌘ / Ctrl + scroll to zoom the map
          </div>
        )}

        {!single && (
          <div data-nodrag className="absolute bottom-2 left-2 flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow-sm">
            <span>Price per sq ft</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />Lower</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />Mid</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-coral" />Higher</span>
          </div>
        )}
        <a data-nodrag href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[9px] text-slate-500">© OpenStreetMap</a>
      </div>
    </div>
  );
}
