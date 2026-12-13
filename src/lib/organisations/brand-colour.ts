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

/** Preserve the organisation hue while keeping black nav labels legible. */
export function navigationColour(value: unknown) {
  const colour = brandHex(value);
  if (!colour || colour === "#2455ce") return "#4ea8de";
  for (let step = 0; step < 10; step++) {
    const candidate = blend(colour, 255, step / 10);
    if (contrast(candidate, "#1a1a2e") >= 6) return candidate;
  }
  return "#ffffff";
}
