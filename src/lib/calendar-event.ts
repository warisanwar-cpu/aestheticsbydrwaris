import { normalizePhone } from "./phone";

/**
 * The WhatsApp assistant titles events "Name | Phone | Treatment" and may add
 * "Notes: ..." to the description. Staff may type events differently, so
 * anything unreadable falls back to the raw title instead of being dropped.
 */
export function parseEvent(summary: string, description: string) {
  const parts = summary.split("|").map((part) => part.trim()).filter(Boolean);
  const phoneIndex = parts.findIndex((part) => normalizePhone(part));
  const notes = description.match(/Notes:\s*([\s\S]+)/i)?.[1].trim() || description.trim() || null;

  if (phoneIndex >= 0) {
    const rest = parts.filter((_, i) => i !== phoneIndex);
    return {
      name: rest[0] ?? "Unknown",
      phone: normalizePhone(parts[phoneIndex]),
      treatment: rest.slice(1).join(", ") || null,
      notes,
    };
  }
  const found = `${summary} ${description}`.match(/(?:\+|00)?\d[\d\s-]{8,15}\d/);
  return {
    name: summary.trim() || "Untitled booking",
    phone: found ? normalizePhone(found[0]) : null,
    treatment: null,
    notes,
  };
}
