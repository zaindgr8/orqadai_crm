"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { brochureTokenAction, shareBrochureAction } from "../../brochure-actions";

type Section = { key: "g" | "k" | "p" | "u" | "l" | "a"; label: string };
type Lead = { id: string; name: string; phone: string };
type Me = { name: string; phone: string; email: string };

const SAVED = "pm-brochure-me";

export function BrochureBuilder({
  project,
  defaults,
  sections,
  leads,
  shared,
}: {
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
  const [picked, setPicked] = useState<string[]>(sections.map((s) => s.key));
  const [cover, setCover] = useState(0);
  const [leadId, setLeadId] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lastShare, setLastShare] = useState<{ url: string; key: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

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
              <select className="input h-9 w-auto min-w-56" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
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
