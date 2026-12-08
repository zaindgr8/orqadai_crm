/**
 * Merge tags: {{firstName}}, {{name}}, {{area}}, {{propertyType}}, {{senderName}}, {{companyName}}.
 * A tag with no value is left in place, and the pre-send check then stops the email,
 * so nobody ever gets "Hi {{firstName}}".
 */
export const MERGE_TAGS = ["firstName", "name", "area", "propertyType", "senderName", "companyName"] as const;

export function firstName(name: string) {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first ? first[0].toUpperCase() + first.slice(1) : "";
}

export function renderTemplate(text: string, vars: Record<string, string | undefined>) {
  return text.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (all, key: string) => {
    const v = vars[key]?.trim();
    return v ? v : all;
  });
}

export const unfilledTags = (text: string) => [...text.matchAll(/\{\{\s*([a-zA-Z]+)\s*\}\}/g)].map((m) => m[1]);
