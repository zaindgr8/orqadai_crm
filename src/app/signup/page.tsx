import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { Logo } from "@/components/logo";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create your workspace",
  description: "Start your Orqad AI CRM workspace in under a minute: bring in Bayut, Property Finder, Dubizzle and WhatsApp leads and let Nova, your AI sales teammate, keep every follow-up on time.",
  alternates: { canonical: "/signup" },
};

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Link href="/" aria-label="Orqad AI CRM home"><Logo /></Link>
        <h1 className="mt-8 text-2xl font-bold">Create your workspace</h1>
        <p className="mt-1 text-sm text-slate-500">It takes under a minute. You can add your agents next.</p>
        <SignupForm />
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account? <Link href="/login" className="font-medium text-ink hover:text-brand">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
