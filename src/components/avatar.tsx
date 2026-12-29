export function Avatar({ name, size = "size-10" }: { name: string | null; size?: string }) {
  const initials = (name ?? "")
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .map((part) => [...part][0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-50 to-brand-100 text-sm font-semibold text-brand-700 ${size}`}>
      {initials || "?"}
    </span>
  );
}
