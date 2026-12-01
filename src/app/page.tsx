import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { Logo } from "@/components/logo";
import { Icon, type IconName } from "@/components/icons";

export const metadata: Metadata = {
  title: "PropMate · Checkmate every deal",
  description:
    "The simple real estate CRM for the UAE: every lead in one place, every follow-up on time. Bayut, Property Finder, Dubizzle, Meta and WhatsApp, in one CRM.",
};

const SOURCES = ["Property Finder", "Bayut", "Dubizzle", "Meta Ads", "Google Ads", "Your website", "WhatsApp", "Referrals", "Walk-ins"];

const FEATURES: { icon: IconName; title: string; body: string; points: string[] }[] = [
  {
    icon: "inbox",
    title: "Lead capture from every channel",
    body: "One pipeline for portals, ads, your website and walk-ins. No spreadsheets, no copy-paste.",
    points: ["Lead intake API with a secure key", "Website forms, Zapier, Meta and Google", "Manual entry for calls and walk-ins"],
  },
  {
    icon: "layers",
    title: "Automatic duplicate merging",
    body: "The same buyer enquiring on Bayut and Property Finder becomes one lead with the full history.",
    points: ["Matches on phone and email", "UAE number formats normalised", "Repeat enquiries logged on the timeline"],
  },
  {
    icon: "zap",
    title: "Instant round-robin assignment",
    body: "Every new lead goes to the next available agent the moment it arrives.",
    points: ["Fair rotation across the team", "Switch routing on or off per agent", "Managers can reassign in one click"],
  },
  {
    icon: "clock",
    title: "Speed-to-lead built in",
    body: "Each new lead creates a high-priority “call within 15 minutes” task for its agent.",
    points: ["First response time tracked", "Untouched leads flagged", "Leads move to Follow-up when you log a call"],
  },
  {
    icon: "flame",
    title: "Lead scoring",
    body: "Every lead gets a 0–100 score from budget, source, detail and contactability, so agents call the hottest first.",
    points: ["Hot, Warm and Cool labels", "Hottest leads on the dashboard", "Sort and filter by score"],
  },
  {
    icon: "activity",
    title: "Full lead timeline",
    body: "Every call, WhatsApp, email, site visit, note, status change and reassignment in one place.",
    points: ["One-click activity logging", "Who did what, and when", "Nothing lost when agents change"],
  },
  {
    icon: "funnel",
    title: "Simple pipeline",
    body: "Every lead moves through plain steps: New, Follow-up, Qualified, Site visit, Negotiating, Closed.",
    points: ["Buy, rent, sell and let purposes", "Budget, area, bedrooms and property type", "Search and filter by status, source and agent"],
  },
  {
    icon: "tasks",
    title: "Tasks and follow-ups",
    body: "Overdue, today and upcoming follow-ups for each agent, with priorities.",
    points: ["High, medium and low priority", "My tasks or the whole team", "Linked to the lead"],
  },
  {
    icon: "leads",
    title: "Team and roles",
    body: "Owners, managers and agents each see exactly what they should.",
    points: ["Agents see only their own leads", "Managers see the whole company", "RERA broker card numbers on profiles"],
  },
];

const DASHBOARD = [
  { icon: "inbox", label: "New leads, with change vs the previous period" },
  { icon: "phone", label: "Call-back rate and average time to first call" },
  { icon: "pin", label: "Site visits logged" },
  { icon: "trophy", label: "Deals closed and share of leads closed" },
  { icon: "wallet", label: "Open deals value in AED" },
  { icon: "alert", label: "Needs attention: not called, no follow-up, overdue, unassigned" },
  { icon: "activity", label: "New leads per day" },
  { icon: "funnel", label: "Pipeline: how far your leads get" },
  { icon: "globe", label: "Best lead sources: which portal brings deals" },
  { icon: "clock", label: "Call-back speed: % called within 15 minutes" },
  { icon: "trophy", label: "Team ranking with site visits and pending tasks" },
  { icon: "calendar", label: "“Your next move”, today’s tasks and latest activity" },
] as const;

const ROADMAP: { icon: IconName; title: string; body: string }[] = [
  { icon: "building", title: "Listings and portal publishing", body: "Manage inventory once and publish to Property Finder, Bayut and Dubizzle feeds." },
  { icon: "globe", title: "Native portal and ad connectors", body: "Direct lead sync from portals, Meta Lead Ads and Google lead forms." },
  { icon: "chat", title: "WhatsApp Business inbox", body: "Chat with leads from inside PropMate, with templates and history on the timeline." },
  { icon: "sparkles", title: "AI assistant", body: "Smarter scoring, suggested replies, and answers to “who needs a call today?”" },
  { icon: "smartphone", title: "Mobile app", body: "iOS and Android for agents in the field, with calls logged automatically." },
  { icon: "target", title: "Targets and attendance", body: "Monthly goals per agent and check-in tracking for office and field teams." },
  { icon: "file", title: "Off-plan projects and KYC", body: "Developer projects, unit inventory, and a KYC / AML checklist per deal." },
  { icon: "funnel", title: "Assignment rules", body: "Route by source, area, project or language, and auto-reassign missed leads." },
];

const FAQ = [
  {
    q: "Who is PropMate for?",
    a: "Real estate brokerages, developers' sales teams and independent agents, starting with Dubai and the wider UAE.",
  },
  {
    q: "Can I bring in leads from Property Finder, Bayut and Dubizzle?",
    a: "Yes. Today you send leads to PropMate's lead API from your website, Zapier or any tool that can post a webhook. Native one-click portal connectors are on the roadmap.",
  },
  {
    q: "How does lead assignment work?",
    a: "New leads go round-robin to agents who have routing switched on. Managers can turn routing off for anyone and reassign a lead at any time.",
  },
  {
    q: "Can my agents see each other's leads?",
    a: "No. Agents only see the leads and tasks assigned to them. Owners and managers see the whole company.",
  },
  {
    q: "Where is my data stored?",
    a: "In a managed PostgreSQL database with row-level security switched on. Only the PropMate server can read or write your data, and every company's data is kept separate.",
  },
  {
    q: "How do I get started?",
    a: "Create a workspace in under a minute, add your agents in Settings, then connect your first lead source with your API key.",
  },
];

export default async function LandingPage() {
  const session = await getCurrentUser();
  const primaryHref = "/dashboard";
  const primaryLabel = session ? "Go to your dashboard" : "Open your dashboard";

  return (
    <div className="bg-canvas text-ink">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Link href="/" aria-label="PropMate home">
            <Logo light />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-white/70 md:flex">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#dashboard" className="hover:text-white">Dashboard</a>
            <a href="#dubai" className="hover:text-white">Built for Dubai</a>
            <a href="#roadmap" className="hover:text-white">Roadmap</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Link href="/dashboard" className="btn h-9 bg-mint text-ink hover:bg-white">
                Dashboard <Icon name="arrowRight" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="hidden px-3 text-sm text-white/80 hover:text-white sm:block">Sign in</Link>
                <Link href="/signup" className="btn h-9 bg-mint text-ink hover:bg-white">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="checker relative overflow-hidden bg-ink text-white">
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-16 md:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" /> The simple real estate CRM for the UAE
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] md:text-7xl">
              Checkmate every{" "}
              <span className="whitespace-nowrap rounded-xl bg-ink-soft px-3 text-coral">deal.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/70">
              Every lead in one place, every follow-up on time. Bayut, Property Finder, Dubizzle, Meta and WhatsApp, in
              one CRM your agents can use from day one.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={primaryHref} className="btn h-11 bg-mint px-5 text-base text-ink hover:bg-white">
                {primaryLabel} <Icon name="arrowRight" />
              </Link>
              {!session && (
                <Link href="/signup" className="btn h-11 border border-white/20 px-5 text-base text-white hover:bg-white/10">
                  Create a free workspace
                </Link>
              )}
            </div>
            <p className="mt-4 text-xs text-white/50">
              {session ? "You're signed in." : "Set up in under a minute. Your dashboard link takes you to sign in or sign up."}
            </p>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* Sources */}
      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
          <p className="text-center text-xs font-medium uppercase tracking-[0.2em] text-slate-400">One pipeline for leads from</p>
          <ul className="mt-5 flex flex-wrap justify-center gap-2">
            {SOURCES.map((s) => (
              <li key={s} className="rounded-full border border-line bg-canvas px-4 py-1.5 text-sm font-medium text-ink/80">{s}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <SectionTitle eyebrow="How it works" title="From enquiry to deal in three steps" />
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { n: "01", title: "Connect your sources", body: "Point your website, portals and ads at your PropMate lead API. Leads land in one place, duplicates merged." },
            { n: "02", title: "Assign and follow up", body: "Each lead goes to the next agent instantly with a 15-minute call task. Every call and visit is logged." },
            { n: "03", title: "Track and close", body: "Watch the funnel, source performance and agent leaderboard update live. Double down on what converts." },
          ].map((s) => (
            <li key={s.n} className="card relative overflow-hidden p-6">
              <span className="font-display text-5xl font-bold text-brand/25">{s.n}</span>
              <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle eyebrow="Everything included" title="All the tools your sales team needs" body="Every feature below is live today, in every workspace." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="group rounded-2xl border border-line bg-white p-6 transition hover:-translate-y-0.5 hover:border-brand">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-mint">
                  <Icon name={f.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{f.body}</p>
                <ul className="mt-4 space-y-1.5">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-slate-700">
                      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {p}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Dashboard */}
      <section id="dashboard" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-20 md:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionTitle align="left" eyebrow="Analytics dashboard" title="Know what drives revenue" body="A live command centre for owners and managers, and a focused view for every agent. Filter by today, 7, 30 or 90 days, or by a single agent." />
            <Link href={primaryHref} className="btn-primary mt-8 h-11 px-5">
              {primaryLabel} <Icon name="arrowRight" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {DASHBOARD.map((d) => (
              <li key={d.label} className="card flex items-start gap-3 p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint-soft text-brand-dark">
                  <Icon name={d.icon} />
                </span>
                <span className="text-sm font-medium">{d.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Dubai */}
      <section id="dubai" className="checker scroll-mt-16 relative overflow-hidden bg-ink py-20 text-white">
        <div className="relative mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle dark eyebrow="Built for the UAE" title="Made for how Dubai real estate works" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: "file", title: "RERA broker cards", body: "Store each agent's broker card number on their profile." },
              { icon: "wallet", title: "AED by default", body: "Budgets and pipeline value shown in dirhams." },
              { icon: "phone", title: "UAE phone formats", body: "050, +971 and 00971 numbers matched as one person." },
              { icon: "clock", title: "Dubai time", body: "Days, greetings and reports follow Gulf Standard Time." },
              { icon: "building", title: "Portal-first", body: "Property Finder, Bayut and Dubizzle as first-class sources." },
              { icon: "chat", title: "WhatsApp-ready", body: "Log WhatsApp conversations on the lead timeline." },
              { icon: "globe", title: "International buyers", body: "Phone numbers from any country, normalised automatically." },
              { icon: "pin", title: "Areas and communities", body: "Track Marina, JVC, Downtown, Palm and more per lead." },
            ].map((x) => (
              <div key={x.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <Icon name={x.icon as IconName} className="h-5 w-5 text-mint" />
                <h3 className="mt-3 font-semibold">{x.title}</h3>
                <p className="mt-1 text-sm text-white/60">{x.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <div className="card grid gap-8 p-8 md:grid-cols-[auto_1fr] md:p-10">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-mint">
            <Icon name="shield" className="h-7 w-7" />
          </span>
          <div>
            <h2 className="text-2xl font-bold">Your data stays yours</h2>
            <ul className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
              {[
                "Every company's data is kept separate",
                "Row-level security on every database table",
                "Encrypted connections end to end",
                "Passwords hashed, sessions signed and httpOnly",
                "Role-based access for owners, managers and agents",
                "API keys per workspace for lead intake",
              ].map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Roadmap */}
      <section id="roadmap" className="scroll-mt-16 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle eyebrow="Coming soon" title="What we're building next" body="PropMate grows every month. These are on the way." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROADMAP.map((r) => (
              <article key={r.title} className="rounded-2xl border border-dashed border-line p-5">
                <div className="flex items-center justify-between">
                  <Icon name={r.icon} className="h-5 w-5 text-ink" />
                  <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[11px] font-semibold text-brand-dark">Soon</span>
                </div>
                <h3 className="mt-3 font-semibold">{r.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{r.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16 mx-auto max-w-3xl px-4 py-20 md:px-6">
        <SectionTitle eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-white">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <Icon name="plus" className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-sm text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 md:px-6">
        <div className="checker relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-brand px-6 py-14 text-center text-white md:px-12">
          <div className="relative">
            <h2 className="text-3xl font-bold md:text-5xl">Your next move, closed.</h2>
            <p className="mx-auto mt-3 max-w-xl text-white/80">Set up in under a minute. Your team works every lead from today.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={primaryHref} className="btn h-11 bg-white px-6 text-base text-ink hover:bg-mint-soft">
                {primaryLabel} <Icon name="arrowRight" />
              </Link>
              {!session && (
                <Link href="/login" className="btn h-11 border border-white/20 px-6 text-base text-white hover:bg-white/10">Sign in</Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 md:px-6">
          <Logo />
          <p>PropMate is a product of Devmate Solutions · Dubai, UAE</p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-ink">Privacy Policy</Link>
            <Link href="/login" className="hover:text-ink">Sign in</Link>
            <Link href="/signup" className="hover:text-ink">Create workspace</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  body,
  dark = false,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  body?: string;
  dark?: boolean;
  align?: "center" | "left";
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl"}>
      <p className={`eyebrow ${dark ? "text-mint" : ""}`}>{eyebrow}</p>
      <h2 className={`mt-3 text-3xl font-bold md:text-4xl ${dark ? "text-white" : ""}`}>{title}</h2>
      {body && <p className={`mt-4 ${dark ? "text-white/60" : "text-slate-600"}`}>{body}</p>}
    </div>
  );
}

/** Illustrative product preview built from the real dashboard's visual language. */
function HeroMock() {
  const bars = [3, 5, 4, 7, 6, 9, 8, 11, 9, 12, 10, 14];
  return (
    <div className="relative" aria-label="Dashboard preview with sample data">
      <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 shadow-2xl shadow-black/40 backdrop-blur">
        <div className="rounded-xl bg-canvas p-4 text-ink">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Overview · last 30 days</p>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-500">Sample data</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { l: "New leads", v: "248", d: "+18%" },
              { l: "Called back", v: "91%", d: "+6%" },
              { l: "Deals closed", v: "17", d: "+3" },
            ].map((k) => (
              <div key={k.l} className="rounded-lg border border-line bg-white p-2.5">
                <p className="text-[10px] text-slate-500">{k.l}</p>
                <p className="text-lg font-semibold tabular-nums">{k.v}</p>
                <p className="text-[10px] font-semibold text-brand">{k.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-2 rounded-lg border border-line bg-white p-3">
            <p className="text-[10px] font-medium text-slate-500">Lead inflow</p>
            <div className="mt-2 flex h-20 items-end gap-1">
              {bars.map((b, i) => (
                <div key={i} className="flex-1 rounded-t bg-brand" style={{ height: `${(b / 14) * 100}%`, opacity: 0.55 + (i / bars.length) * 0.45 }} />
              ))}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-[10px] font-medium text-slate-500">Top sources</p>
              {[
                ["Property Finder", 82],
                ["Bayut", 64],
                ["Meta Ads", 41],
              ].map(([s, w]) => (
                <div key={s} className="mt-1.5">
                  <p className="text-[10px]">{s}</p>
                  <div className="h-1 rounded-full bg-canvas">
                    <div className="h-1 rounded-full bg-brand" style={{ width: `${w}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid place-items-center rounded-lg border border-line bg-white p-3">
              <div className="relative h-16 w-16">
                <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-canvas)" strokeWidth="4" />
                  <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-brand)" strokeWidth="4" strokeLinecap="round" strokeDasharray="81 94" />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-xs font-semibold">86%</span>
              </div>
              <p className="mt-1 text-[10px] text-slate-500">within 15 min</p>
            </div>
          </div>
        </div>
      </div>
      {/* Floating notifications */}
      <div className="absolute -left-4 top-[44%] hidden w-56 rounded-xl border border-line bg-white p-3 text-ink shadow-xl sm:block lg:-left-10">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="h-2 w-2 rounded-full bg-coral" /> New lead from Bayut
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">2-bed, Dubai Marina · call within 15 min</p>
      </div>
      <div className="absolute -bottom-5 -right-2 hidden w-52 rounded-xl border border-line bg-white p-3 text-ink shadow-xl sm:block">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <Icon name="pin" className="h-3.5 w-3.5 text-brand" /> Site visit booked
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">Villa, Dubai Hills · tomorrow 11:00</p>
      </div>
    </div>
  );
}
