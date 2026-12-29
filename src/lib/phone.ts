/**
 * Canonical form is digits with country code (923001234567), matching wa_id.
 * `international` accepts any country's number, for ids that WhatsApp verified.
 */
export function normalizePhone(raw: string, international = false): string | null {
  const text = raw.trim();
  let digits = text.replace(/\D/g, "").replace(/^00/, "");
  if (/^03\d{9}$/.test(digits)) digits = `92${digits.slice(1)}`;
  else if (/^3\d{9}$/.test(digits)) digits = `92${digits}`;
  else if (/^9203\d{9}$/.test(digits)) digits = `92${digits.slice(3)}`;

  if (/^923\d{9}$/.test(digits)) return digits;
  const hasCountryCode = international || /^(\+|00)/.test(text);
  return hasCountryCode && /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function formatPhone(phone: string | null): string {
  if (!phone) return "No phone";
  return /^923\d{9}$/.test(phone)
    ? `0${phone.slice(2, 5)}-${phone.slice(5)}`
    : `+${phone}`;
}
