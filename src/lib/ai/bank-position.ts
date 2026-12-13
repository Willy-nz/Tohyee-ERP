import { parseIsoDate } from "@/lib/dates";
import { positionOf } from "@/lib/ai/limits";
import { requireId } from "@/lib/validation";

export function bankPosition(cursor: unknown) {
  const match = typeof cursor === "string" && /^(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(cursor);
  if (!match) return { offset: positionOf(cursor), after: undefined };
  return { offset: 0, after: { date: parseIsoDate(match[1], "cursor"), id: requireId(match[2], "cursor") } };
}
