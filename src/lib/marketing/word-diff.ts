/** Which words changed between two texts, for reading them side by side (browser-safe). */

export type DiffPart = { text: string; changed: boolean };

/** Each word with the space after it, so the parts put back together are the text. */
const tokens = (text: string) => text.match(/^\s+|\S+\s*/g) ?? [];
/** Curly or straight quotes, and spacing, aren't a changed word. */
const key = (token: string) => token.trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

function parts(list: string[], kept: boolean[]): DiffPart[] {
  const out: DiffPart[] = [];
  list.forEach((text, at) => {
    const last = out[out.length - 1];
    if (last && last.changed === !kept[at]) last.text += text;
    else out.push({ text, changed: !kept[at] });
  });
  return out;
}

export function wordDiff(before: string, after: string): { before: DiffPart[]; after: DiffPart[] } {
  const [a, b] = [tokens(before), tokens(after)];
  const [ak, bk] = [a.map(key), b.map(key)];
  const [keptA, keptB] = [a.map(() => false), b.map(() => false)];
  const keep = (i: number, j: number) => {
    keptA[i] = true;
    keptB[j] = true;
  };
  let start = 0;
  while (start < a.length && start < b.length && ak[start] === bk[start]) keep(start, start++);
  let [endA, endB] = [a.length, b.length];
  while (endA > start && endB > start && ak[endA - 1] === bk[endB - 1]) keep(--endA, --endB);
  // The longest run of words both have, in order, between the ends that match.
  const [rows, width] = [endA - start, endB - start + 1];
  const longest = new Uint16Array((rows + 1) * width);
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = width - 2; j >= 0; j--) longest[i * width + j] = ak[start + i] === bk[start + j] ? longest[(i + 1) * width + j + 1] + 1 : Math.max(longest[(i + 1) * width + j], longest[i * width + j + 1]);
  }
  for (let i = 0, j = 0; i < rows && j < width - 1; ) {
    if (ak[start + i] === bk[start + j]) keep(start + i++, start + j++);
    else if (longest[(i + 1) * width + j] >= longest[i * width + j + 1]) i++;
    else j++;
  }
  return { before: parts(a, keptA), after: parts(b, keptB) };
}
