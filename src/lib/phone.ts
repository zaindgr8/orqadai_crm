/**
 * Normalise a phone number to digits including country code.
 * Defaults to UAE (971) for local formats such as 050 123 4567.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountry = "971"): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = defaultCountry + digits.slice(1);
  else if (digits.length === 9 && digits.startsWith("5")) digits = defaultCountry + digits;
  digits = digits.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}
