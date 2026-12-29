// Fixed lists keep Gemini's answers countable in the reports.
export const TREATMENTS = [
  "Hair Transplant", "Hair Exosomes", "Scalp Micropigmentation", "Hair PRP", "Alopecia Treatment", "Hair Diseases Treatment",
  "Hydra Facial", "Face PRP with Microneedling", "Face Exosomes", "Morpheus8", "Acne Scars & Pigmentation", "Melasma & Freckles",
  "Open Pores", "Full Body Whitening", "Vitiligo Treatment", "Electro Cautery", "Skin & Nail Diseases", "PDRN Treatment",
  "Botox", "Fillers", "HIFU", "Tripolar", "Fat Dissolving Injections", "Weight Loss", "Laser Hair Removal",
  "Eyebrows Microblading", "Combo Eyebrows", "Lip Tint", "Cheeks Tint", "BB Glow", "Brow Lamination", "Lash Lift",
] as const;

type Treatment = (typeof TREATMENTS)[number];

/** Groups that give each inquiry its colour. A patient belongs to the group of the treatment they want most. */
export const INQUIRIES = {
  hair: { label: "Hair", color: "bg-amber-800 text-white", treatments: ["Hair Transplant", "Hair Exosomes", "Scalp Micropigmentation", "Hair PRP", "Alopecia Treatment", "Hair Diseases Treatment"] },
  skin: { label: "Skin", color: "bg-pink-600 text-white", treatments: ["Hydra Facial", "Face PRP with Microneedling", "Face Exosomes", "Morpheus8", "Acne Scars & Pigmentation", "Melasma & Freckles", "Open Pores", "Full Body Whitening", "Vitiligo Treatment", "Electro Cautery", "Skin & Nail Diseases", "PDRN Treatment"] },
  lifting: { label: "Botox, fillers & lifting", color: "bg-violet-700 text-white", treatments: ["Botox", "Fillers", "HIFU"] },
  body: { label: "Body & laser", color: "bg-teal-700 text-white", treatments: ["Tripolar", "Fat Dissolving Injections", "Weight Loss", "Laser Hair Removal"] },
  brows: { label: "Brows, lips & lashes", color: "bg-fuchsia-800 text-white", treatments: ["Eyebrows Microblading", "Combo Eyebrows", "Lip Tint", "Cheeks Tint", "BB Glow", "Brow Lamination", "Lash Lift"] },
} satisfies Record<string, { label: string; color: string; treatments: Treatment[] }>;
export type Inquiry = keyof typeof INQUIRIES;

export function inquiryOf(treatments: string[] | null): Inquiry | null {
  const keys = Object.keys(INQUIRIES) as Inquiry[];
  return keys.find((key) => (INQUIRIES[key].treatments as string[]).includes(treatments?.[0] ?? "")) ?? null;
}

export const TOPICS = {
  price: "Price",
  booking: "Booking a visit",
  treatment_info: "Treatment details",
  results: "Results and safety",
  location: "Location",
  timings: "Clinic timings",
  doctor: "Seeing Dr. Waris",
  reschedule: "Cancel or reschedule",
  complaint: "Complaint",
  other: "Something else",
} as const;

export const INTERESTS = { hot: "Hot", warm: "Warm", cold: "Cold" } as const;

export type Topic = keyof typeof TOPICS;
export type Interest = keyof typeof INTERESTS;
