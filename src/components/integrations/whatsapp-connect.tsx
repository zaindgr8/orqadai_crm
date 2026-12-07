"use client";

import { useEffect, useRef, useState } from "react";

type FBLoginResponse = { authResponse?: { code?: string } | null; status?: string };
type FBSDK = {
  init: (opts: { appId: string; version: string; xfbml?: boolean }) => void;
  login: (cb: (res: FBLoginResponse) => void, opts: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    FB?: FBSDK;
    fbAsyncInit?: () => void;
  }
}

/**
 * WhatsApp Embedded Signup: opens Facebook's signup flow, then sends the code
 * to Orqad AI CRM, which exchanges it for a token and stores the number.
 * The App ID and config ID are public identifiers, not secrets.
 */
export function WhatsAppConnect({ appId, configId }: { appId: string; configId: string }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    window.fbAsyncInit = () => {
      window.FB?.init({ appId, version: "v21.0", xfbml: false });
      setReady(true);
    };
    if (window.FB) {
      window.FB.init({ appId, version: "v21.0", xfbml: false });
      setReady(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    document.head.appendChild(script);
  }, [appId]);

  async function connect() {
    if (!window.FB) return;
    setBusy(true);
    setError(null);
    window.FB.login(
      async (res) => {
        const code = res.authResponse?.code;
        if (!code) {
          setBusy(false);
          setError("WhatsApp signup was cancelled or did not return a code. Try again.");
          return;
        }
        try {
          const r = await fetch("/api/meta/whatsapp/exchange", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ code }),
          });
          const data = (await r.json().catch(() => null)) as { ok?: boolean; name?: string; phoneNumber?: string | null; error?: string } | null;
          if (!r.ok || !data?.ok) {
            setError(data?.error ?? "WhatsApp connection failed. Try again.");
            setBusy(false);
            return;
          }
          setDone(`${data.name}${data.phoneNumber ? ` (${data.phoneNumber})` : ""} is connected.`);
          window.location.reload();
        } catch {
          setError("Could not reach Orqad AI CRM. Try again.");
          setBusy(false);
        }
      },
      { config_id: configId, response_type: "code", override_default_response_type: true, extras: { sessionInfoVersion: "2" } },
    );
  }

  return (
    <div>
      <button type="button" onClick={connect} disabled={!ready || busy} className="btn-primary mt-4 h-10 px-4 text-sm disabled:opacity-50">
        {!ready ? "Loading Facebook…" : busy ? "Connecting…" : "Connect WhatsApp"}
      </button>
      {error && <p className="mt-2 text-sm text-coral-dark">{error}</p>}
      {done && <p className="mt-2 text-sm text-brand-dark">{done}</p>}
    </div>
  );
}
