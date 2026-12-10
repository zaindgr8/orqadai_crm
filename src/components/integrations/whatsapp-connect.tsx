"use client";

import { useEffect, useRef, useState } from "react";

type FBLoginResponse = { authResponse?: { code?: string } | null; status?: string };
type FBSDK = {
  init: (opts: { appId: string; autoLogAppEvents?: boolean; version: string; xfbml?: boolean }) => void;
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
  // The account the person picked in the pop-up, posted back by Facebook.
  // Without it the server has to guess, and can connect the wrong number
  // when a login manages several businesses or WhatsApp accounts.
  const sessionRef = useRef<{ wabaId?: string; phoneNumberId?: string }>({});

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      let host = "";
      try {
        host = new URL(e.origin).hostname;
      } catch {
        return;
      }
      if (!/(^|\.)facebook\.com$/.test(host)) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (d?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (d.data?.waba_id) {
          sessionRef.current = {
            wabaId: String(d.data.waba_id),
            phoneNumberId: d.data.phone_number_id ? String(d.data.phone_number_id) : undefined,
          };
        }
      } catch {
        /* other Facebook messages */
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    window.fbAsyncInit = () => {
      window.FB?.init({ appId, autoLogAppEvents: true, version: "v21.0", xfbml: false });
      setReady(true);
    };
    if (window.FB) {
      window.FB.init({ appId, autoLogAppEvents: true, version: "v21.0", xfbml: false });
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
    sessionRef.current = {};
    // FB.login wants a plain (non-async) callback, or the pop-up may never open.
    window.FB.login(
      (res) => {
        const code = res.authResponse?.code;
        if (!code) {
          setBusy(false);
          setError("WhatsApp signup was cancelled or did not return a code. Try again.");
          return;
        }
        void (async () => {
        try {
          const r = await fetch("/api/meta/whatsapp/exchange", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ code, ...sessionRef.current }),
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
        })();
      },
      { config_id: configId, response_type: "code", override_default_response_type: true, extras: { setup: {}, featureType: "", sessionInfoVersion: "3" } },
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
