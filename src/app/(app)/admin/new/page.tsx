import type { Metadata } from "next";
import Link from "next/link";
import { nowMs } from "@/lib/labels";
import { NewCompanyForm } from "../forms";

export const metadata: Metadata = { title: "Admin · New company" };

export default function NewCompanyPage() {
  const until = new Date(nowMs() + 365 * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin" className="text-sm text-slate-500 hover:text-ink">← Companies</Link>
      <h1 className="mt-3 text-3xl font-bold">New company</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">
        For a client who has already paid. The company is switched on straight away and the owner can sign in with the email and password below.
      </p>
      <NewCompanyForm defaultUntil={until} />
    </div>
  );
}
