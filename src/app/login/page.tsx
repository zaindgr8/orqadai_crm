import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="checker hidden flex-col justify-between bg-ink p-12 text-white lg:flex">
        <Link href="/" aria-label="Orqad AI CRM home"><Logo light /></Link>
        <div className="max-w-md">
          <h1 className="text-5xl font-bold leading-tight">
            Every lead. Every listing. <span className="text-mint">Checkmate.</span>
          </h1>
          <p className="mt-4 text-white/70">
            Every lead in one place, every follow-up on time. Bayut, Property Finder, Dubizzle, Meta and WhatsApp, in one CRM.
          </p>
        </div>
        <p className="text-xs text-white/40">Orqad AI CRM · part of the Orqad AI family</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Link href="/" aria-label="Orqad AI CRM home"><Logo /></Link>
          </div>
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Welcome back to your workspace.</p>
          <LoginForm />
          <p className="mt-6 text-center text-sm text-slate-500">
            New to Orqad AI CRM? <Link href="/signup" className="font-medium text-ink hover:text-brand">Create a workspace</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
