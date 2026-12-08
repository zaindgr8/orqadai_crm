"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createWebsiteFormAction } from "./actions";

/** The HTML a company pastes into its website. Plain HTML: works in WordPress, Wix, Webflow or any page. */
export function formSnippet(action: string, thanksUrl: string) {
  return `<form method="POST" action="${action}" style="display:grid;gap:10px;max-width:420px;font-family:inherit">
  <input name="name" placeholder="Your name" required style="padding:10px;border:1px solid #ccc;border-radius:8px">
  <input name="phone" type="tel" placeholder="Phone / WhatsApp" required style="padding:10px;border:1px solid #ccc;border-radius:8px">
  <input name="email" type="email" placeholder="Email" style="padding:10px;border:1px solid #ccc;border-radius:8px">
  <textarea name="message" rows="3" placeholder="What are you looking for?" style="padding:10px;border:1px solid #ccc;border-radius:8px"></textarea>
  <!-- Spam trap: leave hidden and empty -->
  <input name="_gotcha" tabindex="-1" autocomplete="off" style="display:none">
  <!-- Where visitors go after sending (change to your own thank-you page if you like) -->
  <input type="hidden" name="_redirect" value="${thanksUrl}">
  <button type="submit" style="padding:12px;border:0;border-radius:8px;background:#111;color:#fff;font-weight:600;cursor:pointer">Send enquiry</button>
</form>`;
}

export function WebsiteForm({ action, thanksUrl, received, canManage }: { action: string | null; thanksUrl: string; received: number; canManage: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);

  if (!action) {
    return canManage ? (
      <div>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await createWebsiteFormAction();
              if (r.error) setError(r.error);
              else router.refresh();
            })
          }
          className="btn-primary"
        >
          {busy ? "Making your form…" : "Make my website form"}
        </button>
        {error && <p className="mt-2 text-sm text-coral-dark">{error}</p>}
      </div>
    ) : (
      <p className="text-sm text-slate-500">Ask an owner or manager to make the form.</p>
    );
  }

  const html = formSnippet(action, thanksUrl);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="min-w-0">
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm">
          <li>Copy the code below.</li>
          <li>Paste it where you want the form (in WordPress: an &quot;HTML&quot; or &quot;Custom HTML&quot; block).</li>
          <li>Send yourself a test enquiry. It shows up in Leads straight away.</li>
        </ol>
        <textarea readOnly value={html} rows={12} className="input font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(html);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {
                /* clipboard blocked: the code can still be selected */
              }
            }}
          >
            {copied ? "Copied ✓" : "Copy code"}
          </button>
          <span className={`text-sm ${received ? "text-brand-dark" : "text-slate-500"}`}>
            {received ? `Working ✓ ${received} enquir${received === 1 ? "y" : "ies"} received` : "Waiting for the first enquiry…"}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Have a developer or a form builder already? Send the fields <code>name</code>, <code>phone</code>, <code>email</code> and <code>message</code> to{" "}
          <code className="break-all">{action}</code> as a form post or JSON.
        </p>
      </div>
      <div className="min-w-0">
        <p className="label">Preview</p>
        {/* The real form, sandboxed so trying it here sends nothing. */}
        <iframe title="Form preview" sandbox="" srcDoc={`<body style="margin:16px;font-family:system-ui">${html}</body>`} className="h-80 w-full rounded-xl border border-line bg-white" />
      </div>
    </div>
  );
}
