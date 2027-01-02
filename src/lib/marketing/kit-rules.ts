/** Which kit-only orders haven't led to a piece yet (MKT50). Browser-safe. */
import { guessProductKind, type ProductKind, productKey } from "@/lib/workshop/rules";

export type KitLine = { description: string; quantity: string };
export type KitOrder = { connectionId: string; orderId: string; orderName: string; on: string; contactId: string | null; customer: string; lines: KitLine[] };
export type OtherOrder = { orderName: string; customer: string };
export type WaitingKit = { connectionId: string; orderId: string; orderName: string; on: string; contactId: string | null; customer: string; kits: number; /** A piece they bought before the kit. */ before: string | null; /** Later pieces bought by someone with the same last name. */ maybe: OtherOrder[] };

/** What goes along with a kit or a piece, and isn't one. */
const EXTRA = /\b(putty|gift (card|voucher)|voucher|shipping|postage|delivery|freight|courier|birthstone|ring sizer|replacement|upgrade)\b|^(?!.*\b(on|with)\b).*\bchain$/i;

/** A kit by itself, a piece, or neither. What a person chose in Workshop comes first. */
export function lineKind(description: string, chosen: ReadonlyMap<string, ProductKind>): "kit" | "piece" | "extra" {
  const key = productKey(description);
  const said = chosen.get(key);
  if (said) return said === "kit" ? "kit" : said === "not_a_job" ? "extra" : "piece";
  // "Silver pendant (no chain) + impression kit" is a piece with its kit.
  const name = key.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (guessProductKind(key) === "kit") return /\+|&|\band\b|\bwith\b/.test(name) ? "piece" : "kit";
  return EXTRA.test(name) ? "extra" : "piece";
}

const words = (name: string) => name.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? [];
const plain = (name: string) => words(name).join(" ");
const lastName = (name: string) => {
  const all = words(name);
  const last = all.length > 1 ? all[all.length - 1] : "";
  return last.length > 2 ? last : "";
};

/** Kit-only orders, newest first, without any whose customer has since bought a piece. */
export function waitingKits(orders: readonly KitOrder[], chosen: ReadonlyMap<string, ProductKind>, leaveOut: readonly string[]): WaitingKit[] {
  const never = new Set(leaveOut.map(plain).filter(Boolean));
  const known = orders.filter((order) => !never.has(plain(order.customer))).map((order) => ({ ...order, kinds: order.lines.map((line) => lineKind(line.description, chosen)) }));
  const pieces = known.filter((order) => order.kinds.includes("piece"));
  const same = (a: KitOrder, b: KitOrder) => (a.contactId !== null && b.contactId !== null ? a.contactId === b.contactId : words(a.customer).length > 1 && plain(a.customer) === plain(b.customer));
  return known
    .filter((order) => order.kinds.includes("kit") && !order.kinds.includes("piece") && !pieces.some((piece) => piece.on > order.on && same(piece, order)))
    .sort((a, b) => b.on.localeCompare(a.on))
    .map((order) => ({
      connectionId: order.connectionId, orderId: order.orderId, orderName: order.orderName, on: order.on, contactId: order.contactId, customer: order.customer,
      kits: order.lines.reduce((sum, line, at) => sum + (order.kinds[at] === "kit" ? Number(line.quantity) : 0), 0),
      before: pieces.filter((piece) => piece.on <= order.on && same(piece, order)).at(-1)?.orderName ?? null,
      maybe: lastName(order.customer) ? pieces.filter((piece) => piece.on > order.on && lastName(piece.customer) === lastName(order.customer)).map(({ orderName, customer }) => ({ orderName, customer })) : [],
    }));
}
