import { after } from "next/server";
import { requireUser } from "@/server/auth";
import { orgHasProduct } from "@/server/products";
import { appUrl } from "@/server/email/send";
import { emailBaseUrl, runEmail } from "@/server/email/outreach/engine";

/** Orqad AI Email: for companies the admin has given Email. */
export default async function EmailLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();
  if (!orgHasProduct(org, "email") && !user.isPlatformAdmin) {
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <p className="eyebrow">Orqad AI Email</p>
        <h1 className="mt-2 font-display text-2xl font-bold">Email campaigns from your own mailbox</h1>
        <p className="mt-3 text-slate">Email isn&apos;t switched on for your company yet. Ask the Orqad AI team.</p>
      </div>
    );
  }
  // Keep the queue moving while people use Email (at most once a minute, after the page is sent).
  const base = emailBaseUrl(await appUrl());
  after(() => runEmail(org.id, base).catch((e) => console.error("email queue", e)));
  return children;
}
