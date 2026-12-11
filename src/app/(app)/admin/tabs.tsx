"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin", label: "Companies" },
  { href: "/admin/packages", label: "Packages" },
  { href: "/admin/wallets", label: "Engage wallets" },
];

export function AdminTabs() {
  const path = usePathname();
  const current = TABS.slice(1).find((t) => path.startsWith(t.href))?.href ?? "/admin";
  return (
    <nav aria-label="Admin" className="mb-6 flex gap-1 overflow-x-auto border-b border-line text-sm">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={current === t.href ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 font-medium ${current === t.href ? "border-coral text-ink" : "border-transparent text-slate-500 hover:text-ink"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
