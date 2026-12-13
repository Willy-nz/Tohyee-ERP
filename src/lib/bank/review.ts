export function matchesInScope(rows: {lineId: string; suggestion: {key: string} | null}[], visible: string[], ticked: string[]) {
  const scope = new Set(visible);
  const selected = new Set(ticked);
  return rows.flatMap(({lineId, suggestion}) =>
    suggestion && scope.has(lineId) && (!selected.size || selected.has(lineId))
      ? [{lineId, expect: suggestion.key}] : []);
}

export async function collectPages<T>(load: (cursor: string | null) => Promise<{rows: T[]; nextBeforeId: string | null}>) {
  const seen = new Set<string>();
  const result: T[] = [];
  let cursor: string | null = null;
  do {
    const page = await load(cursor);
    result.push(...page.rows);
    cursor = page.nextBeforeId;
    if (cursor && seen.has(cursor)) throw new Error("Repeated document page. Reload before matching.");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return result;
}
