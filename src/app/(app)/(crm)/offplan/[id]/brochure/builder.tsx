"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { DESIGNS, type BrochureDesign } from "@/lib/brochure-design";
import { AiFill } from "@/components/ai-fill";
import { askAiTask } from "@/lib/ai-request";
import { ImageUpload } from "@/app/(app)/settings/brand-form";
import { brochureTokenAction, shareBrochureAction } from "../../brochure-actions";

type Section = { key: "k" | "h" | "a" | "g" | "m" | "u" | "v" | "p" | "l" | "n" | "d" | "y"; label: string };
type Lead = { id: string; name: string; phone: string };
type Me = { name: string; phone: string; email: string };

type Copy = { tagline: string; highlights: { title: string; text: string }[]; about: string; location: string };
const BLANK: Copy = { tagline: "", highlights: [], about: "", location: "" };
const WRITE_FOR = { any: "Any buyer", investor: "Investor", family: "Family", luxury: "Luxury buyer", holiday: "Holiday home", first: "First-time buyer" } as const;

const SAVED = "pm-brochure-me";

export function BrochureBuilder({
  project,
  defaults,
  sections,
  leads,
  shared,
  brand,
}: {
  brand: { logo: string | null; photo: string | null; profile: boolean; accent: string | null; design: BrochureDesign; ready: boolean; manager: boolean };
  project: { id: number; name: string; photos: string[] };
  shared: { code: string; leadId: string | null; leadName: string | null; views: number; lastViewed: string | null; created: string }[];
  defaults: Me & { currency: "AED" | "USD" };
  sections: Section[];
  leads: Lead[];
}) {
  const [me, setMe] = useState<Me>({ name: defaults.name, phone: defaults.phone, email: defaults.email });
  const [forClient, setForClient] = useState("");
  const [headline, setHeadline] = useState("");
  const [note, setNote] = useState("");
  const [currency, setCurrency] = useState<"AED" | "USD">(defaults.currency);
  const [picked, setPicked] = useState<string[]>(sections.map((s) => s.key).filter((k) => k !== "v"));
  const [cover, setCover] = useState(0);
  const [design, setDesign] = useState<BrochureDesign>(brand.design);
  const [accent, setAccent] = useState<string | null>(brand.accent);
  const [copy, setCopy] = useState<Copy>(BLANK);
  const [audience, setAudience] = useState<keyof typeof WRITE_FOR>("any");
  const [brief, setBrief] = useState("");
  const [ai, setAi] = useState<{ ok?: string; error?: string } | null>(null);
  const [writing, setWriting] = useState(false);
  const [phone, setPhone] = useState(false);
  const [leadId, setLeadId] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lastShare, setLastShare] = useState<{ url: string; key: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  // Details come from the agent's account. Without a phone number there, reuse the last one typed.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Partial<Me> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off restore from this browser
      if (saved) setMe((m) => (m.phone ? m : { ...m, phone: saved.phone ?? "" }));
    } catch {
      /* ignore */
    }
  }, []);

  const input = useMemo(
    () => ({ ...me, forClient, headline, note, currency, sections: picked as Section["key"][], cover, design, accent: accent ?? undefined, ...copy }),
    [me, forClient, headline, note, currency, picked, cover, design, accent, copy],
  );

  // Re-sign the preview shortly after the agent stops typing.
  useEffect(() => {
    const t = setTimeout(() => {
      start(async () => {
        const res = await brochureTokenAction(project.id, input);
        if (res.token) {
          setToken(res.token);
          setError(null);
          try {
            localStorage.setItem(SAVED, JSON.stringify(me));
          } catch {
            /* ignore */
          }
        } else setError(res.error ?? "Could not build the brochure");
      });
    }, 500);
    return () => clearTimeout(t);
  }, [input, me, project.id]);

  const ready = !!token && !error;
  // A changed brochure gets a new link, so only show the one made from the current settings.
  const inputKey = JSON.stringify(input);
  const shareUrl = lastShare?.key === inputKey ? lastShare.url : null;
  const message = (link: string, name?: string) =>
    `${name ? `Hi ${name.split(" ")[0]}, ` : ""}here is the brochure for *${project.name}* with prices, payment plan and floor plans:\n${link}\n\n${me.name}${me.phone ? `\n${me.phone}` : ""}`;
  const lead = leads.find((l) => l.id === leadId);

  /**
   * Every share goes through a tracked short link. A tab is opened straight away (browsers block
   * pop-ups opened after a wait) and pointed at WhatsApp or the brochure once the link exists.
   */
  async function share(kind: "copy" | "whatsapp" | "pdf" | "open" | "lead") {
    if (!ready || sharing || (kind === "lead" && !lead)) return;
    const tab = kind === "copy" ? null : window.open("about:blank", "_blank");
    setSharing(true);
    try {
      const res = await shareBrochureAction(project.id, project.name, input, kind === "lead" ? lead!.id : undefined);
      if (!res.code) {
        tab?.close();
        setError(res.error ?? "Could not create the link");
        return;
      }
      const link = `${window.location.origin}/b/${res.code}`;
      if (kind !== "lead") setLastShare({ url: link, key: inputKey });
      if (kind === "copy") {
        await navigator.clipboard.writeText(link).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } else if (tab) {
        tab.opener = null;
        tab.location.href =
          kind === "whatsapp"
            ? `https://wa.me/?text=${encodeURIComponent(message(link))}`
            : kind === "lead"
              ? `https://wa.me/${lead!.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message(link, lead!.name))}`
              : kind === "pdf"
                ? `${link}?print=1`
                : link;
      }
      router.refresh();
    } finally {
      setSharing(false);
    }
  }

  /** Fill in the words. Everything stays editable. */
  async function write() {
    setAi(null);
    setWriting(true);
    const res = await askAiTask("brochure", project.id, { audience, client: forClient || lead?.name, leadId: leadId || undefined, brief });
    setWriting(false);
    const d = res.draft;
    if (!d) return setAi({ error: res.error ?? "Couldn't write it. Try again." });
    setHeadline(d.headline);
    setNote(d.note);
    setCopy({ tagline: d.tagline, highlights: d.highlights, about: d.about, location: d.location });
    // The company's chosen look wins; otherwise the AI picks one that suits the project.
    if (!brand.ready || design === "classic") setDesign(d.design);
    if (lead && !forClient) setForClient(lead.name);
    setAi({ ok: res.notice ?? `Written by ${res.by}. Read it through and change anything you like.` });
  }

  /** What the single-field AI buttons know besides the project itself. */
  const context = { Client: forClient || lead?.name, "Write for": WRITE_FOR[audience], "Please mention": brief };

  const toggle = (k: string) => setPicked((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-5">
        {brand.ready && (
          <section className="card space-y-4 p-5">
            <div>
              <h2 className="font-semibold">Logo and photo</h2>
              <p className="text-xs text-slate-500">Saved once and shown on every brochure.</p>
            </div>
            {brand.manager ? (
              <ImageUpload kind="logo" src={brand.logo} label="Company logo" hint="For the whole company. PNG or JPG." />
            ) : (
              !brand.logo && <p className="text-xs text-slate-500">No company logo yet. Ask your manager to add it.</p>
            )}
            <ImageUpload kind="photo" src={brand.photo} label="Your profile photo" hint="A clear head-and-shoulders photo." />
          </section>
        )}

        <section className="card space-y-3 border-violet/30 p-5">
          <div>
            <h2 className="font-semibold">Generate the whole brochure with AI</h2>
            <p className="text-xs text-slate-500">Writes the headline, letter, reasons to buy and descriptions from this project&apos;s own facts.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Write for">
              <select className="input" value={audience} onChange={(e) => setAudience(e.target.value as keyof typeof WRITE_FOR)}>
                {Object.entries(WRITE_FOR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Lead (optional)">
              <select className="input" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">No one yet</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Anything to mention? (optional)">
            <input className="input" value={brief} maxLength={300} placeholder="e.g. they want to be near schools" onChange={(e) => setBrief(e.target.value)} />
          </Field>
          <button type="button" className="btn w-full bg-violet text-white hover:opacity-90" disabled={writing} onClick={write}>{writing ? "Writing… up to a minute" : copy.about ? "Generate again with AI" : "Generate with AI"}</button>
          {ai?.error && <p className="break-words text-sm text-coral-dark" role="alert">{ai.error}</p>}
          {ai?.ok && <p className="text-sm text-slate-600" role="status">{ai.ok}</p>}
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Design</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(DESIGNS) as BrochureDesign[]).map((k) => {
              const t = DESIGNS[k];
              return (
                <button key={k} type="button" aria-pressed={design === k} onClick={() => setDesign(k)} className={`overflow-hidden rounded-lg border text-left ${design === k ? "border-brand ring-2 ring-brand/30" : "border-line"}`}>
                  <span className="flex h-14 items-end gap-1.5 p-2" style={{ background: t.paper }}>
                    <span className="text-lg font-bold leading-none" style={{ color: t.ink, fontFamily: k === "classic" ? undefined : "Georgia, serif" }}>Aa</span>
                    <span className="mb-0.5 h-1 w-6" style={{ background: accent ?? t.accent }} />
                  </span>
                  <span className="block px-2 py-1.5 text-xs"><b>{t.label}</b><br /><span className="text-slate-500">{t.hint}</span></span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Colour <input type="color" value={accent ?? DESIGNS[design].accent} onChange={(e) => setAccent(e.target.value)} className="h-8 w-12 rounded border border-line" /></label>
            {accent !== null && <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => setAccent(null)}>Use the design&apos;s own</button>}
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Your profile</h2>
            {brand.ready && <Link href="/profile" className="text-xs font-medium text-brand hover:underline">{brand.profile ? "Edit full profile" : "Add bio, languages and more"}</Link>}
          </div>
          <Field label="Name on the brochure">
            <input className="input" value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone / WhatsApp">
              <input className="input" value={me.phone} placeholder="+971 50 123 4567" onChange={(e) => setMe({ ...me, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className="input" type="email" value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} />
            </Field>
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Personal touch</h2>
          <Field label="Prepared for (optional)">
            <input className="input" value={forClient} placeholder="e.g. Mr. Khalid Al Rashid" maxLength={80} onChange={(e) => setForClient(e.target.value)} />
          </Field>
          <Field label="Headline" ai={<AiFill kind="brochure_headline" value={headline} onText={setHeadline} reellyId={project.id} fields={context} />}>
            <input className="input" value={headline} placeholder={`e.g. Your new home in ${project.name}`} maxLength={90} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
          <Field label={`Letter · ${note.length}/700`} ai={<AiFill kind="brochure_letter" value={note} onText={setNote} reellyId={project.id} leadId={leadId || undefined} fields={context} />}>
            <textarea className="input min-h-24 py-2" value={note} maxLength={700} placeholder="Why this project fits them, a viewing invite, a limited offer…" onChange={(e) => setNote(e.target.value)} />
          </Field>
        </section>

        <details className="card p-5">
            <summary className="cursor-pointer font-semibold">Words on the pages</summary>
            <div className="mt-4 space-y-3">
              <Field label="Line under the headline" ai={<AiFill kind="brochure_tagline" value={copy.tagline} onText={(t) => setCopy((c) => ({ ...c, tagline: t }))} reellyId={project.id} fields={context} />}><input className="input" value={copy.tagline} maxLength={140} onChange={(e) => setCopy({ ...copy, tagline: e.target.value })} /></Field>
              {copy.highlights.map((h, i) => {
                const set = (v: Partial<typeof h>) => setCopy({ ...copy, highlights: copy.highlights.map((x, j) => (j === i ? { ...x, ...v } : x)) });
                return (
                  <div key={i} className="space-y-1.5">
                    <span className="label">Reason {i + 1}</span>
                    <input className="input" aria-label={`Reason ${i + 1} title`} value={h.title} maxLength={50} onChange={(e) => set({ title: e.target.value })} />
                    <textarea className="input" aria-label={`Reason ${i + 1} text`} rows={2} value={h.text} maxLength={180} onChange={(e) => set({ text: e.target.value })} />
                  </div>
                );
              })}
              <Field label="About the project" ai={<AiFill kind="brochure_about" value={copy.about} onText={(t) => setCopy((c) => ({ ...c, about: t }))} reellyId={project.id} fields={context} />}><textarea className="input min-h-36" value={copy.about} maxLength={1100} onChange={(e) => setCopy({ ...copy, about: e.target.value })} /></Field>
              <Field label="About the area" ai={<AiFill kind="brochure_location" value={copy.location} onText={(t) => setCopy((c) => ({ ...c, location: t }))} reellyId={project.id} fields={context} />}><textarea className="input" rows={3} value={copy.location} maxLength={400} onChange={(e) => setCopy({ ...copy, location: e.target.value })} /></Field>
            </div>
        </details>

        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">What to show</h2>
          <div className="space-y-2">
            {sections.map((s) => (
              <label key={s.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(s.key)} onChange={() => toggle(s.key)} className="h-4 w-4 accent-brand" />
                {s.label}
                {s.key === "v" && <span className="text-xs text-slate-500">(check the preview before sending)</span>}
              </label>
            ))}
          </div>
          <div>
            <p className="label">Prices in</p>
            <div className="inline-flex rounded-lg border border-line p-0.5">
              {(["AED", "USD"] as const).map((c) => (
                <button key={c} type="button" onClick={() => setCurrency(c)} className={`rounded-md px-3 py-1 text-sm font-medium ${currency === c ? "bg-ink text-white" : "text-slate-600"}`}>{c}</button>
              ))}
            </div>
          </div>
          {project.photos.length > 1 && (
            <div>
              <p className="label">Cover photo</p>
              <div className="grid grid-cols-5 gap-1.5">
                {project.photos.map((src, i) => (
                  <button key={src} type="button" onClick={() => setCover(i)} className={`aspect-square overflow-hidden rounded-md ring-2 ${cover === i ? "ring-brand" : "ring-transparent"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <section className="card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" disabled={!ready || sharing} onClick={() => share("copy")}>{copied ? "Link copied" : "Copy link"}</button>
            <button type="button" className="btn-secondary" disabled={!ready || sharing} onClick={() => share("whatsapp")}>Share on WhatsApp</button>
            <button type="button" className="btn-secondary" disabled={!ready || sharing} onClick={() => share("pdf")}>Save as PDF</button>
            <button type="button" className="btn-secondary" disabled={!ready || sharing} onClick={() => share("open")}>Open</button>
            <span className="ml-auto text-xs text-slate-500">{pending || sharing ? "Updating…" : error ? <span className="text-coral">{error}</span> : ready ? "Ready to share" : ""}</span>
          </div>
          {shareUrl && (
            <p className="truncate rounded-lg bg-canvas px-3 py-2 font-mono text-xs text-slate-600">{shareUrl}</p>
          )}
          {leads.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <span className="text-sm text-slate-600">Send to a lead:</span>
              <select className="input h-9 w-auto min-w-56 py-0" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">Choose a lead…</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <button type="button" className="btn-secondary h-9" disabled={!lead || !ready || sharing} onClick={() => share("lead")}>Send on WhatsApp</button>
              <span className="text-xs text-slate-500">You&apos;ll be notified when they open it.</span>
            </div>
          )}
        </section>

        {shared.length > 0 && (
          <section className="card overflow-x-auto p-4">
            <h2 className="mb-2 font-semibold">Shared brochures</h2>
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr><th className="pb-2 font-medium">Sent to</th><th className="pb-2 font-medium">Opens</th><th className="pb-2 font-medium">Last opened</th><th className="pb-2 font-medium">Shared</th><th className="pb-2" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shared.map((x) => (
                  <tr key={x.code}>
                    <td className="py-2">{x.leadId ? <a href={`/leads/${x.leadId}`} className="font-medium hover:underline">{x.leadName}</a> : <span className="text-slate-500">Anyone with the link</span>}</td>
                    <td className="py-2 tabular-nums">{x.views > 0 ? <span className="rounded-full bg-coral-soft px-2 py-0.5 text-xs font-semibold text-coral-dark">{x.views}</span> : <span className="text-slate-400">0</span>}</td>
                    <td className="py-2 text-slate-600">{x.lastViewed ?? "Not yet"}</td>
                    <td className="py-2 text-slate-500">{x.created}</td>
                    <td className="py-2 text-right"><a href={`/b/${x.code}`} target="_blank" rel="noreferrer" className="text-xs text-brand hover:underline">Open</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <div className="space-y-4 lg:sticky lg:top-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Preview</h2>
          <div className="inline-flex rounded-lg border border-line bg-white p-0.5">
            {[false, true].map((m) => <button key={String(m)} type="button" aria-pressed={phone === m} onClick={() => setPhone(m)} className={`rounded-md px-3 py-1 text-sm font-medium ${phone === m ? "bg-ink text-white" : "text-slate-600"}`}>{m ? "Phone" : "PDF"}</button>)}
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {token ? (
            <Preview key={`${brand.logo} ${brand.photo}`} src={`/b/${token}?preview=1`} phone={phone} />
          ) : (
            <div className="flex h-96 items-center justify-center text-sm text-slate-500">Building your brochure…</div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}

/** The brochure at real size, scaled down to fit. Keeps its place when an edit reloads it. */
function Preview({ src, phone }: { src: string; phone: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const scroll = useRef(0);
  const [w, setW] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const real = phone ? 390 : 1340;
  const scale = w ? Math.min(1, w / real) : 1;
  const H = 820;
  return (
    <div ref={box} className="flex justify-center overflow-hidden bg-slate-100" style={{ height: H }}>
      {w > 0 && (
        <div style={{ width: real * scale, height: H }}>
          <iframe
            key={phone ? "phone" : "pdf"}
            ref={frame}
            src={src}
            title="Brochure preview"
            style={{ width: real, height: H / scale, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }}
            onLoad={() => {
              const win = frame.current?.contentWindow;
              if (!win) return;
              win.scrollTo(0, scroll.current);
              win.addEventListener("scroll", () => (scroll.current = win.scrollY), { passive: true });
            }}
          />
        </div>
      )}
    </div>
  );
}

function Field({ label, ai, children }: { label: string; ai?: React.ReactNode; children: React.ReactNode }) {
  const field = (
    <label className="block">
      <span className={ai ? "label leading-6" : "label"}>{label}</span>
      {children}
    </label>
  );
  return ai ? <div className="relative">{field}<div className="absolute right-0 top-0">{ai}</div></div> : field;
}
