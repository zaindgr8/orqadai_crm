import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Orqad AI CRM collects, uses and protects data — for agencies, their leads and their clients.",
  alternates: { canonical: "/privacy" },
};

type Section = {
  title: string;
  paragraphs: string[];
  bullets?: string[];
};

const SECTIONS: Section[] = [
  {
    title: "1. What Orqad AI CRM is",
    paragraphs: [
      "Orqad AI CRM is a customer relationship management (CRM) platform for real estate brokerages. Agencies use it to manage leads, listings, tasks, team members and client conversations in one place. Orqad AI CRM can connect to an agency's Facebook Page and WhatsApp Business account, so leads and messages from those channels appear inside Orqad AI CRM.",
    ],
  },
  {
    title: "2. Data we collect",
    paragraphs: ["We collect only the data needed to run Orqad AI CRM:"],
    bullets: [
      "Account data. When an agency creates an account: the organisation name, the account owner's name, work email, phone number and password (stored hashed). Team member accounts hold the same basic details.",
      "Lead and client data entered by the agency. Names, phone numbers, email addresses, property requirements (location, budget, bedrooms), notes, call logs, tasks and site-visit bookings. This data belongs to the agency; Orqad AI CRM stores and processes it on the agency's behalf.",
      "Facebook Lead Ads data. When an agency connects its Facebook Page, Orqad AI CRM receives lead details submitted through the agency's Facebook lead forms (name, phone, email and answers to the form's questions), so the agency can follow up with people who asked for more information. Orqad AI CRM only receives leads for Pages the agency has connected and authorised.",
      "WhatsApp data. When an agency connects its WhatsApp Business number, Orqad AI CRM sends and receives WhatsApp messages on the agency's behalf through Meta's WhatsApp Cloud API, and stores the message history so agents can see the conversation. Message templates are managed through Meta's systems.",
      "Usage data. Basic technical logs needed to run the service: pages visited, actions taken, IP address, browser type and error logs. We do not sell usage data.",
    ],
  },
  {
    title: "3. How we use the data",
    paragraphs: [
      "We use the data to:",
      "We do not use agency or lead data for advertising, and we do not sell personal data to anyone.",
    ],
    bullets: [
      "Provide Orqad AI CRM: store and display the agency's leads, listings, tasks and conversations.",
      "Deliver leads from connected Facebook Pages into the agency's pipeline.",
      "Send and receive WhatsApp messages on the agency's behalf.",
      "Keep the service secure, fix problems and improve it.",
      "Contact the agency about its account (billing, service notices).",
    ],
  },
  {
    title: "4. Who we share data with",
    paragraphs: ["We do not share data with any other third party."],
    bullets: [
      "Meta Platforms, Inc. — when an agency connects Facebook or WhatsApp, the relevant data is exchanged with Meta's Graph API and WhatsApp Cloud API to provide those connections. Meta's own privacy policy governs Meta's handling of that data.",
      "Hosting and infrastructure providers — Orqad AI CRM stores data with its hosting and database providers (Supabase and Vercel) solely to operate the service.",
      "Legal requirements — if required by UAE law or a lawful request from a UAE authority.",
    ],
  },
  {
    title: "5. Data retention",
    paragraphs: [
      "Account and lead data is kept while the agency's account is active. When an account is closed, its data is deleted within 30 days, except where the law requires us to keep records for longer.",
      "WhatsApp message history follows the same rule: kept while the account is active, deleted on closure.",
    ],
  },
  {
    title: "6. Deleting your data",
    paragraphs: [],
    bullets: [
      "Agency account owners can delete their account and all associated data from inside Orqad AI CRM (Settings), or by emailing management@devmatesolutions.com with the subject 'Delete my Orqad AI CRM data'. We will confirm deletion within 30 days.",
      "People who submitted a lead form (home buyers and sellers): if you gave your details to an agency through a Facebook lead form or WhatsApp and want them removed, contact the agency directly — they control that data. You can also email us at management@devmatesolutions.com and we will forward the request to the agency and confirm once it is handled.",
      "Facebook data deletion: if you connected your Facebook account to Orqad AI CRM and want Facebook to remove the data Orqad AI CRM holds about you, email management@devmatesolutions.com with the subject 'Facebook data deletion' and include the email address on your Facebook account. We will delete the data we hold about you and confirm by email within 30 days.",
      "Step-by-step instructions for every case are on our Data Deletion page: orqadcrm.devmatesolutions.com/data-deletion.",
    ],
  },
  {
    title: "7. Security",
    paragraphs: [
      "Data is transmitted over encrypted connections (HTTPS) and stored with access controls. Account passwords are stored hashed, never in plain text. Only the agency's own team members can see that agency's data.",
    ],
  },
  {
    title: "8. International transfers",
    paragraphs: [
      "Orqad AI CRM is operated from the UAE. Data may be processed by Meta and our hosting providers in other countries as needed to provide the Facebook and WhatsApp connections. By using Orqad AI CRM, the agency agrees to those transfers.",
    ],
  },
  {
    title: "9. Children's data",
    paragraphs: [
      "Orqad AI CRM is a business tool for real estate agencies. It is not directed at children, and we do not knowingly collect data from anyone under 18.",
    ],
  },
  {
    title: "10. Changes to this policy",
    paragraphs: [
      "If we change this policy, we will update the 'Last updated' date above and notify account owners by email for material changes.",
    ],
  },
  {
    title: "11. Contact",
    paragraphs: [
      "Questions about this policy or about your data: Techmate Solutions FZ LLC (DevMate Solutions) — management@devmatesolutions.com — orqadcrm.devmatesolutions.com.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Link href="/" aria-label="Orqad AI CRM home">
            <Logo light />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden px-3 text-sm text-white/80 hover:text-white sm:block">
              Sign in
            </Link>
            <Link href="/signup" className="btn h-9 bg-mint text-ink hover:bg-white">
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-14 md:px-6">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Orqad AI CRM · Legal</p>
        <h1 className="mt-3 text-4xl font-bold">Privacy Policy</h1>
        <p className="mt-3 text-sm text-slate-500">Last updated: 1 December 2026</p>
        <p className="mt-6 leading-relaxed text-slate-600">
          Orqad AI CRM is a product of Techmate Solutions FZ LLC (DevMate Solutions), Dubai, UAE. Contact:
          management@devmatesolutions.com.
        </p>

        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-xl font-bold">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-3 leading-relaxed text-slate-600">
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-600">
                {section.bullets.map((bullet) => (
                  <li key={bullet.slice(0, 32)}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 md:px-6">
          <Logo />
          <p>Powered by AI</p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-ink">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-ink">
              Terms of Service
            </Link>
            <Link href="/data-deletion" className="hover:text-ink">
              Data Deletion
            </Link>
            <Link href="/login" className="hover:text-ink">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-ink">
              Create workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
