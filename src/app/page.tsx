import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { Logo, LogoMark } from "@/components/logo";
import { Icon, type IconName } from "@/components/icons";
import { DemoVideo } from "@/components/demo-video";
import { DashboardMock, HeroMock, InboxMock, PasteMock, TeamMock } from "@/components/landing-mocks";
import { SITE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  alternates: { canonical: "/" },
  openGraph: { url: "/" },
  description: SITE.description,
};

const SOURCES = ["Property Finder", "Bayut", "Dubizzle", "Meta Ads", "Google Ads", "WhatsApp", "Instagram", "Your website", "Spreadsheets"];

type Feature = { icon: IconName; title: string; body: string };

const CRM: Feature[] = [
  { icon: "inbox", title: "Every lead in one place", body: "Portals, ads, your website and walk-ins. The same buyer asking twice becomes one lead with the full history." },
  { icon: "zap", title: "Shared out instantly", body: "Each new lead goes to the next agent with a call task. If nobody calls in time, it can pass to the next person." },
  { icon: "flame", title: "Scored and prioritised", body: "Budget, source and detail give every lead a score, so agents call the best one first." },
  { icon: "globe", title: "Off-plan and listings", body: "UAE off-plan projects with prices, payment plans and a map, next to your own listings." },
  { icon: "file", title: "Brochures clients open", body: "AI writes a branded brochure with your logo and photo. You see when the client opens it." },
  { icon: "wallet", title: "Deals and commission", body: "Record a booking once. Agent shares, co-broker splits and unpaid invoices are worked out for you." },
];

const ENGAGE: Feature[] = [
  { icon: "sparkles", title: "An AI agent that replies", body: "Trained on your projects, prices and FAQs. It answers, qualifies the lead and passes it to a person when needed." },
  { icon: "chat", title: "One shared inbox", body: "WhatsApp, Instagram messages, story replies and comments, worked by the whole team together." },
  { icon: "phone", title: "AI voice calls", body: "Call one lead or a whole list. Recordings, transcripts and outcomes are saved for you." },
  { icon: "target", title: "Chats scored and assigned", body: "AI scores each WhatsApp chat and shares it out to whoever is free." },
];

const AI: Feature[] = [
  { icon: "calendar", title: "Morning brief", body: "Who to call first, what is overdue and who on the team needs help." },
  { icon: "file", title: "Lead brief", body: "Where a lead stands, which homes fit and what to do next." },
  { icon: "chart", title: "Reports explained", body: "Which sources and agents win, and what to change." },
  { icon: "chat", title: "Nova, your assistant", body: "Ask about your pipeline or tell it to do the work, in plain words." },
];

const DUBAI: [string, string][] = [
  ["Portal leads", "Property Finder, Bayut and Dubizzle enquiries arrive through your own lead address."],
  ["UAE phone numbers", "050, +971 and 00971 are matched as one person."],
  ["Dirhams and Dubai time", "Budgets, commission, reports and reminders all follow the UAE."],
  ["RERA broker cards", "Each agent's number is on their profile and their brochures."],
];

const STEPS: [string, string][] = [
  ["Create your workspace", "It takes under a minute. We call you to confirm your plan, usually within one working day."],
  ["Bring your leads and team", "Import a spreadsheet, connect your portals and ads, and add your agents."],
  ["Switch on Engage", "Connect WhatsApp and Instagram, tell us about your business, and your AI agent goes live."],
];

const SOON: [string, string][] = [
  ["Mobile app", "iOS and Android, with alerts for new leads."],
  ["Portal publishing", "Send your listings to Property Finder, Bayut and Dubizzle."],
  ["KYC and AML", "A checklist and documents for every deal."],
];

const SAFE = [
  "Every company's data is kept separate",
  "Agents see their own leads; managers see their own team",
  "Passwords are hashed and connections encrypted",
  "Use your own Claude, ChatGPT or Gemini key for the CRM's AI",
];

const FAQ = [
  { q: "What is the difference between the CRM and Engage?", a: "The CRM is where your team works leads, follow-ups, listings, deals and commission. Engage talks to customers: it answers WhatsApp and Instagram with an AI agent and makes AI voice calls. New people who contact you through Engage become leads in the CRM." },
  { q: "Do I need both?", a: "No. Most teams start with the CRM and switch on Engage when they want AI to answer customers. Both use the same sign-in." },
  { q: "Who is Orqad AI CRM for?", a: "Real estate brokerages, developers' sales teams and independent agents in Dubai and the wider UAE." },
  { q: "Can I bring in leads from Property Finder, Bayut and Dubizzle?", a: "Yes. Forward portal enquiries to your company's lead address and each one becomes a lead. Meta and Google lead forms connect directly, and your website or any other tool can send leads too." },
  { q: "Will the AI message customers without asking me?", a: "In the CRM, AI drafts and you send. In Engage, the AI agent replies to customers for you once you switch it on, and you can take over any chat." },
  { q: "Can my agents see each other's leads?", a: "No. Agents see only their own. Heads and managers see the people who report to them, and owners see the whole company." },
  { q: "Where is my data stored?", a: "In a managed PostgreSQL database that only the Orqad server can read or write. Every company's data is kept separate." },
];

export default async function LandingPage() {
  const session = await getCurrentUser();
  const start = session ? { href: "/dashboard", label: "Go to your dashboard" } : { href: "/signup", label: "Create your workspace" };

  const url = siteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${url}/#organization`, name: "Orqad AI", url, logo: `${url}/icon.svg`, slogan: SITE.tagline, areaServed: ["AE", "Dubai"] },
      { "@type": "WebSite", "@id": `${url}/#website`, name: SITE.name, url, inLanguage: "en-AE", publisher: { "@id": `${url}/#organization` } },
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        url,
        description: SITE.description,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Real estate CRM",
        operatingSystem: "Web",
        areaServed: "AE",
        featureList: [...CRM, ...ENGAGE].map((f) => f.title),
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "VideoObject",
        name: "Orqad AI product demo",
        description: "A walk through the Orqad AI real estate CRM: leads from every portal, the dashboard, lead timelines, WhatsApp brochures and closed deals.",
        thumbnailUrl: `${url}/video/orqad-demo-poster.jpg`,
        contentUrl: `${url}/video/orqad-demo.mp4`,
        uploadDate: "2026-12-12",
        duration: "PT1M44S",
        publisher: { "@id": `${url}/#organization` },
      },
      { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  const wrap = "mx-auto max-w-6xl px-4 md:px-6";
  const cta = "btn h-12 rounded-full bg-ink px-6 text-base text-white hover:bg-ink-soft";
  const h2 = "text-3xl font-extrabold leading-[1.08] text-balance md:text-5xl";

  return (
    <div className="bg-cream text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur">
        <div className={`${wrap} flex items-center justify-between gap-4 py-3`}>
          <Link href="/" aria-label="Orqad AI CRM home"><Logo /></Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate md:flex" aria-label="Sections">
            <a href="#demo" className="hover:text-ink">Demo</a>
            <a href="#crm" className="hover:text-ink">CRM</a>
            <a href="#engage" className="hover:text-ink">Engage</a>
            <a href="#ai" className="hover:text-ink">AI</a>
            <a href="#team" className="hover:text-ink">Teams</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Link href="/dashboard" className="btn h-10 rounded-full bg-ink px-5 text-white hover:bg-ink-soft">Dashboard <Icon name="arrowRight" /></Link>
            ) : (
              <>
                <Link href="/login" className="px-2 text-sm font-medium text-slate hover:text-ink sm:px-3">Sign in</Link>
                <Link href="/signup" className="btn h-10 rounded-full bg-ink px-5 text-white hover:bg-ink-soft">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero: a conversation in Engage becomes a lead in the CRM */}
        <section className={`${wrap} grid grid-cols-1 items-center gap-10 pb-16 pt-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pb-20 lg:pt-14`}>
          <div>
            <h1 className="text-5xl font-extrabold leading-[1.02] tracking-[-0.04em] lg:text-7xl">
              Where Business Meets Intelligence<span className="text-coral">.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-slate">
              The AI real estate CRM for Dubai and the UAE. <strong className="text-violet">Engage</strong> answers your customers on
              WhatsApp, Instagram and the phone. The <strong className="text-coral-dark">CRM</strong> turns them into deals.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={start.href} className={cta}>{start.label} <Icon name="arrowRight" /></Link>
              <a href="#demo" className="btn h-12 rounded-full border border-ink/20 px-6 text-base hover:bg-white">Watch the demo</a>
            </div>
          </div>
          <HeroMock />
        </section>

        <section className="border-y border-line bg-white" aria-label="Where leads come from">
          <div className={`${wrap} flex flex-wrap items-center justify-center gap-2 py-6`}>
            <p className="mr-2 text-sm font-bold">Bring in leads from</p>
            {SOURCES.map((s) => <span key={s} className="rounded-full border border-line bg-cream px-3.5 py-1 text-sm font-medium text-ink/80">{s}</span>)}
          </div>
        </section>

        {/* Product demo video */}
        <section id="demo" className="scroll-mt-16 py-16 lg:py-24" aria-labelledby="demo-title">
          <div className={wrap}>
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-coral-dark">See it in action</p>
              <h2 id="demo-title" className={`mt-3 ${h2}`}>Orqad AI in under two minutes</h2>
              <p className="mt-4 text-lg text-slate">
                A walk through the real app: leads arriving from every portal, the dashboard, a lead&apos;s timeline, brochures sent on WhatsApp and deals closed.
              </p>
            </div>
            <div className="mx-auto mt-10 max-w-5xl">
              <DemoVideo src="/video/orqad-demo.mp4" poster="/video/orqad-demo-poster.jpg" label="Orqad AI product demo" />
            </div>
            <div className="mt-8 flex justify-center">
              <Link href={start.href} className={cta}>{start.label} <Icon name="arrowRight" /></Link>
            </div>
          </div>
        </section>

        {/* CRM */}
        <section id="crm" className="scroll-mt-16 py-16 lg:py-24">
          <div className={wrap}>
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
              <div>
                <ProductPill name="CRM" className="bg-coral text-ink" />
                <h2 className={`mt-4 ${h2}`}>Work every lead through to commission</h2>
                <p className="mt-4 max-w-lg text-lg text-slate">
                  The dashboard opens on the one call that matters most. Owners see what brings in revenue, and agents see what to do today.
                </p>
              </div>
              <DashboardMock />
            </div>
            <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {CRM.map((f) => <Item key={f.title} f={f} icon="bg-peach text-coral-dark" text="text-slate" />)}
            </ul>
          </div>
        </section>

        {/* Engage */}
        <section id="engage" className="checker scroll-mt-16 bg-ink py-16 text-white lg:py-24">
          <div className={wrap}>
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
              <div className="lg:order-2">
                <ProductPill name="Engage" className="bg-violet text-white" />
                <h2 className={`mt-4 ${h2}`}>Answer customers in seconds, day or night</h2>
                <p className="mt-4 max-w-lg text-lg text-white/70">
                  Your AI agent replies on WhatsApp and Instagram, and calls leads by phone. New enquiries go straight into the CRM with an agent assigned.
                </p>
              </div>
              <InboxMock />
            </div>
            <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {ENGAGE.map((f) => <Item key={f.title} f={f} icon="bg-violet text-white" text="text-white/70" />)}
            </ul>
          </div>
        </section>

        {/* AI */}
        <section id="ai" className="scroll-mt-16 bg-white py-16 lg:py-24">
          <div className={wrap}>
            <div className="max-w-2xl">
              <h2 className={h2}>Let AI do the typing</h2>
              <p className="mt-4 text-lg text-slate">Paste a chat, an email or a booking form, or say what happened after a call. AI fills in the form and you check it.</p>
            </div>
            <div className="mt-8"><PasteMock /></div>
            <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {AI.map((f) => <Item key={f.title} f={f} icon="bg-violet-soft text-violet" text="text-slate" />)}
            </ul>
          </div>
        </section>

        {/* Team */}
        <section id="team" className="scroll-mt-16 py-16 lg:py-24">
          <div className={`${wrap} grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-14`}>
            <div>
              <h2 className={h2}>See how every team is doing</h2>
              <p className="mt-4 max-w-lg text-lg text-slate">
                Set who reports to whom. Each head and manager sees their own team&apos;s calls, site visits, deals, targets and daily activity, with an AI review before the next one-to-one.
              </p>
            </div>
            <TeamMock />
          </div>
        </section>

        {/* Dubai */}
        <section id="dubai" className="scroll-mt-16 bg-coral py-16">
          <div className={wrap}>
            <h2 className={`${h2} max-w-3xl`}>Built for how Dubai sells property</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
              {DUBAI.map(([t, d]) => (
                <div key={t} className="border-t-2 border-ink pt-4">
                  <dt className="text-lg font-bold">{t}</dt>
                  <dd className="mt-1 text-ink/85">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Start, safety and what's next */}
        <section className="bg-white py-16 lg:py-24">
          <div className={wrap}>
            <h2 className={h2}>Getting started</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="rounded-3xl bg-cream p-6">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-bold text-white">{i + 1}</span>
                  <h3 className="mt-4 text-lg font-bold">{t}</h3>
                  <p className="mt-1 text-slate">{d}</p>
                </li>
              ))}
            </ol>
            <div className="mt-14 grid gap-10 lg:grid-cols-2 lg:gap-14">
              <div>
                <h3 className="text-2xl font-extrabold">Your data stays yours</h3>
                <ul className="mt-4 space-y-3">
                  {SAFE.map((p) => (
                    <li key={p} className="flex items-start gap-3"><Icon name="check" className="mt-1 h-4 w-4 shrink-0 text-coral-dark" /> {p}</li>
                  ))}
                </ul>
              </div>
              <div id="roadmap" className="scroll-mt-20">
                <h3 className="text-2xl font-extrabold">Coming next</h3>
                <dl className="mt-4 space-y-3">
                  {SOON.map(([t, d]) => (
                    <div key={t}><dt className="inline font-bold">{t}.</dt> <dd className="inline text-slate">{d}</dd></div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-16 py-16 lg:py-24">
          <div className={`${wrap} grid grid-cols-1 gap-8 lg:grid-cols-[1fr_2fr] lg:gap-14`}>
            <h2 className={h2}>Questions, answered</h2>
            <div className="divide-y divide-line rounded-3xl border border-line bg-white">
              {FAQ.map((f) => (
                <details key={f.q} className="group px-5 py-4 sm:px-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <Icon name="plus" className="h-4 w-4 shrink-0 text-slate transition group-open:rotate-45" />
                  </summary>
                  <p className="mt-3 text-slate">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${wrap} pb-16`}>
          <div className="rounded-[2rem] bg-ink px-6 py-14 text-center text-white md:px-12">
            <span className="inline-block"><LogoMark size={56} /></span>
            <h2 className={`mx-auto mt-5 max-w-3xl ${h2}`}>Answer faster. Close more.</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={start.href} className="btn h-12 rounded-full bg-coral px-6 text-base text-ink hover:bg-white">{start.label} <Icon name="arrowRight" /></Link>
              {!session && <Link href="/login" className="btn h-12 rounded-full border border-white/30 px-6 text-base hover:bg-white/10">Sign in</Link>}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-8 text-sm text-slate`}>
          <Logo />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="#crm" className="hover:text-ink">CRM</a>
            <a href="#engage" className="hover:text-ink">Engage</a>
            <Link href="/privacy" className="hover:text-ink">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-ink">Terms of Service</Link>
            <Link href="/data-deletion" className="hover:text-ink">Data Deletion</Link>
            <Link href="/login" className="hover:text-ink">Sign in</Link>
            <Link href="/signup" className="hover:text-ink">Create workspace</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ProductPill({ name, className }: { name: string; className: string }) {
  return <p className={`w-fit rounded-full px-4 py-1.5 text-sm font-extrabold ${className}`}>Orqad AI {name}</p>;
}

function Item({ f, icon, text }: { f: Feature; icon: string; text: string }) {
  return (
    <li className="flex gap-4">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${icon}`}><Icon name={f.icon} className="h-5 w-5" /></span>
      <div>
        <h3 className="font-bold">{f.title}</h3>
        <p className={`mt-1 ${text}`}>{f.body}</p>
      </div>
    </li>
  );
}
