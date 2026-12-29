/** Same address and map as the WhatsApp assistant gives. Every visit takes place here. */
export const CLINIC = {
  name: "Dr. Waris Anwar Aesthetics",
  address: "24-P Gulberg 2, Lahore",
  map: "https://maps.app.goo.gl/jVXVPbnEwf6x9ojk9",
};

/** Lives outside Lahore, so has to travel for a visit. False when the city is not known. */
export const fromAway = (city: string | null | undefined) => Boolean(city?.trim()) && !/lahore|\blhr\b|لاہور/i.test(city!);
