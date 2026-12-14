/** Only these six hex digits ever reach a CSS property. Null uses Tohyee blue. */
export function brandHex(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

const channels = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function blend(hex: string, target: number, amount: number) {
  return "#" + channels(hex).map((value) =>
    Math.round(value + (target - value) * amount).toString(16).padStart(2, "0"),
  ).join("");
}

// Reserve extra contrast for selected rows with a light wash of the accent.
function readable(hex: string, dark: boolean) {
  const surface = dark ? "#1d2635" : "#eef1f5";
  const target = dark ? 255 : 0;
  for (let step = 0; step <= 100; step++) {
    const candidate = blend(hex, target, step / 100);
    if (contrast(candidate, surface) >= 5.5) return candidate;
  }
  return dark ? "#ffffff" : "#000000";
}

export function brandPalette(value: unknown) {
  const colour = brandHex(value) ?? "#2455ce";
  const light = readable(colour, false);
  const dark = readable(colour, true);
  return { light, dark, lightHover: blend(light, 0, 0.15), darkHover: blend(dark, 255, 0.18) };
}

/** CSS hue-rotate rotates red and blue around luminance. Measure the angle
 * in that same plane to keep the artwork's neutral paper and shadows. */
export function iconPalette(colour: string | null) {
  const hex = brandHex(colour);
  if (!hex || hex === "#2455ce") return { rotation: "0deg", saturation: 1 };
  const angle = ([r, g, b]: number[]) => {
    const y = 0.213 * r + 0.715 * g + 0.072 * b;
    return Math.atan2(r - y, b - y);
  };
  const rgb = channels(hex);
  const chroma = Math.max(...rgb) - Math.min(...rgb);
  const degrees = (angle(rgb) - angle([66, 161, 218])) * 180 / Math.PI;
  return { rotation: `${Math.round(degrees)}deg`, saturation: Math.min(1, chroma / 145) };
}

const NAV_INK = "#1a1a2e";

function hsl(hex: string) {
  const [r, g, b] = channels(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const spread = max - min;
  if (spread === 0) return { hue: 0, saturation: 0, lightness };
  const saturation = spread / (1 - Math.abs(2 * lightness - 1));
  const hue = max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { hue: (hue * 60 + 360) % 360, saturation, lightness };
}

function fromHsl(hue: number, saturation: number, lightness: number) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const base = lightness - chroma / 2;
  const [r, g, b] = hue < 60 ? [chroma, x, 0] : hue < 120 ? [x, chroma, 0] : hue < 180 ? [0, chroma, x]
    : hue < 240 ? [0, x, chroma] : hue < 300 ? [x, 0, chroma] : [chroma, 0, x];
  return "#" + [r, g, b].map((value) =>
    Math.min(255, Math.max(0, Math.round((value + base) * 255))).toString(16).padStart(2, "0"),
  ).join("");
}

/** The light top bar: the organisation's hue, lightened until the dark nav
 * labels are legible. Lightness goes up and saturation stays, so a deep
 * brand gives a clear tint (mixing with white gave a greyed, washed one). */
export function navigationColour(value: unknown) {
  const colour = brandHex(value);
  if (!colour || colour === "#2455ce") return "#4ea8de";
  const { hue, saturation, lightness } = hsl(colour);
  for (let step = 0; step <= 50; step++) {
    const candidate = fromHsl(hue, saturation, lightness + (1 - lightness) * (step / 50));
    if (contrast(candidate, NAV_INK) >= 6) return candidate;
  }
  return "#ffffff";
}

/** The dark-mode top bar: the organisation's colour, darkened until white
 * nav labels are legible, so the bar doesn't glare against a dark page. */
export function navigationDarkColour(value: unknown) {
  const colour = brandHex(value) ?? "#2455ce";
  for (let step = 0; step <= 50; step++) {
    const candidate = blend(colour, 0, step / 50);
    if (contrast(candidate, "#ffffff") >= 7 && contrast(candidate, "#0b1018") >= 1.25) return candidate;
  }
  for (let step = 0; step <= 50; step++) {
    const candidate = blend(colour, 0, step / 50);
    if (contrast(candidate, "#ffffff") >= 7) return candidate;
  }
  return "#1d2635";
}
