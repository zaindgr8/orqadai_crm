import { Icon, type IconName } from "@/components/icons";
import { LogoMark } from "@/components/logo";

/** Pictures of the product for the public site. Names and numbers are made up and labelled as samples. */

const Sample = ({ dark = false }: { dark?: boolean }) => (
  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${dark ? "bg-white/10 text-white/70" : "bg-canvas text-slate"}`}>Sample</span>
);

function Bubble({ who, children }: { who: "client" | "ai"; children: React.ReactNode }) {
  return (
    <p className={`w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${who === "ai" ? "ml-auto rounded-br-sm bg-violet text-white" : "rounded-bl-sm bg-white/10 text-white"}`}>
      {children}
    </p>
  );
}

/** A chat in Engage becoming a lead in the CRM. */
export function HeroMock() {
  return (
    <div className="relative rounded-[2rem] bg-peach p-4 sm:p-6" role="img" aria-label="A WhatsApp chat answered by the AI agent in Engage becomes a qualified lead in the CRM">
      <div className="rounded-2xl bg-ink p-4 text-white">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <p className="flex items-center gap-2 text-sm font-bold"><Icon name="chat" className="h-4 w-4 text-violet-300" /> Engage <span className="font-normal text-white/60">WhatsApp</span></p>
          <Sample dark />
        </div>
        <div className="mt-3 space-y-2">
          <Bubble who="client">Hi, is the 2 bed in Marina still available?</Bubble>
          <Bubble who="ai">Hi Sarah, yes it is. Is it to live in, and what budget do you have in mind?</Bubble>
          <Bubble who="client">To live in, up to 2.4M. Can I see it Saturday?</Bubble>
        </div>
      </div>
      <div className="mx-auto flex w-fit items-center gap-2 py-2.5 text-xs font-bold text-coral-dark">
        <svg viewBox="0 0 12 20" className="h-5 w-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 1v17M1.5 13.5 6 18l4.5-4.5" /></svg>
        Saved as a lead and given to an agent
      </div>
      <div className="rounded-2xl bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold">Sarah M.</p>
            <p className="text-sm text-slate">2 bed, Dubai Marina, up to AED 2.4M</p>
          </div>
          <span className="shrink-0 rounded-full bg-stage-follow px-2.5 py-1 text-xs font-bold text-[#7a5600]">Follow-up</span>
        </div>
        <div className="mt-3 flex items-start gap-3 rounded-xl bg-canvas p-3">
          <LogoMark size={26} />
          <p className="text-sm"><span className="font-bold">Nova:</span> Wants to view on Saturday. Call today and fix a time.</p>
        </div>
      </div>
    </div>
  );
}

/** The CRM dashboard. */
export function DashboardMock() {
  const stages = [["New", 20, "#b8431f"], ["Follow-up", 14, "#cc6647"], ["Qualified", 9, "#d98a71"], ["Site visit", 6, "#e3a997"], ["Closed", 3, "#5b3df5"]] as const;
  const tiles = [["New leads", "20"], ["Called back", "85%"], ["Site visits", "6"], ["Commission", "AED 344K"]];
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-canvas" role="img" aria-label="The CRM dashboard: next move, key numbers, pipeline and team">
      <div className="bg-ink p-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <p className="text-lg font-bold">Good morning, Sara</p>
          <Sample dark />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/5 p-4">
          <div>
            <p className="text-xs font-semibold text-coral">Your next move</p>
            <p className="font-bold">Call James about the 1 bed in JVC</p>
            <p className="text-sm text-white/60">From Bayut, 4 minutes ago, not called yet</p>
          </div>
          <span className="rounded-lg bg-coral px-4 py-2 text-sm font-bold text-ink">Call</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-white p-3">
            <p className="text-xs text-slate">{k}</p>
            <p className="whitespace-nowrap text-lg font-bold">{v}</p>
          </div>
        ))}
      </div>
      <div className="px-4 pb-4">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-sm font-bold">Pipeline</p>
          <div className="mt-3 space-y-2">
            {stages.map(([label, n, color]) => (
              <div key={label} className="grid grid-cols-[5rem_minmax(0,1fr)_1.5rem] items-center gap-3 text-sm">
                <span className="text-slate">{label}</span>
                <span className="h-3 rounded-full" style={{ width: `${(n / 20) * 100}%`, background: color }} />
                <span className="text-right font-bold tabular-nums">{n}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The Engage inbox. */
export function InboxMock() {
  const chats: { name: string; last: string; icon: IconName; tag: string; hot?: boolean }[] = [
    { name: "Sarah M.", last: "Saturday at 11 works, thank you", icon: "chat", tag: "Hot", hot: true },
    { name: "dubai.homes.fan", last: "Commented “price” on your reel", icon: "smartphone", tag: "Instagram" },
    { name: "Karim A.", last: "Call finished: wants a payment plan", icon: "phone", tag: "AI call" },
    { name: "Elena P.", last: "Can I speak to someone?", icon: "leads", tag: "Needs you", hot: true },
  ];
  return (
    <div className="rounded-3xl bg-white p-4 text-ink sm:p-5" role="img" aria-label="The Engage inbox with WhatsApp, Instagram and AI call conversations">
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="font-bold">Inbox</p>
        <Sample />
      </div>
      <ul className="mt-3 divide-y divide-line">
        {chats.map((c) => (
          <li key={c.name} className="flex items-center gap-3 px-1 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-violet-soft text-violet"><Icon name={c.icon} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{c.name}</span>
              <span className="block truncate text-sm text-slate">{c.last}</span>
            </span>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${c.hot ? "bg-coral text-ink" : "bg-canvas text-slate"}`}>{c.tag}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 rounded-2xl bg-violet-soft p-4">
        <p className="text-sm"><span className="font-bold text-violet">AI agent</span> answered Sarah in seconds, and found out the budget and when to view. Elena was passed to your team.</p>
      </div>
    </div>
  );
}

/** Pasted words becoming a filled-in lead. */
export function PasteMock() {
  const filled = [["Name", "Aisha K."], ["Looking to", "Rent"], ["Type", "Apartment"], ["Bedrooms", "2"], ["Area", "JVC"], ["Budget", "AED 90,000"]];
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" role="img" aria-label="A pasted message is turned into a filled-in lead form">
      <div className="flex flex-col rounded-2xl border border-dashed border-violet/50 bg-violet-soft/60 p-5">
        <p className="text-sm font-bold text-violet">You paste or say</p>
        <p className="mt-3 flex-1 text-lg leading-snug">“Aisha called, wants a 2 bed flat to rent in JVC, 90k max, moving next month”</p>
        <p className="mt-4 w-fit rounded-full bg-violet px-3 py-1.5 text-xs font-bold text-white">Fill in the form</p>
      </div>
      <dl className="rounded-2xl border border-line bg-white p-5">
        <p className="text-sm font-bold">You get a lead, ready to check and save</p>
        {filled.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-line py-2 text-sm last:border-0 last:pb-0">
            <dt className="text-slate">{k}</dt>
            <dd className="font-bold">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Who sees whom. */
export function TeamMock() {
  const rows = [
    { name: "Owner", sees: "Sees the whole company", pad: "", pill: "bg-ink text-white" },
    { name: "Head of Sales", sees: "Sees every team under them", pad: "ml-5 sm:ml-8", pill: "bg-violet text-white" },
    { name: "Manager, Off-plan", sees: "Sees their own agents", pad: "ml-10 sm:ml-16", pill: "bg-violet-soft text-violet" },
    { name: "Agent", sees: "Sees their own leads", pad: "ml-[3.75rem] sm:ml-24", pill: "bg-peach text-coral-dark" },
  ];
  return (
    <ol className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name} className={`${r.pad} flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-line bg-white px-4 py-3`}>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${r.pill}`}>{r.name}</span>
          <span className="text-sm text-slate">{r.sees}</span>
        </li>
      ))}
    </ol>
  );
}
