/**
 * Small helpers for picking elements out of XML and HTML text that came from
 * outside. Each goes through the text once, so the time taken grows with the
 * size of the file and nothing else, however the tags are arranged.
 */

/**
 * What's inside each `name` element, in order, with any namespace prefix. An
 * element ends at the first closing tag of that name; one with no closing tag
 * is left out.
 */
export function* elementContents(xml: string, name: string): Generator<string> {
  const tags = new RegExp(`<(/?)(?:\\w+:)?${name}(?![\\w.:-])([^<>]*)>`, "g");
  let start = -1;
  for (let match = tags.exec(xml); match; match = tags.exec(xml)) {
    if (match[1] === "/") {
      if (start >= 0) yield xml.slice(start, match.index);
      start = -1;
    } else if (start < 0) {
      if (match[2].endsWith("/")) yield "";
      else start = tags.lastIndex;
    }
  }
}

/** What's inside the first `name` element, or null when there isn't one. */
export function firstElement(xml: string, name: string): string | null {
  const first = elementContents(xml, name).next();
  return first.done ? null : first.value;
}

/** The text with each tag replaced by `replacement`. A "<" that never closes is left as it is. */
export function replaceTags(text: string, replacement: string): string {
  let out = "";
  let position = 0;
  while (position < text.length) {
    const open = text.indexOf("<", position);
    if (open < 0) break;
    // "<>" isn't a tag: its ">" can't be the one that closes it.
    const close = text.indexOf(">", open + 2);
    if (close < 0) break;
    if (text[open + 1] === ">") {
      out += text.slice(position, open + 2);
      position = open + 2;
      continue;
    }
    out += text.slice(position, open) + replacement;
    position = close + 1;
  }
  return out + text.slice(position);
}

/** HTML with its script and style blocks replaced by a space. One that never closes is left as it is. */
export function withoutScripts(html: string): string {
  const openings = /<(script|style)/gi;
  const closings = { script: /<\/script>/gi, style: /<\/style>/gi };
  const unclosed = new Set<string>();
  let out = "";
  let position = 0;
  for (let match = openings.exec(html); match; match = openings.exec(html)) {
    const name = match[1].toLowerCase() as keyof typeof closings;
    if (unclosed.has(name)) continue;
    const closing = closings[name];
    closing.lastIndex = openings.lastIndex;
    if (!closing.exec(html)) {
      unclosed.add(name);
      continue;
    }
    out += `${html.slice(position, match.index)} `;
    position = closing.lastIndex;
    openings.lastIndex = position;
  }
  return out + html.slice(position);
}
