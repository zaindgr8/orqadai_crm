import Link from "next/link";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { NotificationBell } from "@/components/notification-bell";
import { CheckIn } from "@/components/check-in";
import { nowMs } from "@/lib/labels";
import { requireUser } from "@/server/auth";
import { Logo } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { Initials } from "@/components/ui";
import { Icon } from "@/components/icons";
import { logoutAction } from "./actions";
import { AssistantLauncher } from "@/components/assistant/launcher";
import { runRotation } from "@/server/leads/rotation";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/leads", label: "Leads", icon: "leads" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/deals", label: "Deals", icon: "wallet" },
  { href: "/listings", label: "Listings", icon: "building" },
  { href: "/offplan", label: "Off-plan", icon: "globe" },
  { href: "/projects", label: "Projects", icon: "layers" },
  { href: "/reports", label: "Reports", icon: "chart" },
  { href: "/team", label: "Team", icon: "target" },
  { href: "/assistant", label: "AI assistant", icon: "sparkles" },
  { href: "/integrations", label: "Integrations", icon: "zap" },
  { href: "/settings", label: "Settings", icon: "settings" },
] as const;

const DUBAI = 4 * 3_600_000;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();
  // Lead rotation runs while anyone in the company is using the app (at most once a
  // minute, after the page is sent). /api/cron/rotation covers quiet hours.
  after(() => runRotation(db, org.id).catch((e) => console.error("rotation", e)));
  const today = new Date(nowMs() + DUBAI).toISOString().slice(0, 10);
  const [attendance] = await db
    .select({ checkInAt: schema.attendance.checkInAt, checkOutAt: schema.attendance.checkOutAt })
    .from(schema.attendance)
    .where(and(eq(schema.attendance.userId, user.id), eq(schema.attendance.workDate, today)))
    .limit(1);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="relative z-30 flex shrink-0 flex-col bg-ink md:sticky md:top-0 md:h-screen md:w-60">
        <div className="flex items-center justify-between gap-3 px-4 py-4 md:block">
          <div className="flex items-center justify-between gap-2">
            <Link href="/dashboard" aria-label="Orqad AI CRM dashboard">
              <Logo light size={30} />
            </Link>
            <NotificationBell />
          </div>
          <p className="mt-1 hidden truncate text-xs text-white/50 md:block">{org.name}</p>
          {/* The one action agents need most, always one tap away */}
          <Link href="/leads/new" className="btn h-9 rounded-full bg-coral px-3 text-ink hover:bg-[#ff6a47] md:mt-5 md:w-full">
            <Icon name="plus" /> <span>Add lead</span>
          </Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-y-auto md:pb-0">
          {NAV.map((n) => (
            <NavLink key={n.href} href={n.href}>
              <Icon name={n.icon} className="h-4 w-4 shrink-0" />
              {n.label}
            </NavLink>
          ))}
          {user.isPlatformAdmin && (
            <NavLink href="/admin">
              <Icon name="shield" className="h-4 w-4 shrink-0" />
              Admin
            </NavLink>
          )}
        </nav>
        <div className="hidden border-t border-white/10 p-4 md:block">
          <div className="mb-3">
            <CheckIn checkInAt={attendance?.checkInAt.toISOString() ?? null} checkOutAt={attendance?.checkOutAt?.toISOString() ?? null} />
          </div>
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
        <div className="mx-auto mt-10 max-w-xs md:hidden">
          <div className="rounded-lg bg-ink p-2">
            <CheckIn checkInAt={attendance?.checkInAt.toISOString() ?? null} checkOutAt={attendance?.checkOutAt?.toISOString() ?? null} />
          </div>
        </div>
        <form action={logoutAction} className="mt-4 text-center md:hidden">
          <button className="text-xs text-slate-500 underline">Sign out</button>
        </form>
        <div className="h-16" aria-hidden />
      </main>
      <AssistantLauncher />
    </div>
  );
}
