"use server";

import { requireUser } from "@/server/auth";
import { loadAiConfig } from "@/server/ai/agent";
import { readDocument } from "@/server/ai/document";
import { ProviderError } from "@/server/ai/providers";

export type FormAFields = {
  title?: string; purpose?: "sale" | "rent"; propertyType?: string; area?: string; building?: string;
  bedrooms?: number; bathrooms?: number; sizeSqft?: number; price?: number; permitNumber?: string; description?: string;
};
export type FormAResult = { fields: FormAFields; kind: string; note?: string } | { error: string };

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

// Adapted from Orqad AI Engage's Form A reader. Owner identity is deliberately not asked for:
// listings don't store it, so it never leaves the document.
const PROMPT = `You read UAE real-estate documents for a Dubai agency: RERA Form A (the seller/landlord and agent listing agreement), agency listing forms, title deeds, Oqood certificates and Trakheesi / DLD advertising permits.
Pull out the listing facts. Accuracy matters more than coverage: only report what is written, leave anything else out, never guess.
- size_sqft in square feet (square metres x 10.7639).
- price in AED, digits only: the asking price for a sale, the yearly rent for a rental.
- bedrooms: 0 for a studio.
- permit_number only from a Trakheesi / DLD permit, exactly as printed.
- form_a_number and form_a_expiry (YYYY-MM-DD; UAE dates are day first) when it is a Form A.
- Do not include owner names, ID numbers, phone numbers or emails anywhere.
Reply with JSON only:
{"document_kind": "form_a" | "title_deed" | "oqood" | "permit" | "other" | "unreadable", "purpose": "sale" | "rent", "property_type": "Apartment|Villa|Townhouse|Penthouse|Studio|Duplex|Plot|Office|Retail|Warehouse", "community": string, "building": string, "unit_number": string, "bedrooms": number, "bathrooms": number, "size_sqft": number, "price": number, "permit_number": string, "form_a_number": string, "form_a_expiry": string}`;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 160) : undefined);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};

export async function readFormAAction(formData: FormData): Promise<FormAResult> {
  const { org, user } = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Pick a Form A, title deed or permit (PDF or photo)." };
  if (!TYPES.includes(file.type)) return { error: "Use a PDF, JPG, PNG or WebP file." };
  if (file.size > 4 * 1024 * 1024) return { error: "That file is over 4 MB. Scan at a lower resolution or upload a photo." };
  const ai = await loadAiConfig(org.id, user.id);
  if (!ai?.key) return { error: "Add your AI key in Settings → AI assistant first. Form A reading uses it." };

  let raw: Record<string, unknown>;
  try {
    raw = await readDocument(ai, ai.key, ai.model, PROMPT, {
      mime: file.type, name: file.name, base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
    });
  } catch (e) {
    return { error: e instanceof ProviderError ? e.message : "Couldn't read that document. Try a clearer scan." };
  }
  const kind = str(raw.document_kind) ?? "other";
  if (kind === "unreadable") return { error: "The AI couldn't read that document. Try a clearer scan or photo." };

  const type = str(raw.property_type);
  const bedrooms = num(raw.bedrooms);
  const community = str(raw.community);
  const building = str(raw.building);
  const purpose = raw.purpose === "rent" ? "rent" : raw.purpose === "sale" ? "sale" : undefined;
  const bedLabel = bedrooms === 0 ? "Studio" : bedrooms ? `${bedrooms}-bed` : null;
  const title = [bedLabel, bedrooms === 0 ? null : type, (building ?? community) && `in ${building ?? community}`].filter(Boolean).join(" ");
  const formA = str(raw.form_a_number);
  const expiry = str(raw.form_a_expiry);
  const unit = str(raw.unit_number);
  const facts = [unit && `Unit ${unit}`, formA && `Form A ${formA}${expiry ? `, valid until ${expiry}` : ""}`].filter(Boolean).join(" · ");

  const fields: FormAFields = {
    title: title.length >= 3 ? title : undefined,
    purpose,
    propertyType: type,
    area: community,
    building,
    bedrooms,
    bathrooms: num(raw.bathrooms),
    sizeSqft: num(raw.size_sqft),
    price: num(raw.price),
    permitNumber: str(raw.permit_number),
    description: facts || undefined,
  };
  const filled = Object.values(fields).filter((v) => v !== undefined).length;
  if (!filled) return { error: "No listing details found in that document." };
  return { fields, kind, note: expiry ? `Form A valid until ${expiry}.` : undefined };
}
