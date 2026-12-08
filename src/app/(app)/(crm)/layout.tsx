import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { orgHasProduct, orgProducts, PRODUCTS } from "@/server/products";

/** CRM pages: only for companies the admin has given CRM. */
export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();
  if (!orgHasProduct(org, "crm") && !user.isPlatformAdmin) redirect(orgProducts(org).map((p) => PRODUCTS[p].home)[0] ?? "/settings");
  return children;
}
