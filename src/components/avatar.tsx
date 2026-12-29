import { User } from "lucide-react";

const colors = [
  "from-orange-600 to-orange-800",
  "from-sky-600 to-sky-800",
  "from-emerald-600 to-emerald-800",
  "from-violet-600 to-violet-800",
  "from-amber-600 to-amber-800",
  "from-rose-600 to-rose-800",
  "from-teal-600 to-teal-800",
];

/** `seed` picks the colour when there is no name, e.g. the phone number. */
export function Avatar({ name, seed, size = "size-10" }: { name: string | null; seed?: string | null; size?: string }) {
  const initials = (name ?? "")
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .map((part) => [...part][0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const hash = [...(seed || name || "")].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br text-sm font-semibold text-white ${colors[hash % colors.length]} ${size}`}>
      {initials || <User size={18} />}
    </span>
  );
}
