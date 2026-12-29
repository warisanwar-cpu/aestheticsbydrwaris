// Fixed lists keep Gemini's answers countable in the reports.
export const TREATMENTS = [
  "Hair Transplant", "Hair Exosomes", "Scalp Micropigmentation", "Hair PRP", "Alopecia Treatment", "Hair Diseases Treatment",
  "Hydra Facial", "Face PRP with Microneedling", "Face Exosomes", "Morpheus8", "Acne Scars & Pigmentation", "Melasma & Freckles",
  "Open Pores", "Full Body Whitening", "Vitiligo Treatment", "Electro Cautery", "Skin & Nail Diseases", "PDRN Treatment",
  "Botox", "Fillers", "HIFU", "Tripolar", "Fat Dissolving Injections", "Weight Loss", "Laser Hair Removal",
  "Eyebrows Microblading", "Combo Eyebrows", "Lip Tint", "Cheeks Tint", "BB Glow", "Brow Lamination", "Lash Lift",
] as const;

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
