/**
 * Bulk lead import: column matching and value clean-up for spreadsheets exported from
 * portals, other CRMs (Leadrat, Salesforce, Zoho…) or kept by hand. Pure functions, used
 * in the browser for the live preview and on the server to validate what is imported.
 */
import type { LeadSource, LeadStatus, Purpose } from "@/server/db/schema";
import { normalizePhone } from "./phone";

export const FIELDS = {
  name: "Full name",
  firstName: "First name",
  lastName: "Last name",
  phone: "Phone",
  email: "Email",
  purpose: "Looking to (buy/rent…)",
  propertyType: "Property type",
  bedrooms: "Bedrooms",
  area: "Area / community",
  budget: "Budget (any format)",
  budgetMin: "Budget from",
  budgetMax: "Budget to",
  source: "Source",
  status: "Status / stage",
  agent: "Agent (assigned to)",
  createdAt: "Date received",
  externalRef: "Reference / ID",
  notes: "Add to notes",
  ignore: "Don't import",
} as const;
export type Field = keyof typeof FIELDS;
export const FIELD_KEYS = Object.keys(FIELDS) as Field[];

/** Fields that only make sense once per sheet; a second column with the same field goes to notes. */
const SINGLE: Field[] = ["name", "firstName", "lastName", "email", "purpose", "propertyType", "bedrooms", "area", "budget", "budgetMin", "budgetMax", "source", "status", "agent", "createdAt", "externalRef"];

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Header words → field, checked in order (more specific first). */
const HEADER_RULES: [RegExp, Field][] = [
  [/^(first|given|fore) ?name$|^fname$/, "firstName"],
  [/^(last|family|sur) ?name$|^surname$|^lname$/, "lastName"],
  [/(min|from|lower|start).*(budget|price)|(budget|price).*(min|from|lower)/, "budgetMin"],
  [/(max|to|upper|upto|up to).*(budget|price)|(budget|price).*(max|to|upper)/, "budgetMax"],
  [/budget|price range|^price$|^amount$|^value$/, "budget"],
  [/e ?mail/, "email"],
  [/whats ?app|phone|mobile|^mob\b|cell|contact (no|number|num)|^tel|telephone|^number$|^contact$|msisdn/, "phone"],
  [/(lead|enquiry|inquiry|created|received|submitted|registration) ?(date|on|at|time)|^date|^created$|^timestamp$|date added/, "createdAt"],
  [/assigned|^agent|agent name|owner|^rm$|relationship manager|sales ?(person|rep|exec|agent)|^broker|^consultant|handled by/, "agent"],
  [/status|stage|disposition|lead state/, "status"],
  [/source|channel|portal|medium|^campaign|platform|^via$/, "source"],
  [/purpose|looking (to|for)|intent|transaction|enquiry type|inquiry type|buy ?\/? ?rent|^category$|^requirement type$/, "purpose"],
  [/property type|unit type|^type$|^property$|prop type|^unit$/, "propertyType"],
  [/bed|^br$|bhk|^rooms$|^unit size$/, "bedrooms"],
  [/area|location|community|locality|neighbou?rhood|^city$|preferred location|^district$/, "area"],
  [/^(lead )?(id|ref|reference|ref no|listing ref|listing id|lead id|external id)$/, "externalRef"],
  [/note|comment|remark|message|requirement|description|enquiry|inquiry|feedback|details|project|developer|nationality|language|^job/, "notes"],
  [/name|client|customer|contact person|lead$|^person$|^buyer$|^tenant$/, "name"],
];

/** Best guess of what each column holds, from its header and a few values. */
export function guessMapping(headers: string[], sample: string[][]): Field[] {
  const used = new Set<Field>();
  return headers.map((h, i) => {
    const k = key(h);
    let field: Field = "notes";
    if (!k) field = looksLike(sample.map((r) => r[i] ?? "")) ?? "ignore";
    else field = HEADER_RULES.find(([re]) => re.test(k))?.[1] ?? looksLike(sample.map((r) => r[i] ?? "")) ?? "notes";
    if (field !== "phone" && SINGLE.includes(field) && used.has(field)) field = "notes";
    used.add(field);
    return field;
  });
}

/** For columns with no useful header: spot emails and phone numbers by their values. */
function looksLike(values: string[]): Field | null {
  const v = values.map((x) => x.trim()).filter(Boolean);
  if (!v.length) return null;
  if (v.filter((x) => /^\S+@\S+\.\S+$/.test(x)).length / v.length > 0.6) return "email";
  if (v.filter((x) => /^[+\d][\d\s()-]{7,}$/.test(x)).length / v.length > 0.6) return "phone";
  return null;
}

/* ---------- values ---------- */

const SOURCE_WORDS: [RegExp, LeadSource][] = [
  [/property ?finder|^pf$|propertyfinder/, "property_finder"],
  [/bayut/, "bayut"],
  [/dubizzle|dubbizle/, "dubizzle"],
  [/google ?form|^form$|typeform|jotform/, "google_form"],
  [/insta|^ig$/, "instagram"],
  [/facebook|^fb$|fb ads|fb lead/, "facebook"],
  [/meta/, "meta"],
  [/google|ppc|adwords|gads|sem/, "google"],
  [/tik ?tok/, "tiktok"],
  [/linked ?in/, "linkedin"],
  [/whats ?app|^wa$/, "whatsapp"],
  [/qr/, "qr_code"],
  [/e ?mail|newsletter|mailchimp/, "email"],
  [/refer|friend|existing client|word of mouth/, "referral"],
  [/walk ?in|office visit|event|exhibition|roadshow|cityscape/, "walk_in"],
  [/web|site|landing|seo|organic|chat/, "website"],
];
export function toSource(raw: string): LeadSource | null {
  const k = key(raw);
  return k ? (SOURCE_WORDS.find(([re]) => re.test(k))?.[1] ?? null) : null;
}

const STATUS_WORDS: [RegExp, LeadStatus][] = [
  [/not interested|lost|dead|junk|spam|invalid|wrong (number|no)|closed lost|cancel|dnd|do not call|unqualified|disqualified|drop/, "lost"],
  [/won|closed won|deal (done|closed)|booked|converted|sold|signed|completed|^closed$/, "won"],
  [/negotiat|offer|mou|reserv|token/, "negotiation"],
  [/view|site visit|visit|meeting|appointment|tour/, "viewing"],
  [/qualif|interested|hot|warm|prospect|follow ?up|callback|call back/, "qualified"],
  [/contact|called|attempt|no answer|not (reachable|answering)|busy|switched off|ringing|messaged|emailed|in progress|working/, "contacted"],
  [/new|fresh|open|pending|not contacted|untouched|unassigned/, "new"],
];
export function toStatus(raw: string): LeadStatus | null {
  const k = key(raw);
  return k ? (STATUS_WORDS.find(([re]) => re.test(k))?.[1] ?? null) : null;
}

export function toPurpose(raw: string): Purpose | null {
  const k = key(raw);
  if (!k) return null;
  if (/landlord|to let|letting|lease out|rent out/.test(k)) return "let";
  if (/sell|seller|vendor|list(ing)? (my|property)|owner/.test(k)) return "sell";
  if (/rent|tenant|lease|rental/.test(k)) return "rent";
  if (/buy|purchase|sale|invest|off ?plan|ready|secondary|mortgage/.test(k)) return "buy";
  return null;
}

const TYPE_WORDS: [RegExp, string][] = [
  [/penthouse|^ph$/, "Penthouse"],
  [/town ?house|^th$/, "Townhouse"],
  [/villa/, "Villa"],
  [/studio/, "Studio"],
  [/apartment|flat|^apt|condo|unit|duplex|loft|hotel apartment/, "Apartment"],
  [/plot|land/, "Plot"],
  [/office/, "Office"],
  [/retail|shop|showroom/, "Retail"],
  [/warehouse/, "Warehouse"],
];
export function toPropertyType(raw: string): string | null {
  const k = key(raw);
  if (!k) return null;
  return TYPE_WORDS.find(([re]) => re.test(k))?.[1] ?? titleCase(raw.trim()).slice(0, 60);
}

export function toBedrooms(raw: string): number | null {
  const k = key(raw);
  if (!k) return null;
  if (/studio/.test(k)) return 0;
  const m = k.match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return n >= 0 && n <= 20 ? n : null;
}

const MAX_INT = 2_000_000_000;
/** "1.5M", "AED 1,200,000", "800k", "1.2 - 1.5 Mn", "upto 2M", "2" (millions) → amounts. */
export function toBudget(raw: string): { min: number | null; max: number | null } {
  const s = raw.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/aed|dhs?|usd|\$|,/g, " ");
  const re = /(\d+(?:\.\d+)?)\s*(m|mn|mil|million|k|thousand|b|bn)?\b/g;
  const found: { n: number; unit: string | undefined }[] = [];
  for (const m of s.matchAll(re)) found.push({ n: Number(m[1]), unit: m[2] });
  if (!found.length) return { min: null, max: null };
  // A trailing unit applies to a bare number before it: "1.2-1.5M".
  const lastUnit = found[found.length - 1].unit;
  const values = found.slice(0, 2).map(({ n, unit }) => {
    const u = unit ?? (found.length > 1 ? lastUnit : undefined);
    let v = n;
    if (u && /^(m|mn|mil|million)$/.test(u)) v = n * 1_000_000;
    else if (u && /^(k|thousand)$/.test(u)) v = n * 1_000;
    else if (u && /^(b|bn)$/.test(u)) v = n * 1_000_000_000;
    else if (n < 100) v = n * 1_000_000; // "1.5" in a budget column means millions
    else if (n < 10_000) v = n * 1_000; // "850" means 850k
    return Math.min(MAX_INT, Math.round(v));
  });
  if (values.length === 2) return { min: Math.min(...values), max: Math.max(...values) };
  if (/(above|over|from|min|minimum|starting|\+)/.test(s)) return { min: values[0], max: null };
  return { min: null, max: values[0] };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Day-first dates (UAE), ISO, "12 Mar 2026" and Excel serial numbers. Never in the future. */
export function toDate(raw: string): Date | null {
  const s = raw.trim();
  if (!s) return null;
  let d: Date | null = null;
  const serial = Number(s);
  if (/^\d+(\.\d+)?$/.test(s) && serial > 20000 && serial < 80000) {
    d = new Date(Math.round((serial - 25569) * 86400 * 1000));
  } else if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) {
    d = new Date(s.replace(" ", "T"));
  } else {
    let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i);
    if (m) {
      let [day, month] = [Number(m[1]), Number(m[2])];
      if (month > 12 && day <= 12) [day, month] = [month, day];
      let year = Number(m[3]);
      if (year < 100) year += 2000;
      let hour = Number(m[4] ?? 0);
      if (m[7]?.toLowerCase() === "pm" && hour < 12) hour += 12;
      if (m[7]?.toLowerCase() === "am" && hour === 12) hour = 0;
      d = new Date(year, month - 1, day, hour, Number(m[5] ?? 0), Number(m[6] ?? 0));
    } else if ((m = s.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{4})/i))) {
      const month = MONTHS.indexOf(m[2].toLowerCase());
      if (month >= 0) d = new Date(Number(m[3]), month, Number(m[1]));
    } else {
      const t = Date.parse(s);
      if (!Number.isNaN(t)) d = new Date(t);
    }
  }
  if (!d || Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return null;
  return d.getTime() > Date.now() ? new Date() : d;
}

export function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

export function cleanName(raw: string) {
  const s = raw.replace(/\s+/g, " ").trim().slice(0, 120);
  // Fix SHOUTING or all-lowercase names; leave mixed case (McDonald, al-Rashid) alone.
  return s === s.toUpperCase() || s === s.toLowerCase() ? titleCase(s) : s;
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i;

/* ---------- rows ---------- */

export type ImportLead = {
  name: string;
  phone: string | null;
  email: string | null;
  purpose: Purpose;
  propertyType: string | null;
  bedrooms: number | null;
  area: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  source: LeadSource;
  status: LeadStatus;
  agent: string | null;
  createdAt: string | null;
  externalRef: string | null;
  notes: string | null;
};

export type ImportRow = {
  /** Row number in the sheet, for messages. */
  line: number;
  lead: ImportLead;
  /** Why the row can't be imported. */
  skip: string | null;
  /** Things that were fixed or guessed, shown in the preview. */
  warnings: string[];
  /** Same phone/email as an earlier row in this file. */
  dupOf: number | null;
  /** Whether the AI clean-up could add something (free text with missing details). */
  needsAi: boolean;
};

export type Defaults = { source: LeadSource; purpose: Purpose };

/** Apply the column mapping and clean every value. */
export function buildRows(headers: string[], rows: string[][], mapping: Field[], defaults: Defaults, firstLine = 2): ImportRow[] {
  const seen = new Map<string, number>();
  return rows.map((cells, r) => {
    const line = firstLine + r;
    const warnings: string[] = [];
    const notes: string[] = [];
    const phones: string[] = [];
    let first = "";
    let last = "";
    const lead: ImportLead = {
      name: "",
      phone: null,
      email: null,
      purpose: defaults.purpose,
      propertyType: null,
      bedrooms: null,
      area: null,
      budgetMin: null,
      budgetMax: null,
      source: defaults.source,
      status: "new",
      agent: null,
      createdAt: null,
      externalRef: null,
      notes: null,
    };
    let freeText = 0;
    const texts: string[] = [];
    let purposeSet = false;

    mapping.forEach((field, i) => {
      const v = (cells[i] ?? "").trim();
      if (!v || field === "ignore") return;
      const h = headers[i]?.trim() || `Column ${i + 1}`;
      const note = () => notes.push(`${h}: ${v}`);
      switch (field) {
        case "name":
          lead.name = lead.name || cleanName(v);
          break;
        case "firstName":
          first = v;
          break;
        case "lastName":
          last = v;
          break;
        case "phone":
          phones.push(...v.split(/\s*(?:[/;|,]|\bor\b|&)\s*/).filter(Boolean));
          break;
        case "email": {
          const all = v.split(/[\s,;/]+/).filter((x) => EMAIL.test(x));
          if (all[0]) lead.email = all[0].toLowerCase();
          else {
            warnings.push(`Email "${v}" isn't valid, kept in notes`);
            note();
          }
          if (all.length > 1) notes.push(`Other email: ${all.slice(1).join(", ")}`);
          break;
        }
        case "purpose": {
          const p = toPurpose(v);
          if (p) {
            lead.purpose = p;
            purposeSet = true;
          }
          else note();
          break;
        }
        case "propertyType":
          lead.propertyType = toPropertyType(v);
          if (lead.propertyType === "Studio" && lead.bedrooms == null) lead.bedrooms = 0;
          break;
        case "bedrooms": {
          const b = toBedrooms(v);
          if (b != null) lead.bedrooms = b;
          else note();
          break;
        }
        case "area":
          lead.area = titleCaseIfFlat(v).slice(0, 120);
          break;
        case "budget": {
          const b = toBudget(v);
          if (b.min == null && b.max == null) note();
          lead.budgetMin = lead.budgetMin ?? b.min;
          lead.budgetMax = lead.budgetMax ?? b.max;
          break;
        }
        case "budgetMin":
        case "budgetMax": {
          const b = toBudget(v);
          const n = b.max ?? b.min;
          if (n == null) note();
          else if (field === "budgetMin") lead.budgetMin = n;
          else lead.budgetMax = n;
          break;
        }
        case "source": {
          const s = toSource(v);
          if (s) lead.source = s;
          if (!s || s === "other") note();
          break;
        }
        case "status": {
          const s = toStatus(v);
          if (s) lead.status = s;
          else {
            warnings.push(`Status "${v}" not recognised, set to New`);
            note();
          }
          break;
        }
        case "agent":
          lead.agent = v.slice(0, 120);
          break;
        case "createdAt": {
          const d = toDate(v);
          if (d) lead.createdAt = d.toISOString();
          else note();
          break;
        }
        case "externalRef":
          lead.externalRef = v.slice(0, 120);
          break;
        case "notes":
          if (v.length >= 12 && /[a-z]{3}/i.test(v)) freeText++;
          texts.push(v);
          note();
          break;
      }
    });

    // Phones: first valid one is the lead's number, the rest go to notes.
    for (const p of phones) {
      if (/e\+?\d+$/i.test(p)) {
        warnings.push(`Phone "${p}" was shortened by Excel (scientific format)`);
        continue;
      }
      const n = normalizePhone(p);
      if (!n) warnings.push(`Phone "${p}" isn't a valid number`);
      else if (!lead.phone) lead.phone = n;
      else if (n !== lead.phone) notes.push(`Other phone: +${n}`);
    }

    if (!lead.name && (first || last)) lead.name = cleanName(`${first} ${last}`);
    if (!lead.name) {
      const fromEmail = lead.email?.split("@")[0].replace(/[._\d-]+/g, " ").trim();
      if (fromEmail && fromEmail.length > 1) {
        lead.name = titleCase(fromEmail);
        warnings.push("No name, used the email");
      } else if (lead.phone) {
        lead.name = `Lead +${lead.phone}`;
        warnings.push("No name");
      }
    }
    // Free text ("2BR in JVC under 1.5M, rent") fills fields the sheet left empty.
    if (texts.length) fillFromText(lead, texts.join(" . "), !purposeSet);
    lead.notes = notes.length ? notes.join("\n").slice(0, 4000) : null;

    let skip: string | null = null;
    if (!lead.phone && !lead.email) skip = cells.every((c) => !c?.trim()) ? "Empty row" : "No phone or email";

    let dupOf: number | null = null;
    if (!skip) {
      for (const k of [lead.phone && `p:${lead.phone}`, lead.email && `e:${lead.email}`]) {
        if (!k) continue;
        const prev = seen.get(k);
        if (prev != null) dupOf = dupOf ?? prev;
        else seen.set(k, line);
      }
      if (dupOf != null) skip = `Same contact as row ${dupOf}`;
    }

    const missing = lead.bedrooms == null || !lead.area || (lead.budgetMin == null && lead.budgetMax == null) || !lead.propertyType;
    const needsAi = !skip && ((freeText > 0 && missing) || warnings.some((w) => w.startsWith("No name")));
    return { line, lead, skip, warnings, dupOf, needsAi };
  });
}

/** Dubai/UAE communities agents write in notes, with common short forms. */
const COMMUNITIES: [RegExp, string][] = [
  [/\bjvc\b|jumeirah village circle/, "Jumeirah Village Circle"],
  [/\bjvt\b|jumeirah village triangle/, "Jumeirah Village Triangle"],
  [/\bjlt\b|jumeirah lake towers?/, "Jumeirah Lake Towers"],
  [/\bjbr\b|jumeirah beach residence/, "Jumeirah Beach Residence"],
  [/palm jumeirah|\bthe palm\b|\bpalm\b/, "Palm Jumeirah"],
  [/dubai marina|\bmarina\b/, "Dubai Marina"],
  [/downtown/, "Downtown Dubai"],
  [/business bay/, "Business Bay"],
  [/dubai hills/, "Dubai Hills Estate"],
  [/arabian ranches/, "Arabian Ranches"],
  [/\bdamac hills\b/, "DAMAC Hills"],
  [/dubai creek harbou?r|creek harbou?r/, "Dubai Creek Harbour"],
  [/\bdifc\b/, "DIFC"],
  [/city walk/, "City Walk"],
  [/\bmbr city\b|mohammed bin rashid city|\bmeydan\b/, "Meydan / MBR City"],
  [/dubai south/, "Dubai South"],
  [/al furjan/, "Al Furjan"],
  [/motor city/, "Motor City"],
  [/sports city/, "Dubai Sports City"],
  [/silicon oasis|\bdso\b/, "Dubai Silicon Oasis"],
  [/international city/, "International City"],
  [/al barsha/, "Al Barsha"],
  [/emaar beachfront/, "Emaar Beachfront"],
  [/bluewaters/, "Bluewaters Island"],
  [/tilal al ghaf/, "Tilal Al Ghaf"],
  [/the springs|\bsprings\b/, "The Springs"],
  [/the meadows|\bmeadows\b/, "The Meadows"],
  [/the greens/, "The Greens"],
  [/mirdif/, "Mirdif"],
  [/al reem|reem island/, "Al Reem Island"],
  [/saadiyat/, "Saadiyat Island"],
  [/yas island|\byas\b/, "Yas Island"],
  [/al marjan|marjan island/, "Al Marjan Island"],
];

function fillFromText(lead: ImportLead, text: string, setPurpose: boolean) {
  const t = text.toLowerCase();
  if (!lead.propertyType) {
    const hit = TYPE_WORDS.find(([re]) => re.source.startsWith("^") ? false : re.test(t));
    if (hit) lead.propertyType = hit[1];
  }
  if (lead.bedrooms == null) {
    if (/\bstudio\b/.test(t)) lead.bedrooms = 0;
    else {
      const m = t.match(/\b(\d{1,2})\s*(?:br|bhk|bed(?:room)?s?|b\/r)\b/);
      if (m && Number(m[1]) <= 20) lead.bedrooms = Number(m[1]);
    }
  }
  if (!lead.area) lead.area = COMMUNITIES.find(([re]) => re.test(t))?.[1] ?? null;
  if (setPurpose) {
    if (/\b(for rent|to rent|rent(al)?|lease|tenant|yearly)\b/.test(t)) lead.purpose = "rent";
    else if (/\b(sell|selling|seller)\b/.test(t)) lead.purpose = "sell";
  }
  if (lead.budgetMin == null && lead.budgetMax == null) {
    // Only amounts with a unit or currency, so "2 bed" or a year never becomes a budget.
    const m = t.match(/((?:aed|dhs?|usd|\$)\s*[\d.,]+\s*(?:m|mn|million|k)?|[\d.,]+\s*(?:m|mn|million|k)\b(?:\s*(?:-|to)\s*[\d.,]+\s*(?:m|mn|million|k)?)?)/);
    if (m) {
      const b = toBudget(m[0]);
      if (/\b(above|over|from|min(imum)?|starting)\s*$/.test(t.slice(0, m.index))) {
        lead.budgetMin = b.min ?? b.max;
      } else {
        lead.budgetMin = b.min;
        lead.budgetMax = b.max;
      }
    }
  }
}

function titleCaseIfFlat(s: string) {
  const t = s.replace(/\s+/g, " ").trim();
  return t === t.toUpperCase() || t === t.toLowerCase() ? titleCase(t) : t;
}

/** The template users can download and fill in. */
export const TEMPLATE_CSV =
  "Name,Phone,Email,Looking to,Property type,Bedrooms,Area,Budget,Source,Status,Agent,Notes\n" +
  "Khalid Al Rashid,050 123 4567,khalid@example.com,Buy,Apartment,2,Dubai Marina,1.5M - 2M,Property Finder,New,,Wants sea view\n" +
  "Sarah Thompson,+44 7700 900123,sarah@example.com,Rent,Villa,4,Arabian Ranches,250k,Referral,Contacted,,Moving in March\n";
