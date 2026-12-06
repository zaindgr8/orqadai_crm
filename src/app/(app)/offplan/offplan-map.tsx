import Link from "next/link";

/**
 * A dependency-free map: OpenStreetMap tiles laid out with Web Mercator maths, plus pins.
 * Pins are coloured by price band (cheapest third, middle, most expensive).
 */
export type MapPin = { id: number; name: string; lat: number; lng: number; band: 0 | 1 | 2 | null; label?: string };

const W = 960;
const H = 520;
const TILE = 256;

function project(lat: number, lng: number, z: number) {
  const s = TILE * 2 ** z;
  const x = ((lng + 180) / 360) * s;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s;
  return { x, y };
}

const BAND = ["bg-brand", "bg-amber-500", "bg-coral"] as const;

export function OffplanMap({ pins, height = "aspect-[960/520]", single = false }: { pins: MapPin[]; height?: string; single?: boolean }) {
  const pts = pins.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) > 1);
  if (!pts.length) return null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);

  // Largest zoom where every pin fits with some padding.
  let z = single ? 14 : 15;
  for (; z > 3; z--) {
    const a = project(maxLat, minLng, z);
    const b = project(minLat, maxLng, z);
    if (b.x - a.x < W * 0.85 && b.y - a.y < H * 0.8) break;
  }
  const c = project((minLat + maxLat) / 2, (minLng + maxLng) / 2, z);
  const left = c.x - W / 2;
  const top = c.y - H / 2;
  const tiles: { x: number; y: number; px: number; py: number }[] = [];
  const n = 2 ** z;
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + W) / TILE); tx++)
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + H) / TILE); ty++)
      if (ty >= 0 && ty < n) tiles.push({ x: ((tx % n) + n) % n, y: ty, px: tx * TILE - left, py: ty * TILE - top });

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-[#e8eef0] ${height}`}>
      {tiles.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${t.x}-${t.y}`}
          src={`https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`}
          alt=""
          loading="lazy"
          className="pointer-events-none absolute max-w-none select-none"
          style={{ left: pct(t.px, W), top: pct(t.py, H), width: pct(TILE, W), height: pct(TILE, H) }}
        />
      ))}
      {pts.map((p) => {
        const q = project(p.lat, p.lng, z);
        const dot = (
          <span className={`block h-3.5 w-3.5 rounded-full border-2 border-white shadow ring-1 ring-black/10 ${p.band == null ? "bg-ink" : BAND[p.band]}`} />
        );
        return single ? (
          <span key={p.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: pct(q.x - left, W), top: pct(q.y - top, H) }}>{dot}</span>
        ) : (
          <Link
            key={p.id}
            href={`/offplan/${p.id}`}
            title={`${p.name}${p.label ? ` · ${p.label}` : ""}`}
            className="group absolute -translate-x-1/2 -translate-y-1/2 hover:z-10"
            style={{ left: pct(q.x - left, W), top: pct(q.y - top, H) }}
          >
            {dot}
            <span className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-white shadow group-hover:block">
              {p.name}{p.label ? ` · ${p.label}` : ""}
            </span>
          </Link>
        );
      })}
      {!single && (
        <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow-sm">
          <span>Price per sq ft</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand" />Lower</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />Mid</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-coral" />Higher</span>
        </div>
      )}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[9px] text-slate-500">© OpenStreetMap</a>
    </div>
  );
}
