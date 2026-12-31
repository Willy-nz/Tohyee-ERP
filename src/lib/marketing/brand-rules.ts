/** Your brand's sections (MKT22), for the server and the screens (browser-safe). */

export type BrandSection = "story" | "sound" | "use" | "never" | "facts" | "now" | "examples" | "notes";

/** In the order they're shown. `max` is what the database holds. */
export const BRAND_SECTIONS: ReadonlyArray<{ key: BrandSection; title: string; max: number; example: string }> = [
  { key: "story", title: "My story", max: 4000, example: "Who you are, and how it started." },
  { key: "sound", title: "How I sound", max: 4000, example: "Warm and plain. Short sentences. Never pushy." },
  { key: "use", title: "Words I use", max: 2000, example: "keepsake\nmade by hand" },
  { key: "never", title: "Never say", max: 2000, example: "One to a line:\nmerch\nact now" },
  { key: "facts", title: "Facts and prices", max: 4000, example: "Pendants from $120.\nReady in about 4 weeks." },
  { key: "now", title: "On now", max: 2000, example: "Free chain with a pendant until 31 January." },
  { key: "examples", title: "Captions I like", max: 10_000, example: "Paste a few that sound like you." },
  { key: "notes", title: "Anything else", max: 4000, example: "" },
];

export const brandLines = (text: string | null | undefined): string[] => (text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
