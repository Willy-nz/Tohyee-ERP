import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { booksCheck, checkBalance, uncheckBalance } from "@/lib/books-check/books-check";
import { checkEntries, uncheckEntries } from "@/lib/books-check/books-check-entries";
import { checkMatches, uncheckMatches } from "@/lib/books-check/books-check-matches";
import { compareSpreading } from "@/lib/spreading/compare";
import { requireOneOf } from "@/lib/validation";

const ACTIONS = ["check_entries", "uncheck_entries", "check_matches", "uncheck_matches", "check_balance", "uncheck_balance"] as const;

/** Books check for the month ending `periodEnd` (BC1-BC13). Posts nothing. Bookkeepers. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const check = await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) => booksCheck(tx, { periodEnd: params.get("periodEnd") }, [compareSpreading]));
  return json({ check });
});

/** Records what a person checked: entries or bank matches (`ids`) or an account's balance (BC4, BC5, BC7, BC11). Bookkeepers. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const action = requireOneOf(body.action, "action", ACTIONS);
  await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    if (action === "check_entries") await checkEntries(tx, { ids: body.ids, status: body.status, note: body.note });
    else if (action === "uncheck_entries") await uncheckEntries(tx, { ids: body.ids });
    else if (action === "check_matches") await checkMatches(tx, { ids: body.ids, status: body.status, note: body.note });
    else if (action === "uncheck_matches") await uncheckMatches(tx, { ids: body.ids });
    else if (action === "check_balance") await checkBalance(tx, { accountId: body.accountId, periodEnd: body.periodEnd, balance: body.balance, note: body.note });
    else await uncheckBalance(tx, { accountId: body.accountId, periodEnd: body.periodEnd });
  });
  return json({ ok: true });
});
