import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

/** Where website form visitors land after sending an enquiry (unless the company set its own page). */
export default function ThanksPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4">
      <div className="card max-w-md p-8 text-center">
        <p className="text-4xl" aria-hidden>✓</p>
        <h1 className="mt-3 text-2xl font-bold">Thank you</h1>
        <p className="mt-2 text-slate-600">We&apos;ve got your enquiry and someone will be in touch shortly, usually by phone or WhatsApp.</p>
        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          Powered by <Logo size={18} descriptor={false} />
        </div>
      </div>
    </main>
  );
}
