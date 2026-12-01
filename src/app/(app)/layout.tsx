import Link from "next/link";
import { requireUser } from "@/server/auth";
import { Logo } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { Initials } from "@/components/ui";
import { Icon } from "@/components/icons";
import { logoutAction } from "./actions";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/leads", label: "Leads", icon: "leads" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  { href: "/settings", label: "Settings", icon: "settings" },
] as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col bg-ink md:sticky md:top-0 md:h-screen md:w-60">
        <div className="flex items-center justify-between gap-3 px-4 py-4 md:block">
          <Link href="/dashboard" aria-label="PropMate dashboard">
            <Logo light />
          </Link>
          <p className="mt-1 hidden truncate text-xs text-white/50 md:block">{org.name}</p>
          {/* The one action agents need most, always one tap away */}
          <Link href="/leads/new" className="btn h-9 bg-brand px-3 text-white hover:bg-brand-dark md:mt-5 md:w-full">
            <Icon name="plus" /> <span>Add lead</span>
          </Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:pb-0">
          {NAV.map((n) => (
            <NavLink key={n.href} href={n.href}>
              <Icon name={n.icon} className="h-4 w-4 shrink-0" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden border-t border-white/10 p-4 md:block">
          <div className="flex items-center gap-3">
            <Initials name={user.name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="text-xs capitalize text-white/50">{user.role}</p>
            </div>
          </div>
          <form action={logoutAction} className="mt-3">
            <button className="text-xs text-white/50 hover:text-white">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        {children}
        <form action={logoutAction} className="mt-10 text-center md:hidden">
          <button className="text-xs text-slate-500 underline">Sign out</button>
        </form>
      </main>
    </div>
  );
}
