import { normalizePhone } from "./phone";

/**
 * The WhatsApp assistant titles events "Name | Phone | Treatment", sometimes
 * with "Notes: ..." in the title or the description. Staff may type events differently, so
 * anything unreadable falls back to the raw title instead of being dropped.
 */
export function parseEvent(summary: string, description: string) {
  // Notes may also follow in the title: "Name | Phone | Treatment | Notes: ...".
  const [title, titleNotes] = summary.split(/\|\s*Notes?:\s*/i);
  const parts = title.split("|").map((part) => part.trim()).filter(Boolean);
  const phoneIndex = parts.findIndex((part) => normalizePhone(part));
  const notes =
    description.match(/Notes?:\s*([\s\S]+)/i)?.[1].trim() || titleNotes?.trim() || description.trim() || null;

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
