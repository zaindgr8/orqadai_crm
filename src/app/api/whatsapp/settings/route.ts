import { NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/engage/lib/whatsapp/store";
import { aiConfigured } from "@/engage/lib/whatsapp/agent";
import { publicBaseUrl, twilioFor } from "@/engage/lib/whatsapp/twilio";
import { cloudFor } from "@/engage/lib/whatsapp-cloud/connect";
import type { Settings } from "@/engage/lib/whatsapp/types";
import { currentUser } from "@/engage/lib/auth/current";
import { geminiConfigured, GEMINI_MODEL } from "@/engage/lib/ai/gemini";

export const dynamic = "force-dynamic";

async function env() {
  const [t, cloud] = await Promise.all([twilioFor(), cloudFor()]);
  return {
    twilioConfigured: Boolean(t || cloud), aiConfigured, geminiConfigured, geminiModel: geminiConfigured ? GEMINI_MODEL : null,
    whatsappFrom: cloud ? `${cloud.account.displayPhone} (Meta)` : t?.creds.from ?? "", publicBaseUrl: publicBaseUrl(), demo: !t && !cloud,
  };
}

export async function GET() {
  return NextResponse.json({ settings: await getSettings(), env: await env() });
}

export async function PUT(req: Request) {
  const me = await currentUser();
  if (!me || (me.role !== "owner" && me.role !== "admin")) return NextResponse.json({ error: "Only owners and admins can change settings." }, { status: 403 });
  const patch = (await req.json()) as Partial<Settings>;
  return NextResponse.json({ settings: await updateSettings(patch), env: await env() });
}
