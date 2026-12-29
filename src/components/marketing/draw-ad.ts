import { AD_SIZES, type AdFormat, type AdLayout } from "@/lib/marketing/rules";

export type DrawnAd = { format: AdFormat; layout: AdLayout; colour: string; headline: string; button: string };

/** Black or white, whichever reads better on a colour. */
export function inkOn(colour: string): string {
  const channel = (at: number) => {
    const value = parseInt(colour.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return light > 0.179 ? "#000000" : "#FFFFFF";
}

/** Breaks words into lines no wider than `width`; a word too long for a line is split. */
export function wrapWords(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.trim().split("\n")) {
    let line = "";
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      if (measure(line ? `${line} ${word}` : word) <= width) {
        line = line ? `${line} ${word}` : word;
        continue;
      }
      if (line) lines.push(line);
      while (measure(word) > width && word.length > 1) {
        let fits = word.length - 1;
        while (fits > 1 && measure(word.slice(0, fits)) > width) fits -= 1;
        lines.push(word.slice(0, fits));
        word = word.slice(fits);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

/** Fills a box with a picture, keeping its shape and its middle. */
function cover(ctx: CanvasRenderingContext2D, picture: HTMLImageElement, width: number, height: number): void {
  const scale = Math.max(width / picture.naturalWidth, height / picture.naturalHeight);
  const w = width / scale;
  const h = height / scale;
  ctx.drawImage(picture, (picture.naturalWidth - w) / 2, (picture.naturalHeight - h) / 2, w, h, 0, 0, width, height);
}

/** Draws an ad's picture at its full size (MKT6): what's on the screen is what's downloaded. */
export function drawAd(canvas: HTMLCanvasElement, ad: DrawnAd, picture: HTMLImageElement | null, font: string): void {
  if (ad.format === "words") return;
  const { width, height } = AD_SIZES[ad.format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const edge = Math.round(Math.min(width, height) * 0.075);
  const room = width - edge * 2;
  // Instagram's own buttons cover the bottom of a story.
  const foot = ad.format === "story" ? Math.round(height * 0.16) : edge;
  const small = Math.round(Math.min(width, height) * 0.036);
  ctx.textBaseline = "top";
  let size = Math.round(Math.min(width, height) * (ad.layout === "plain" ? 0.12 : 0.085));
  let lines: string[] = [];
  const most = height * (ad.layout === "plain" ? 0.6 : 0.34);
  for (; size > 20; size -= 2) {
    ctx.font = `700 ${size}px ${font}`;
    lines = ad.headline.trim() ? wrapWords(ad.headline, room, (text) => ctx.measureText(text).width) : [];
    if (lines.length * size * 1.15 <= most) break;
  }
  const words = lines.length * size * 1.15;
  const button = ad.button.trim();
  const buttonHeight = button ? small * 2.4 : 0;
  const gap = words && buttonHeight ? small : 0;
  const block = words + gap + buttonHeight;
  // Finished already, words and all: shown whole, with nothing drawn on it.
  if (ad.layout === "picture") {
    ctx.fillStyle = ad.colour;
    ctx.fillRect(0, 0, width, height);
    if (picture) {
      const scale = Math.min(width / picture.naturalWidth, height / picture.naturalHeight);
      const [w, h] = [picture.naturalWidth * scale, picture.naturalHeight * scale];
      ctx.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h);
    }
    return;
  }
  let top = height - foot - block;
  let ink = "#FFFFFF";
  ctx.fillStyle = ad.colour;
  ctx.fillRect(0, 0, width, height);
  if (ad.layout === "plain") {
    ink = inkOn(ad.colour);
    top = (height - block) / 2;
  } else if (ad.layout === "band") {
    ink = inkOn(ad.colour);
    if (picture) cover(ctx, picture, width, Math.round(block ? top - edge : height));
  } else {
    if (picture) cover(ctx, picture, width, height);
    if (block) {
      const from = Math.max(0, top - edge * 2);
      const shade = ctx.createLinearGradient(0, from, 0, height);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(Math.min(1, (edge * 2) / (height - from)), "rgba(0,0,0,.55)");
      shade.addColorStop(1, "rgba(0,0,0,.72)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, from, width, height - from);
    }
  }
  ctx.font = `700 ${size}px ${font}`;
  ctx.fillStyle = ink;
  lines.forEach((line, at) => ctx.fillText(line, edge, top + at * size * 1.15));
  if (!button) return;
  ctx.font = `600 ${small}px ${font}`;
  const buttonWidth = Math.min(room, ctx.measureText(button).width + small * 2);
  const at = top + words + gap;
  const back = ad.layout === "photo" ? ad.colour : ink;
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.roundRect(edge, at, buttonWidth, buttonHeight, small * 0.4);
  ctx.fill();
  ctx.fillStyle = ad.layout === "photo" ? inkOn(ad.colour) : ad.colour;
  ctx.fillText(button, edge + small, at + small * 0.72, buttonWidth - small * 2);
}
