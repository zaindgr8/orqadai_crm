import { requirePlatformAdmin } from "@/server/auth";

/** Devmate admin pages (companies, products, seats): platform admins only, inside the normal app sidebar. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return <div className="mx-auto max-w-6xl">{children}</div>;
}
