import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { Logo, LogoMark } from "@/components/logo";
import { Icon, type IconName } from "@/components/icons";
import { SITE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  alternates: { canonical: "/" },
  openGraph: { url: "/" },
  description:
    "Orqad AI CRM is the AI-powered real estate CRM for the UAE. Bayut, Property Finder, Dubizzle, Meta and WhatsApp leads in one pipeline, with Nova, your AI sales teammate. You approve, and you close.",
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
  { icon: "smartphone", title: "Mobile app", body: "iOS and Android for agents in the field, with calls logged automatically." },
  { icon: "funnel", title: "Assignment rules", body: "Route by source, area, project or language, and auto-reassign missed leads." },
  { icon: "building", title: "Portal publishing", body: "Manage listings once and publish them to Property Finder, Bayut and Dubizzle." },
  { icon: "file", title: "KYC and AML per deal", body: "A checklist and document store for every deal, ready for compliance checks." },
];

/** Built and live today: the newer modules. */
const NEW_TODAY: { icon: IconName; title: string; body: string }[] = [
  { icon: "sparkles", title: "Nova, your AI teammate", body: "Ask about your pipeline in plain words and get your next move. Runs on your own AI key." },
  { icon: "chat", title: "Meta and WhatsApp", body: "Facebook lead forms and WhatsApp Business connected to the lead timeline." },
  { icon: "globe", title: "Every UAE off-plan launch", body: "Prices, payment plans and handover dates on an interactive map, refreshed daily." },
  { icon: "file", title: "Branded brochures", body: "Share a project brochure with your name and number, and see when the client opens it." },
  { icon: "wallet", title: "Deals and commission", body: "Track every deal from offer to transfer, with commission per agent." },
  { icon: "layers", title: "Bulk lead import", body: "Bring your old CRM's leads over from Excel, CSV or Google Sheets, cleaned up automatically." },
];

const FAQ = [
  {
    q: "Who is Orqad AI CRM for?",
    a: "Real estate brokerages, developers' sales teams and independent agents, starting with Dubai and the wider UAE.",
  },
  {
    q: "Can I bring in leads from Property Finder, Bayut and Dubizzle?",
    a: "Yes. Connect each portal from Integrations, or send leads to your Orqad AI CRM lead API from your website, Zapier or any tool that can post a webhook. Meta lead forms and WhatsApp connect in a few clicks.",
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
    q: "What is Orqad AI?",
    a: "Orqad AI is the family of AI teammates for business. Orqad AI CRM is its sales teammate, Nova, built for real estate teams in the UAE.",
  },
  {
    q: "What else is in Orqad AI besides the CRM?",
    a: "Orqad AI Engage is a shared WhatsApp and Instagram inbox with an AI assistant, Orqad AI Email runs outreach campaigns, and Orqad AI SEO tracks your Google rankings, competitors, backlinks and AI visibility. Each one is switched on for your company when you need it.",
  },
  {
    q: "Where is my data stored?",
    a: "In a managed PostgreSQL database with row-level security switched on. Only the Orqad AI CRM server can read or write your data, and every company's data is kept separate.",
  },
  {
    q: "How do I get started?",
    a: "Create a workspace in under a minute, add your agents, import your existing leads from a spreadsheet, then connect your first lead source.",
  },
];

export default async function LandingPage() {
  const session = await getCurrentUser();
  const primaryHref = "/dashboard";
  const primaryLabel = session ? "Go to your dashboard" : "Start my pipeline";

  const url = siteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}/#organization`,
        name: "Orqad AI",
        url,
        logo: `${url}/icon.svg`,
        slogan: SITE.tagline,
        areaServed: ["AE", "Dubai"],
      },
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        name: SITE.name,
        url,
        inLanguage: "en-AE",
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        url,
        description: SITE.description,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Real estate CRM",
        operatingSystem: "Web",
        areaServed: "AE",
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };

  return (
    <div className="bg-cream text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Link href="/" aria-label="Orqad AI CRM home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate md:flex">
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#dashboard" className="hover:text-ink">Dashboard</a>
            <a href="#dubai" className="hover:text-ink">Built for Dubai</a>
            <a href="#roadmap" className="hover:text-ink">Roadmap</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Link href="/dashboard" className="btn h-10 rounded-full bg-ink px-5 text-white hover:bg-ink-soft">
                Dashboard <Icon name="arrowRight" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="hidden px-3 text-sm font-medium text-slate hover:text-ink sm:block">Sign in</Link>
                <Link href="/signup" className="btn h-10 rounded-full bg-ink px-5 text-white hover:bg-ink-soft">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 md:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
          <div>
            <h1>
              <span className="inline-flex rounded-full bg-peach px-3 py-1 text-xs font-extrabold uppercase tracking-[0.18em] text-coral-dark">
                AI real estate CRM · Dubai &amp; the UAE
              </span>
              <span className="mt-6 block text-5xl font-extrabold leading-[1.02] tracking-[-0.04em] md:text-7xl">
                Where Business Meets Intelligence<span className="text-coral">.</span>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-slate">
              Every lead from Bayut, Property Finder, Dubizzle, Meta and WhatsApp in one pipeline. Nova, your AI sales teammate,
              keeps every follow-up on time and tells you who to call next. You approve, and you close.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href={primaryHref} className="btn h-12 rounded-full bg-ink px-6 text-base text-white hover:bg-ink-soft">
                {primaryLabel} <Icon name="arrowRight" />
              </Link>
              <span className="text-sm text-slate">Part of the <span className="font-semibold text-violet">Orqad AI</span> family</span>
            </div>
            <p className="mt-4 text-xs text-slate/80">
              {session ? "You're signed in." : "Set up in under a minute. Bring your existing leads from a spreadsheet."}
            </p>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* Sources */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
          <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-slate/70">One pipeline for leads from</p>
          <ul className="mt-5 flex flex-wrap justify-center gap-2">
            {SOURCES.map((s) => (
              <li key={s} className="rounded-full border border-line bg-cream px-4 py-1.5 text-sm font-medium text-ink/80">{s}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <SectionTitle eyebrow="How it works" title="From enquiry to deal in three steps" />
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { n: "01", title: "Bring in your leads", body: "Connect portals, Meta and your website, or import your old CRM from a spreadsheet. Duplicates merged." },
            { n: "02", title: "Assign and follow up", body: "Each lead goes to the next agent instantly with a 15-minute call task. Every call and visit is logged." },
            { n: "03", title: "Approve and close", body: "Nova flags who needs a call and what to send. Watch sources, funnel and team update live." },
          ].map((s) => (
            <li key={s.n} className="relative overflow-hidden rounded-3xl border border-line bg-white p-6">
              <span className="font-display text-5xl font-extrabold text-coral/40">{s.n}</span>
              <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm text-slate">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* New today */}
      <section className="mx-auto max-w-6xl px-4 pb-20 md:px-6">
        <div className="rounded-[2rem] bg-peach p-6 md:p-10">
          <SectionTitle align="left" eyebrow="New in Orqad AI CRM" title="More than a lead list" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {NEW_TODAY.map((f) => (
              <article key={f.title} className="rounded-2xl bg-white p-5">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-coral text-ink">
                  <Icon name={f.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-3 font-bold">{f.title}</h3>
                <p className="mt-1 text-sm text-slate">{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle eyebrow="Everything included" title="All the tools your sales team needs" body="Every feature below is live today, in every workspace." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="group rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-0.5 hover:border-coral">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-coral">
                  <Icon name={f.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-bold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate">{f.body}</p>
                <ul className="mt-4 space-y-1.5">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-ink/80">
                      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-coral-dark" /> {p}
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
            <SectionTitle align="left" eyebrow="Analytics dashboard" title="Know what drives revenue" body="A live command centre for owners and managers, and a focused view for every agent. Filter by today, 7, 30 or 90 days, or by a single agent. Every number comes from your own data." />
            <Link href={primaryHref} className="btn mt-8 h-12 rounded-full bg-ink px-6 text-white hover:bg-ink-soft">
              {primaryLabel} <Icon name="arrowRight" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {DASHBOARD.map((d) => (
              <li key={d.label} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-peach text-coral-dark">
                  <Icon name={d.icon} />
                </span>
                <span className="text-sm font-medium">{d.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Dubai */}
      <section id="dubai" className="scroll-mt-16 relative overflow-hidden bg-ink py-20 text-white">
        <div className="relative mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle dark eyebrow="Built for the UAE" title="Made for how Dubai real estate works" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: "file", title: "RERA broker cards", body: "Store each agent's broker card number on their profile." },
              { icon: "wallet", title: "AED by default", body: "Budgets and pipeline value shown in dirhams." },
              { icon: "phone", title: "UAE phone formats", body: "050, +971 and 00971 numbers matched as one person." },
              { icon: "clock", title: "Dubai time", body: "Days, greetings and reports follow Gulf Standard Time." },
              { icon: "building", title: "Portal-first", body: "Property Finder, Bayut and Dubizzle as first-class sources." },
              { icon: "chat", title: "WhatsApp-ready", body: "WhatsApp conversations on the lead timeline." },
              { icon: "globe", title: "International buyers", body: "Phone numbers from any country, normalised automatically." },
              { icon: "pin", title: "Areas and communities", body: "Track Marina, JVC, Downtown, Palm and more per lead." },
            ].map((x) => (
              <div key={x.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <Icon name={x.icon as IconName} className="h-5 w-5 text-coral" />
                <h3 className="mt-3 font-bold">{x.title}</h3>
                <p className="mt-1 text-sm text-white/60">{x.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <div className="grid gap-8 rounded-3xl border border-line bg-white p-8 md:grid-cols-[auto_1fr] md:p-10">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-coral">
            <Icon name="shield" className="h-7 w-7" />
          </span>
          <div>
            <h2 className="text-2xl font-extrabold">Your data stays yours</h2>
            <ul className="mt-4 grid gap-3 text-sm text-ink/80 sm:grid-cols-2">
              {[
                "Every company's data is kept separate",
                "Row-level security on every database table",
                "Encrypted connections end to end",
                "Passwords hashed, sessions signed and httpOnly",
                "Role-based access for owners, managers and agents",
                "AI runs on your own key; nothing is sent without you",
              ].map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-coral-dark" /> {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Roadmap */}
      <section id="roadmap" className="scroll-mt-16 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <SectionTitle eyebrow="Coming soon" title="What we're building next" body="Orqad AI CRM grows every month. These are on the way." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROADMAP.map((r) => (
              <article key={r.title} className="rounded-3xl border border-dashed border-line p-5">
                <div className="flex items-center justify-between">
                  <Icon name={r.icon} className="h-5 w-5 text-ink" />
                  <span className="rounded-full bg-violet-soft px-2 py-0.5 text-[11px] font-bold text-violet">Soon</span>
                </div>
                <h3 className="mt-3 font-bold">{r.title}</h3>
                <p className="mt-1 text-sm text-slate">{r.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16 mx-auto max-w-3xl px-4 py-20 md:px-6">
        <SectionTitle eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-10 divide-y divide-line rounded-3xl border border-line bg-white">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <Icon name="plus" className="h-4 w-4 shrink-0 text-slate/60 transition group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-sm text-slate">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 md:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-coral px-6 py-14 text-center text-ink md:px-12">
          <div className="relative">
            <LogoMark size={56} face="#ffffff" tail="#1b1a2e" />
            <h2 className="mt-5 text-3xl font-extrabold md:text-5xl">Where Business Meets Intelligence.</h2>
            <p className="mx-auto mt-3 max-w-xl text-ink/80">Set up in under a minute. Your team works every lead from today.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={primaryHref} className="btn h-12 rounded-full bg-ink px-6 text-base text-white hover:bg-ink-soft">
                {primaryLabel} <Icon name="arrowRight" />
              </Link>
              {!session && (
                <Link href="/login" className="btn h-12 rounded-full border border-ink/20 px-6 text-base text-ink hover:bg-white/30">Sign in</Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate md:px-6">
          <Logo />
          <p>Powered by AI</p>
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
      <p className={`eyebrow ${dark ? "text-coral" : ""}`}>{eyebrow}</p>
      <h2 className={`mt-3 text-3xl font-extrabold md:text-4xl ${dark ? "text-white" : ""}`}>{title}</h2>
      {body && <p className={`mt-4 ${dark ? "text-white/60" : "text-slate"}`}>{body}</p>}
    </div>
  );
}

/** Illustrative preview in the brand's "Nova at work" style. Sample data, clearly labelled. */
function HeroMock() {
  const rows = [
    { name: "Ahmed K. · 2-bed, Dubai Marina", note: "New lead from Bayut · call within 15 min", stage: "New lead", style: "bg-stage-new text-[#1d4f91]", face: "#ff7b5c" },
    { name: "Priya S. · Villa, Dubai Hills", note: "Site visit booked for tomorrow 11:00", stage: "Follow-up", style: "bg-stage-follow text-[#7a5600]", face: "#34d399" },
    { name: "Omar H. · Off-plan, JVC", note: "Budget and handover logged", stage: "Qualified", style: "bg-stage-qualified text-[#11693f]", face: "#ff7b5c" },
  ];
  return (
    <div className="relative" aria-label="Product preview with sample data">
      <div className="rounded-[2rem] bg-peach p-5 md:p-7">
        <div className="flex items-center gap-3">
          <LogoMark size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Nova · Sales teammate</p>
            <p className="text-sm text-slate">Working your pipeline today</p>
          </div>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-slate">Sample data</span>
        </div>
        <div className="mt-5 space-y-3">
          {rows.map((r) => (
            <div key={r.name} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm">
              <LogoMark size={26} face={r.face} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{r.name}</p>
                <p className="truncate text-xs text-slate">{r.note}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${r.style}`}>{r.stage}</span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink p-4 text-white">
            <p className="text-sm font-semibold">Next move: send Omar the JVC payment plan</p>
            <span className="shrink-0 rounded-full bg-coral px-4 py-1.5 text-sm font-bold text-ink">Open lead</span>
          </div>
        </div>
      </div>
    </div>
  );
}
