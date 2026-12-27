import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { billSecondHand, setBillSecondHand } from "@/lib/bills/second-hand";

type Context = { params: Promise<{ billId: string }> };

/** Whether the bill is for second-hand goods from an unregistered seller, and the seller's details (SHG1-SHG6). */
export const GET = route<Context>(async (request, context) => {
  const { billId } = await context.params;
  return json({ secondHand: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => billSecondHand(tx, billId)) });
});

/** Marks a draft bill as second-hand goods, or takes the mark off. */
export const PUT = route<Context>(async (request, context) => {
  const { billId } = await context.params;
  const body = await readJson(request);
  const secondHand = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    setBillSecondHand(tx, billId, { secondHandGoods: body.secondHandGoods, sellerAddress: body.sellerAddress, sellerNotRegistered: body.sellerNotRegistered }),
  );
  return json({ secondHand });
});
