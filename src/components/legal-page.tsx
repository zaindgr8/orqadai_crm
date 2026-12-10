import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export type LegalSection = {
  title: string;
  paragraphs: string[];
  bullets?: string[];
};

/** Shared shell for the public legal pages (/privacy pattern, /terms, /data-deletion). */
export function LegalPage({
  title,
  intro,
  sections,
  children,
}: {
  title: string;
  intro: string;
  sections: LegalSection[];
  children?: ReactNode;
}) {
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
        <h1 className="mt-3 text-4xl font-bold">{title}</h1>
        <p className="mt-3 text-sm text-slate-500">Last updated: 10 December 2026</p>
        <p className="mt-6 leading-relaxed text-slate-600">{intro}</p>

        {sections.map((section) => (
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
        {children}
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 md:px-6">
          <Logo />
          <p>Powered by AI</p>
          <div className="flex flex-wrap gap-4">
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
