/** Which finished piece a review is about, and which of its photos show it finished (MKT44). Browser-safe. */

export type SentPiece = { jobId: string; contactId: string | null; contactName: string | null; description: string; sentOn: string };

const words = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** "Ada B." and "Ada" can be Ada Brown; "Ada C." can't. */
export function samePerson(reviewer: string, customer: string): boolean {
  const [said, known] = [words(reviewer), words(customer)];
  if (!said.length || said[0] !== known[0]) return false;
  if (said.length === 1) return true;
  const [last, theirs] = [said[said.length - 1], known.length > 1 ? known[known.length - 1] : ""];
  return Boolean(theirs) && (last === theirs || (last.length === 1 && theirs.startsWith(last)));
}

const MOST_DAYS = 365;

/**
 * The customer, the product and the day all have to fit: sent on or before
 * the day of the review, and within a year of it. When two customers could
 * have written it, none is picked. Otherwise the one sent last.
 */
export function pieceFor(review: { saidBy: string; product: string; saidOn: string | null }, pieces: readonly SentPiece[]): SentPiece | null {
  const product = words(review.product);
  if (!review.saidOn || !product.length) return null;
  const from = new Date(Date.parse(`${review.saidOn}T00:00:00Z`) - MOST_DAYS * 86_400_000).toISOString().slice(0, 10);
  const fits = pieces.filter((piece) => {
    const made = new Set(words(piece.description));
    return piece.sentOn <= review.saidOn! && piece.sentOn >= from && product.every((word) => made.has(word)) && samePerson(review.saidBy, piece.contactName ?? "");
  });
  if (new Set(fits.map((piece) => piece.contactId)).size !== 1) return null;
  return fits.reduce((best, piece) => (piece.sentOn > best.sentOn ? piece : best));
}

const NOT_THE_PIECE = /(wax|cast|card|form|kit|impression|receipt|invoice|label)/i;

/** A photo of the finished piece: added from the day it was finished, or named so; never the wax, the order card or the kit. */
export const isFinishedPhoto = (photo: { fileName: string; addedOn: string }, finishedOn: string) => !NOT_THE_PIECE.test(photo.fileName) && (photo.addedOn >= finishedOn || /(finished|final)/i.test(photo.fileName));
