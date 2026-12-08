"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["", "Overview"],
  ["/rankings", "Rankings"],
  ["/keywords", "Keyword research"],
  ["/competitors", "Competitors"],
  ["/backlinks", "Backlinks"],
  ["/audit", "Site audit"],
  ["/ai", "AI visibility"],
  ["/settings", "Settings"],
] as const;

export function ProjectTabs({ id }: { id: string }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Project">
      {TABS.map(([suffix, label]) => {
        const href = suffix === "/keywords" ? `/seo/keywords?p=${id}` : `/seo/${id}${suffix}`;
        const active = suffix === "/keywords" ? false : suffix ? path.startsWith(`/seo/${id}${suffix}`) : path === `/seo/${id}`;
        return (
          <Link
            key={label}
            href={href}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm transition ${active ? "border-coral font-semibold text-ink" : "border-transparent text-slate-500 hover:text-ink"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
