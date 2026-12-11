import type { CSSProperties, ReactNode } from "react";
import type { Brochure } from "@/server/brochure";
import type { Brand, LogoTone } from "@/server/brand";
import { areaName, bedsLabel, handoverLabel, handoverYear, paymentSplit, projectGallery, regionName, type ReellyDeveloper, type ReellyProjectDetail } from "@/server/reelly";
import { photoUrl } from "@/lib/photo";
import { DESIGNS, isDesign, isHex, onColor } from "@/lib/brochure-design";
import { bedsName, type Market } from "@/lib/market";
import { projectMarket } from "./project-market";
import { brochureMoney, fullMoney } from "./money";

/* eslint-disable @next/next/no-img-element -- photos come straight from the catalogue's own CDN */

type Props = {
  b: Brochure;
  p: ReellyProjectDetail;
  org: string;
  brn: string | null;
  brand: Brand;
  developer: ReellyDeveloper | null;
  developerTone: LogoTone;
  qr: string | null;
  market?: Market | null;
};

export function BrochureView({ b, p, org, brn, brand, developer, developerTone, qr, market }: Props) {
  const design = isDesign(b.d) ? b.d : "classic";
  const theme = DESIGNS[design];
  const accent = isHex(b.a) ? b.a : theme.accent;
  const show = (k: string) => b.s.includes(k);
  const copy = b.x ?? {};
  const photos = projectGallery(p, 40);
  const cover = photos[b.i ?? 0] ?? photos[0] ?? null;
  let turn = 0;
  const area = areaName(p);
  const place = [...new Set([area, regionName(p)])].join(", ");
  const money = (n: number) => brochureMoney(n, b.c);
  const sqft = (n: number) => `${Math.round(n).toLocaleString("en-US")} sq ft`;
  const overview = splitOverview(p.overview ?? p.short_description ?? "");

  const urls = (a: { url: string }[] | null) => [...new Set((a ?? []).map((m) => m.url))].filter((u) => u !== cover);
  const outside = urls(p.architecture);
  const inside = [...urls(p.interior), ...urls(p.lobby)].filter((u) => !outside.includes(u));
  // Photos used beside text, so pages don't all repeat the cover.
  const side = [outside[0], inside[0], outside[1], inside[1], cover].filter((u): u is string => !!u);
  const nextPhoto = () => side[turn++ % Math.max(1, side.length)] ?? null;

  const logo = (dark: boolean) => <Logo src={brand.logo?.url} tone={brand.logo?.tone ?? null} name={org} dark={dark} />;
  const devLogo = (dark: boolean) => (developer?.logo ? <Logo src={developer.logo} tone={developerTone} name={p.developer ?? ""} dark={dark} /> : null);
  const agent = (
    <div className="bx-agent">
      <Face photo={brand.photo} name={b.n} />
      <div>
        <p className="n">{b.n}</p>
        <p className="d">{[brand.profile?.title, org].filter(Boolean).join(", ")}</p>
        {b.ph && <p className="d">{b.ph}</p>}
      </div>
    </div>
  );

  const pages: { key: string; label: string; body: ReactNode }[] = [];
  const add = (key: string, label: string, body: ReactNode) => pages.push({ key, label, body });

  if (b.m) {
    add("letter", "Welcome", (
      <div className="bx-split w60">
        <div className="bx-col mid">
          {b.f && <p className="bx-eye">Prepared for {b.f}</p>}
          <div className="bx-p">{b.m.split(/\n+/).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</div>
          <div className="mt-4">{agent}</div>
        </div>
        <Framed src={cover} />
      </div>
    ));
  }

  if (show("k")) {
    const facts: [string, string][] = ([
      ["Starting price", p.min_price ? money(p.min_price) : "On request"],
      ["Homes", [bedsLabel(p.min_bedrooms, p.max_bedrooms), (p.available_unit_types_display ?? []).join(", ")].filter(Boolean).join(" · ")],
      ["Sizes", p.min_size ? range(p.min_size, p.max_size, sqft) : ""],
      ["Handover", handoverLabel(p)],
      ["Payment plan", p.payment_plans?.[0] ? (paymentSplit(p.payment_plans[0]) ?? "") : ""],
      ["Furnishing", furnishing(p.furnishing_display)],
      ["Service charge", p.service_charge ?? ""],
      ["Homes in the project", p.units_count ? p.units_count.toLocaleString("en-US") : ""],
    ] as [string, string][]).filter(([, v]) => v && v !== "—").slice(0, 8);
    const built = p.readiness_progress != null && p.readiness_progress > 0 ? Math.min(100, Math.round(p.readiness_progress)) : null;
    add("glance", "At a glance", (
      <div className="bx-split w60">
        <div className="bx-col mid" style={{ gap: "calc(var(--u) * 18)" }}>
          <div>
            <p className="bx-eye">At a glance</p>
            <h2 className="bx-h mt-2">{p.name}</h2>
            <p className="bx-p bx-mute mt-1">{place}</p>
          </div>
          {p.developer && (
            <div className="bx-dev">{devLogo(theme.dark)}<p className="bx-small"><span className="bx-mute">Developer</span><br /><b>{p.developer}</b></p></div>
          )}
          <dl className="bx-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {p.construction_start_date && handoverYear(p) && (
            <div className="bx-time">
              {built != null && <div className="bar"><i style={{ width: `${built}%` }} /></div>}
              <div className="row"><span><b>{p.construction_start_date.slice(0, 4)}</b> <span className="bx-mute">Building started</span></span>{built != null && <b>{built}% built</b>}<span><b>{handoverLabel(p)}</b> <span className="bx-mute">Handover</span></span></div>
            </div>
          )}
        </div>
        <Framed src={nextPhoto()} />
      </div>
    ));
  }

  if (show("h") && copy.highlights?.length) {
    add("why", "Why this project", (
      <div className="bx-split w40">
        <Framed src={nextPhoto()} />
        <div className="bx-col mid">
          <div>
            <p className="bx-eye">Why this project</p>
            <h2 className="bx-h mt-2">{words(copy.highlights.length)} reasons to look closer</h2>
          </div>
          <ul className="bx-hl mt-2">{copy.highlights.map((h, i) => <li key={i}><h3>{h.title}</h3><p>{h.text}</p></li>)}</ul>
        </div>
      </div>
    ));
  }

  const about = copy.about || overview.about;
  if (show("a") && about) {
    add("about", "About the project", (
      <div className="bx-col h-full">
        <div>
          <p className="bx-eye">About the project</p>
          <h2 className="bx-h mt-2">{copy.tagline || `Life at ${p.name}`}</h2>
        </div>
        <div className={`bx-p ${/\n/.test(about.trim()) ? "bx-two" : ""}`}>{about.split(/\n+/).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</div>
        <div className="bx-fill grid grid-cols-2 gap-4">
          {[nextPhoto(), nextPhoto()].filter((x, i, a): x is string => !!x && a.indexOf(x) === i).map((src, i, a) => (
            <div key={src} className={`aspect-[16/10] overflow-hidden rounded-lg lg:aspect-auto print:aspect-auto ${a.length === 1 ? "col-span-2" : ""}`}><img src={photoUrl(src)} alt="" className="bx-photo" /></div>
          ))}
        </div>
      </div>
    ));
  }

  if (show("g")) {
    for (const [label, list, cap] of [["Architecture", outside, 5], ["Interiors", inside, 10]] as const) {
      groups(list.slice(0, cap), 5).forEach((set, i) =>
        add(`${label}${i}`, label, <div className={`bx-grid n${set.length}`}>{set.map((src) => <div key={src}><img src={photoUrl(src)} alt={`${p.name}, ${label.toLowerCase()}`} className="bx-photo" /></div>)}</div>),
      );
    }
  }

  if (show("m")) {
    const all = [...new Map((p.project_amenities ?? []).map((a) => [a.amenity?.name ?? a.name ?? "", a.icon?.url ?? a.amenity?.icon?.url ?? null] as const).filter(([n]) => n)).entries()];
    const tiles = all.filter(([, u]) => u).slice(0, 8);
    const rest = all.filter(([n]) => !tiles.some(([t]) => t === n)).map(([n]) => n);
    if (tiles.length) {
      const rows = tiles.length <= 3 ? [tiles] : [tiles.slice(0, Math.ceil(tiles.length / 2)), tiles.slice(Math.ceil(tiles.length / 2))];
      add("amenities", "Amenities", (
        <div className="bx-col h-full">
          <h2 className="bx-h">Amenities</h2>
          <div className="bx-fill"><div className="bx-am">{rows.map((row, i) => <div key={i} className="row">{row.map(([n, u]) => <figure key={n}><img src={photoUrl(u!, 900)} alt="" className="bx-photo" /><figcaption>{n}</figcaption></figure>)}</div>)}</div></div>
          {rest.length > 0 && <p className="bx-small bx-mute">Also: {rest.slice(0, 12).join(", ")}</p>}
        </div>
      ));
    }
  }

  if (show("u") && p.typical_units?.length) {
    const units = summariseUnits(p);
    add("prices", "Homes and prices", (
      <div className="bx-split w40">
        <Framed src={nextPhoto()} />
        <div className="bx-col mid">
          <div><p className="bx-eye">Homes and prices</p><h2 className="bx-h mt-2">Choose your home</h2></div>
          <table className="bx-table">
            <thead><tr><th>Home</th><th>Size</th><th>Price</th></tr></thead>
            <tbody>{units.slice(0, 8).map((u) => <tr key={u.label}><td><b>{u.label}</b></td><td>{range(u.minSize, u.maxSize, sqft)}</td><td>{u.minPrice ? range(u.minPrice, u.maxPrice, money) : "On request"}</td></tr>)}</tbody>
          </table>
          <p className="bx-small bx-mute">Prices change often. I will confirm today&apos;s price and what is still available.</p>
        </div>
      </div>
    ));
    groups(units.filter((u) => u.plan).slice(0, 6), 3).forEach((set, i) =>
      add(`plans${i}`, "Floor plans", (
        <div className="bx-col h-full">
          <h2 className="bx-h">Floor plans</h2>
          <div className="bx-fill"><div className="bx-fp" style={{ "--n": set.length } as CSSProperties}>{set.map((u) => (
            <article key={u.label}>
              <div className="plan"><img src={photoUrl(u.plan!.src)} alt={`${u.label} floor plan`} /></div>
              <div className="cap"><b>{u.label}</b><span className="bx-mute">{[u.plan!.size ? sqft(u.plan!.size) : null, u.plan!.price ? money(u.plan!.price) : null].filter(Boolean).join(" · ")}</span></div>
            </article>
          ))}</div></div>
        </div>
      )),
    );
  }

  const compared = show("v") && market ? projectMarket(p, market) : null;
  if (compared && market) {
    const through = new Date(`${market.through}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    add("market", "The area's prices", (
      <div className="bx-col mid h-full">
        <div><p className="bx-eye">Prices in {compared.community}</p><h2 className="bx-h mt-2">How it compares with the area</h2></div>
        <table className="bx-table mt-2">
          <thead><tr><th>Home</th><th>{p.name}, from</th><th>Here, per sq ft</th><th>Area, per sq ft</th><th>Area rent, per year</th></tr></thead>
          <tbody>{compared.lines.slice(0, 6).map((x) => <tr key={x.beds}><td><b>{bedsName(x.beds)}</b></td><td>{money(x.from)}</td><td>{fullMoney(x.psf, b.c)}</td><td>{fullMoney(x.typicalPsf, b.c)}</td><td>{x.rent ? fullMoney(x.rent, b.c) : "—"}</td></tr>)}</tbody>
        </table>
        <p className="bx-small bx-mute">Area figures are the middle price of sales, and of rents including renewals, registered over 12 months, with records to {through}. They cover new and older homes together. A guide only: not a valuation, or a promise of rent or future prices.</p>
        <p className="bx-small bx-mute">Source: <a href="https://datadubai.ae">Data Dubai (datadubai.ae)</a>, based on Dubai Land Department open data, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. <a href="/market-data">Full credit and method</a></p>
      </div>
    ));
  }

  const plan = p.payment_plans?.[0];
  if (show("p") && plan) {
    const steps = (plan.steps ?? []).map((s) => ({ name: stepName(s.name), pct: Number(s.percentage) || (s.children ?? []).reduce((n, c) => n + (Number(c.percentage) || 0), 0) })).filter((s) => s.pct > 0).slice(0, 5);
    const total = steps.reduce((n, s) => n + s.pct, 0);
    const example = p.min_price && Math.abs(total - 100) < 1.5 ? Math.round(p.min_price / 1000) * 1000 : null;
    const others = (p.payment_plans?.length ?? 0) - 1;
    if (steps.length) {
      add("payment", "Payment plan", (
        <div className="bx-col mid h-full">
          <div><p className="bx-eye">Payment plan</p><h2 className="bx-h mt-2">How you pay</h2></div>
          <div className="bx-pay mt-2">{steps.map((s, i) => <i key={i} style={{ flex: s.pct, background: `color-mix(in oklab, var(--bx-ac) ${100 - i * (70 / Math.max(1, steps.length - 1))}%, var(--bx-soft))` }} />)}</div>
          <ol className="bx-steps mt-2" style={{ "--n": steps.length } as CSSProperties}>
            {steps.map((s, i) => (
              <li key={i}>
                <p className="pc">{Math.round(s.pct * 10) / 10}%</p>
                <p className="nm">{s.name}</p>
                {example && <p className="am">{fullMoney((example * s.pct) / 100, b.c)}</p>}
              </li>
            ))}
          </ol>
          {(example || others > 0) && (
            <p className="bx-note mt-2">
              {example ? <>Example for a home at <b>{fullMoney(example, b.c)}</b>, before registration and other fees. </> : null}
              {others > 0 ? `${others} other payment plan${others > 1 ? "s are" : " is"} available. Ask me which suits you.` : null}
            </p>
          )}
        </div>
      ));
    }
  }

  if (show("l") && p.location?.latitude && p.location?.longitude) {
    const near = (p.project_map_points ?? []).slice(0, 6);
    const text = copy.location || overview.location;
    add("location", "Location", (
      <div className="bx-split w40">
        <div className="bx-col mid">
          <div><p className="bx-eye">Location</p><h2 className="bx-h mt-2">{area}</h2></div>
          {text && <p className="bx-p">{text}</p>}
          {near.length > 0 && <ul className="bx-near">{near.map((m, i) => <li key={i}><span>{m.map_point_name}</span><span>{m.time != null ? `${Math.round(m.time)} min` : m.distance != null ? `${m.distance} km` : ""}</span></li>)}</ul>}
        </div>
        <StaticMap lat={p.location.latitude} lng={p.location.longitude} />
      </div>
    ));
  }

  if (show("n") && p.general_plan?.url) {
    add("masterplan", "Masterplan", (
      <div className="bx-col h-full">
        <h2 className="bx-h">Masterplan</h2>
        <div className="bx-fill bx-framed" style={{ background: "var(--bx-soft)" }}><img src={photoUrl(p.general_plan.url)} alt="Masterplan" className="h-full w-full object-contain" /></div>
      </div>
    ));
  }

  if (show("d") && developer?.description) {
    add("developer", "Developer", (
      <div className="bx-split w60">
        <div className="bx-col mid">
          {devLogo(theme.dark)}
          <div><p className="bx-eye">The developer</p><h2 className="bx-h mt-2">{developer.name}</h2></div>
          <div className="bx-p">{clean(developer.description, 750).split(/\n+/).map((t, i) => <p key={i}>{t}</p>)}</div>
          {developer.website && <p className="bx-small bx-mute">{developer.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</p>}
        </div>
        <Framed src={nextPhoto()} />
      </div>
    ));
  }

  const me = brand.profile;
  if (show("y") && (brand.photo || me?.bio || me?.languages || me?.areas || me?.years)) {
    const facts = ([
      ["Experience", me?.years ? `${me.years} year${me.years === 1 ? "" : "s"}` : ""],
      ["Languages", me?.languages ?? ""],
      ["Areas", me?.areas ?? ""],
      ["Broker number (BRN)", brn ?? ""],
      ["Phone", b.ph ?? ""],
      ["Email", b.e ?? ""],
    ] as [string, string][]).filter(([, v]) => v);
    add("agent", "Your agent", (
      <div className={brand.photo ? "bx-split w40" : "bx-col mid h-full"}>
        {brand.photo && <div className="bx-framed mt-5 aspect-[4/5] lg:mt-0 lg:aspect-auto print:mt-0 print:aspect-auto"><img src={brand.photo} alt={b.n} className="bx-photo" /></div>}
        <div className="bx-col mid">
          <div><p className="bx-eye">Your agent</p><h2 className="bx-h mt-2">{b.n}</h2><p className="bx-p bx-mute mt-1">{[me?.title, org].filter(Boolean).join(", ")}</p></div>
          {me?.bio && <div className="bx-p">{me.bio.split(/\n+/).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</div>}
          <dl className="bx-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd style={{ overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl>
        </div>
      </div>
    ));
  }

  const title = b.t || p.name;
  const booking = plan?.steps?.find((s) => s.stage_type === "on_booking" && s.percentage)?.percentage;
  const count = pages.length + 2;

  return (
    <div className={`bx bx-${design}`} style={{ "--bx-ac": accent, "--bx-on-ac": onColor(accent), "--bx-ac-text": theme.dark ? `color-mix(in oklab, ${accent} 70%, white)` : accent, "--bx-ac-dark": `color-mix(in oklab, ${accent} 65%, white)` } as CSSProperties}>
      <section className="bx-page bx-cover">
        <div className="bx-in">
          <div className="ph">{cover && <img src={photoUrl(cover)} alt={p.name} className="bx-photo" />}</div>
          <div className="panel">
            <div className="bx-logos">{logo(theme.dark)}{devLogo(theme.dark)}</div>
            <div className="low">
              <div>
                {b.f && <p className="bx-eye mb-3">Prepared for {b.f}</p>}
                <h1 className={title.length > 24 ? "long" : ""}>{title}</h1>
                <p className="tag">{copy.tagline || `${b.t ? `${p.name}, ` : ""}${place}`}</p>
                <div className="bx-rule mt-5" />
                <dl className="meta">
                  {p.min_price ? <div><dt>From</dt><dd>{money(p.min_price)}</dd></div> : null}
                  <div><dt>Handover</dt><dd>{handoverLabel(p)}</dd></div>
                  <div><dt>Location</dt><dd>{area}</dd></div>
                </dl>
              </div>
              <div className="mt-8">{agent}</div>
            </div>
          </div>
        </div>
      </section>

      {pages.map((pg, i) => (
        <section key={pg.key} className="bx-page">
          <div className="bx-in">
            <div className="bx-strip"><span>{p.name}</span>{logo(theme.dark)}</div>
            <div className="bx-body">{pg.body}</div>
            <div className="bx-foot"><span>{[b.n, b.ph].filter(Boolean).join(" · ")}</span><span>{i + 2} / {count}</span></div>
          </div>
        </section>
      ))}

      <section className="bx-page bx-end">
        <div className="bx-in">
          <div className="bx-strip" style={{ color: "inherit" }}>{logo(true)}{devLogo(true)}</div>
          <div className="bx-body">
            <div className="bx-split">
              <div className="bx-col mid">
                <h2 className="bx-h">Shall we take a look?</h2>
                <ol className="bx-next">
                  <li><b>1</b><span>Tell me which home you like, and your budget.</span></li>
                  <li><b>2</b><span>I confirm today&apos;s price and availability with the developer.</span></li>
                  <li><b>3</b><span>{booking ? `You reserve it with the ${Math.round(booking)}% booking payment.` : "You reserve it with the developer's booking payment."}</span></li>
                </ol>
              </div>
              <div className="bx-col mid">
                <div className="card">
                  <div className="bx-agent">
                    <Face photo={brand.photo} name={b.n} />
                    <div><p className="n" style={{ fontSize: "calc(var(--u) * 22)" }}>{b.n}</p><p className="d">{org}{brn ? ` · BRN ${brn}` : ""}</p></div>
                  </div>
                  <div className="bx-small" style={{ lineHeight: 1.8 }}>
                    {b.ph && <p><a href={`tel:${b.ph.replace(/[^\d+]/g, "")}`}>{b.ph}</a></p>}
                    {b.e && <p style={{ overflowWrap: "anywhere" }}><a href={`mailto:${b.e}?subject=${encodeURIComponent(p.name)}`}>{b.e}</a></p>}
                  </div>
                  {qr && <div className="bx-qr"><span dangerouslySetInnerHTML={{ __html: qr }} /><p>Scan to message me<br />on WhatsApp</p></div>}
                </div>
              </div>
            </div>
          </div>
          <p className="bx-legal">Prices, availability, sizes and payment plans come from the developer, are indicative and may change without notice. Images are for illustration. Please confirm before any commitment.</p>
        </div>
      </section>
    </div>
  );
}

/* ---------- pieces ---------- */

function Logo({ src, tone, name, dark }: { src?: string; tone: LogoTone; name: string; dark: boolean }) {
  if (!src) return <span className="bx-word">{name}</span>;
  const plate = dark && tone === "dark" ? "plate-light" : !dark && tone === "light" ? "plate-dark" : "";
  return <span className={`bx-logo ${plate}`}><img src={src} alt={name} /></span>;
}

function Face({ photo, name }: { photo: string | null; name: string }) {
  if (photo) return <img src={photo} alt="" className="bx-face" />;
  return <span className="bx-face mono">{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>;
}

function Framed({ src }: { src: string | null }) {
  return src ? <div className="bx-framed mt-5 aspect-[4/3] lg:mt-0 lg:aspect-auto print:mt-0 print:aspect-auto"><img src={photoUrl(src)} alt="" className="bx-photo" /></div> : <div />;
}

/** A still map (OpenStreetMap), so it prints without zoom buttons. */
function StaticMap({ lat, lng }: { lat: number; lng: number }) {
  const z = 14, size = 180;
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  const x = ((lng + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const tiles = [];
  for (let i = -3; i <= 3; i++)
    for (let j = -2; j <= 2; j++) {
      const tx = Math.floor(x) + i, ty = Math.floor(y) + j;
      const at = (d: number) => `calc(var(--u) * ${((d) * size).toFixed(1)})`;
      tiles.push(<img key={`${i}${j}`} src={`https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`} alt="" style={{ left: at(tx - x), top: at(ty - y) }} />);
    }
  return <div className="bx-map"><div className="tiles">{tiles}</div><div className="pin" /><small>© OpenStreetMap contributors</small></div>;
}

/* ---------- helpers ---------- */

function range(a: number | null, b: number | null, f: (n: number) => string) {
  if (a == null && b == null) return "—";
  if (a == null || b == null || f(a) === f(b)) return f((a ?? b)!);
  return `${f(a).replace(/ sq ft$/, "")} – ${f(b).replace(/^(AED|USD) /, "")}`;
}

const words = (n: number) => ["", "One", "Two", "Three", "Four"][n] ?? String(n);
const furnishing = (v: string | null) => (!v ? "" : /^yes$/i.test(v) ? "Furnished" : /^no$/i.test(v) ? "Unfurnished" : /only kitchen/i.test(v) ? "Fitted kitchen" : v);
const stepName = (s: string) => s.replace(/\bPH\b/g, "after handover").replace(/^upon/i, "On").replace(/^Within/, "Over");

/** Split a list into pages of at most `max`, as evenly as possible. */
function groups<T>(list: T[], max: number): T[][] {
  const pages = Math.ceil(list.length / max);
  return Array.from({ length: pages }, (_, i) => list.slice(Math.round((i * list.length) / pages), Math.round(((i + 1) * list.length) / pages)));
}

/** Plain text, cut at the end of a sentence. */
function clean(s: string, max: number) {
  const t = s.replace(/\\([*_#|-])/g, "$1").replace(/[*_#`]+/g, "").replace(/\r/g, "").replace(/\n{2,}/g, "\n").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"));
  return end > max / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Reelly's overview has a section about the project and one about its location. */
function splitOverview(text: string) {
  const parts = text.split(/^#+\s*(.+)$/m);
  let about = parts[0] ?? "", location = "";
  for (let i = 1; i < parts.length; i += 2) {
    if (/location/i.test(parts[i])) location += parts[i + 1] ?? "";
    else about += `\n${parts[i + 1] ?? ""}`;
  }
  return { about: clean(about, 900), location: clean(location, 320).replace(/\n+/g, " ") };
}

/** Collapses Reelly's many rows into one per bedroom type, with the cheapest one's floor plan. */
export function summariseUnits(p: ReellyProjectDetail) {
  type Row = { label: string; order: number; minSize: number | null; maxSize: number | null; minPrice: number | null; maxPrice: number | null; plan: { src: string; size: number | null; price: number | null } | null };
  const rows = new Map<string, Row>();
  const lo = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));
  const hi = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));
  // Reelly keeps sold homes in this list. A price outside the project's current range is one of those.
  const current = (n: number | null) => (n && (!p.min_price || n >= p.min_price * 0.99) && (!p.max_price || n <= p.max_price * 1.01) ? n : null);
  for (const u of p.typical_units ?? []) {
    const label = u.bedrooms === 0 ? "Studio" : u.bedrooms == null ? "Other" : `${u.bedrooms} bedroom`;
    const g: Row = rows.get(label) ?? { label, order: u.bedrooms ?? 99, minSize: null, maxSize: null, minPrice: null, maxPrice: null, plan: null };
    g.minSize = lo(g.minSize, u.from_size_sqft || null);
    g.maxSize = hi(g.maxSize, u.to_size_sqft || u.from_size_sqft || null);
    g.minPrice = lo(g.minPrice, current(u.from_price_aed));
    g.maxPrice = hi(g.maxPrice, current(u.to_price_aed) ?? current(u.from_price_aed));
    const src = u.layout?.find((l) => l.image?.url)?.image?.url;
    const price = current(u.from_price_aed);
    if (src && (!g.plan || (price && (!g.plan.price || price < g.plan.price)))) g.plan = { src, size: u.from_size_sqft || null, price };
    rows.set(label, g);
  }
  return [...rows.values()].sort((a, b) => a.order - b.order);
}
