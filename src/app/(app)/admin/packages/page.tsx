import type { Metadata } from "next";
import { isNotNull, count } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requirePlatformAdmin } from "@/server/auth";
import { listPackages } from "@/server/packages";
import { NewPackage, PackageForm } from "../access-form";
import { packageOption } from "../package-option";

export const metadata: Metadata = { title: "Admin · Packages" };

export default async function PackagesPage() {
  await requirePlatformAdmin();
  const packages = await listPackages();
  if (!packages) {
    return (
      <div className="card p-10 text-center">
        <p className="font-display text-lg font-bold">Packages aren&apos;t switched on yet</p>
        <p className="mt-1 text-sm text-slate-500">They need a database update first. You can still set each company&apos;s access by hand.</p>
      </div>
    );
  }
  const P = schema.orgPlans;
  const used = new Map((await db.select({ id: P.packageId, n: count() }).from(P).where(isNotNull(P.packageId)).groupBy(P.packageId)).map((r) => [r.id, r.n]));
  return (
    <>
      <h1 className="text-3xl font-bold">Packages</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">What you sell. Pick one when you approve a company and it fills in their access. Changing a package doesn&apos;t change companies already on it.</p>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {packages.map((p) => <PackageForm key={p.id} start={packageOption(p)} used={used.get(p.id) ?? 0} />)}
        <div>
          <h2 className="mb-3 text-lg font-bold">Add a package</h2>
          <NewPackage />
        </div>
      </div>
    </>
  );
}
