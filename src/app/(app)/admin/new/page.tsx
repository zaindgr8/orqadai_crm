import type { Metadata } from "next";
import Link from "next/link";
import { nowMs } from "@/lib/labels";
import { dubaiDay } from "@/lib/plan-dates";
import { listPackages } from "@/server/packages";
import { NewCompanyForm } from "../access-form";
import { packageOption } from "../package-option";

export const metadata: Metadata = { title: "Admin · New company" };

export default async function NewCompanyPage() {
  const packages = ((await listPackages()) ?? []).map(packageOption);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin" className="text-sm text-slate-500 hover:text-ink">← Companies</Link>
      <h1 className="mt-3 text-3xl font-bold">New company</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">
        For a client who has already paid. The company is switched on straight away and the owner can sign in with the email and password below.
      </p>
      <NewCompanyForm packages={packages} today={dubaiDay(nowMs())} />
    </div>
  );
}
