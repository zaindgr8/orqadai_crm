import Link from "next/link";
import { requirePlatformAdmin } from "@/server/auth";
import { Logo } from "@/components/logo";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requirePlatformAdmin();
  return (
    <div className="min-h-screen bg-canvas">
      <header className="checker bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <Link href="/admin" aria-label="Admin home">
              <Logo light />
            </Link>
            <span className="rounded-full bg-coral px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink">Admin</span>
          </div>
          <nav className="flex items-center gap-4 text-sm text-white/70">
            <Link href="/admin" className="hover:text-white">Companies</Link>
            <Link href="/admin/new" className="hover:text-white">New company</Link>
            <Link href="/dashboard" className="hover:text-white">My workspace →</Link>
            <span className="hidden text-white/40 sm:inline">{session.user.email}</span>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-6">{children}</main>
    </div>
  );
}
