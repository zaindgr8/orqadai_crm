import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { orgHasProduct } from "@/server/products";

/** CRM pages: only for companies the admin has given CRM. */
export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();
  if (!orgHasProduct(org, "crm") && !user.isPlatformAdmin) redirect(orgHasProduct(org, "engage") ? "/engage" : "/settings");
  return children;
}
