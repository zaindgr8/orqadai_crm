"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { brochureTokenAction, logBrochureSentAction } from "../../brochure-actions";

type Section = { key: "g" | "k" | "p" | "u" | "l" | "a"; label: string };
type Lead = { id: string; name: string; phone: string };
type Me = { name: string; phone: string; email: string };

const SAVED = "pm-brochure-me";

export function BrochureBuilder({
  project,
  defaults,
  sections,
  leads,
}: {
  project: { id: number; name: string; photos: string[] };
  defaults: Me & { currency: "AED" | "USD" };
  sections: Section[];
  leads: Lead[];
}) {
  const [me, setMe] = useState<Me>({ name: defaults.name, phone: defaults.phone, email: defaults.email });
  const [forClient, setForClient] = useState("");
  const [headline, setHeadline] = useState("");
  const [note, setNote] = useState("");
  const [currency, setCurrency] = useState<"AED" | "USD">(defaults.currency);
  const [picked, setPicked] = useState<string[]>(sections.map((s) => s.key));
  const [cover, setCover] = useState(0);
  const [leadId, setLeadId] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  // Agents type their details once; reuse them on the next brochure.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Partial<Me> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off restore from this browser
      if (saved) setMe((m) => ({ name: saved.name || m.name, phone: saved.phone || m.phone, email: saved.email || m.email }));
    } catch {
      /* ignore */
    }
  }, []);

  const input = useMemo(
    () => ({ ...me, forClient, headline, note, currency, sections: picked as Section["key"][], cover }),
    [me, forClient, headline, note, currency, picked, cover],
  );

  // Re-sign the link shortly after the agent stops typing; the preview follows it.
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

  const url = token && typeof window !== "undefined" ? `${window.location.origin}/b/${token}` : "";
  const message = (name?: string) =>
    `${name ? `Hi ${name.split(" ")[0]}, ` : ""}here is the brochure for *${project.name}* with prices, payment plan and floor plans:\n${url}\n\n${me.name}${me.phone ? `\n${me.phone}` : ""}`;
  const lead = leads.find((l) => l.id === leadId);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function sendToLead() {
    if (!lead || !url) return;
    window.open(`https://wa.me/${lead.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message(lead.name))}`, "_blank", "noopener");
    void logBrochureSentAction(lead.id, project.name, url);
  }

  const toggle = (k: string) => setPicked((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-5">
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Your details</h2>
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
          <Field label="Headline (optional)">
            <input className="input" value={headline} placeholder={`e.g. Your new home in ${project.name}`} maxLength={90} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
          <Field label={`Note to the client (optional) · ${note.length}/400`}>
            <textarea className="input min-h-24 py-2" value={note} maxLength={400} placeholder="Why this project fits them, a viewing invite, a limited offer…" onChange={(e) => setNote(e.target.value)} />
          </Field>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">What to show</h2>
          <div className="space-y-2">
            {sections.map((s) => (
              <label key={s.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(s.key)} onChange={() => toggle(s.key)} className="h-4 w-4 accent-brand" />
                {s.label}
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
            <button type="button" className="btn-primary" disabled={!url} onClick={copy}>{copied ? "Link copied" : "Copy link"}</button>
            <a className={`btn-secondary ${url ? "" : "pointer-events-none opacity-50"}`} href={url ? `https://wa.me/?text=${encodeURIComponent(message())}` : undefined} target="_blank" rel="noreferrer">Share on WhatsApp</a>
            <a className={`btn-secondary ${url ? "" : "pointer-events-none opacity-50"}`} href={url ? `${url}?print=1` : undefined} target="_blank" rel="noreferrer">Save as PDF</a>
            <a className={`btn-secondary ${url ? "" : "pointer-events-none opacity-50"}`} href={url || undefined} target="_blank" rel="noreferrer">Open</a>
            <span className="ml-auto text-xs text-slate-500">{pending ? "Updating…" : error ? <span className="text-coral">{error}</span> : url ? "Ready to share" : ""}</span>
          </div>
          {leads.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <span className="text-sm text-slate-600">Send to a lead:</span>
              <select className="input h-9 w-auto min-w-56" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">Choose a lead…</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <button type="button" className="btn-secondary h-9" disabled={!lead || !url} onClick={sendToLead}>Send on WhatsApp</button>
              <span className="text-xs text-slate-500">Logged on the lead&apos;s timeline.</span>
            </div>
          )}
        </section>

        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {token ? (
            <iframe key={token} src={`/b/${token}?preview=1`} title="Brochure preview" className="h-[1100px] w-full" />
          ) : (
            <div className="flex h-96 items-center justify-center text-sm text-slate-500">Building your brochure…</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
