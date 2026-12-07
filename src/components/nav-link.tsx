"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
        active ? "bg-white/10 font-semibold text-white shadow-[inset_3px_0_0_#ff7b5c]" : "text-white/65 hover:bg-white/5 hover:text-white"
      }`}
    >
      {children}
    </Link>
  );
}
