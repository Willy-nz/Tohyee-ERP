import { contrast } from "@/lib/organisations/brand-colour";

/** Marketing's own colours (MKT35): three are chosen, and everything else is worked out so words can be read. Browser-safe. */

export type Look = { main: string | null; accent: string | null; paper: string | null };
export const LOOK_PARTS = ["main", "accent", "paper"] as const;
export type LookPart = (typeof LOOK_PARTS)[number];
export const LOOK_WORDS: Record<LookPart, string> = { main: "Main", accent: "Accent", paper: "Paper" };
/** What the boxes start from when nothing's chosen. */
export const LOOK_START: Record<LookPart, string> = { main: "#35506b", accent: "#e8c98f", paper: "#faf6ef" };

/** The least contrast words need against what's behind them. */
export const READABLE = 4.5;
/** Tohyee's card, quiet text and page in each theme, from globals.css. */
const LIGHT = { card: "#ffffff", quiet: "#546072" };
const DARK = { card: "#121925", sunken: "#1d2635", quiet: "#9ba6b6", page: "#0b1018" };

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (from: string, to: string, amount: number) => `#${channels(from).map((value, at) => Math.round(value + (channels(to)[at] - value) * amount).toString(16).padStart(2, "0")).join("")}`;
/** Moves a colour towards another only as far as it has to go. */
function until(colour: string, towards: string, fits: (candidate: string) => boolean): string {
  for (let step = 0; step < 50; step += 1) {
    const candidate = mix(colour, towards, step / 50);
    if (fits(candidate)) return candidate;
  }
  return towards;
}

/** Words on a colour: soft black or white when either reads, or else whichever of pure black and white reads better. */
export function wordsOn(colour: string): string {
  const soft = contrast(colour, "#ffffff") >= READABLE ? "#ffffff" : "#1b2533";
  if (contrast(colour, soft) >= READABLE) return soft;
  return contrast(colour, "#000000") > contrast(colour, "#ffffff") ? "#000000" : "#ffffff";
}

export type LookColours = { main?: string; mainText?: string; link?: string; linkText?: string; accent?: string; accentText?: string; paper?: string };

/** The colours for one theme; what isn't chosen is left out, so Tohyee's own shows. */
export function lookColours(look: Look, dark: boolean): LookColours {
  const colours: LookColours = {};
  // Light enough in the light theme (deep enough in the dark one) for Tohyee's quiet text to be read straight on it.
  const paper = look.paper && (dark ? mix(DARK.page, look.paper, 0.04) : until(look.paper, "#ffffff", (candidate) => contrast(candidate, LIGHT.quiet) >= READABLE));
  if (paper) colours.paper = paper;
  if (look.main) {
    colours.main = dark ? until(look.main, "#000000", (candidate) => contrast(candidate, "#ffffff") >= 7) : look.main;
    colours.mainText = wordsOn(colours.main);
    // Links and buttons sit on cards and on the paper.
    const behind = dark ? [DARK.card, DARK.sunken, paper ?? DARK.page] : [LIGHT.card, "#eef2f7", paper ?? "#f3f5f9"];
    colours.link = until(look.main, dark ? "#ffffff" : "#000000", (candidate) => behind.every((surface) => contrast(candidate, surface) >= READABLE));
    colours.linkText = wordsOn(colours.link);
  }
  if (look.accent) {
    colours.accent = dark ? mix(DARK.card, look.accent, 0.22) : look.accent;
    colours.accentText = wordsOn(colours.accent);
  }
  return colours;
}

const NAMES: Record<keyof LookColours, string> = { main: "main", mainText: "main-text", link: "link", linkText: "link-text", accent: "accent", accentText: "accent-text", paper: "paper" };

/** Both themes' colours as CSS variables; hub.module.css picks the theme's. */
export function lookVariables(look: Look): Record<string, string> {
  return Object.fromEntries([false, true].flatMap((dark) => Object.entries(lookColours(look, dark)).map(([name, colour]) => [`--look-${NAMES[name as keyof LookColours]}-${dark ? "dark" : "light"}`, colour])));
}
