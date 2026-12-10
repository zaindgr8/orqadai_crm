import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { canSee } from "@/server/team";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { getBrand } from "@/server/brand";
import { formatPhone } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { ImageUpload } from "../../settings/brand-form";
import { ProfileForm } from "../profile-form";

export const metadata: Metadata = { title: "Agent profile" };
/** Writing with AI can take a while on thinking models. */
export const maxDuration = 120;

/** Your agent profile (or, for managers, a teammate's): what clients see about you on brochures. */
export default async function ProfilePage({ params }: PageProps<"/profile/[[...id]]">) {
  const s = await requireUser();
  const [id = s.user.id, extra] = (await params).id ?? [];
  if (extra || !z.uuid().safeParse(id).success || (id !== s.user.id && (!canManage(s.user.role) || !canSee(s, id)))) notFound();
  const [user] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.orgId, s.org.id))).limit(1);
  if (!user) notFound();
  const brand = await getBrand(s.org.id, user.id);
  const mine = user.id === s.user.id;

  return (
    <>
      <PageHeader title={mine ? "Your agent profile" : `${user.name}'s profile`} subtitle="Clients see this on every brochure. Fill it in once." />
      {brand.ready ? (
        <section className="card max-w-3xl space-y-6 p-5">
          <ImageUpload kind="photo" userId={user.id} src={brand.photo} label="Profile photo" hint="A clear head-and-shoulders photo works best." />
          <div className="rounded-lg bg-canvas px-4 py-3 text-sm">
            <p className="font-medium">{user.name}</p>
            <p className="text-slate-500">{[user.phone ? formatPhone(user.phone) : "No phone number yet", user.email].join(" · ")}</p>
            {mine && <Link href="/settings#account" className="text-xs text-brand hover:underline">Change name, phone or email</Link>}
          </div>
          <ProfileForm userId={user.id} name={user.name} profile={brand.profile} brokerCardNo={user.brokerCardNo} />
        </section>
      ) : (
        <p className="card max-w-3xl p-5 text-sm text-slate-600">Agent profiles are being switched on. Check back soon.</p>
      )}
    </>
  );
}
