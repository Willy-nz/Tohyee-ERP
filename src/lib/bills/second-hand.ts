import { assertNotWaitingForApproval } from "@/lib/approvals/requests";
import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requireId, requireString } from "@/lib/validation";

/**
 * Bills for second-hand goods bought from someone who isn't registered for
 * GST (SHG1-SHG6). There's no tax invoice; the GST that can be claimed is
 * 3/23 of the price, only when and as it's paid, on every GST basis (GST Act
 * s 20(3)). The bill keeps what the records need: the seller (its contact)
 * and their address, with the date, goods, quantity and price on the bill.
 */
export type BillSecondHand = {
  secondHandGoods: boolean;
  sellerAddress: string | null;
  /** The contact's own address, to start from. */
  contactAddress: string | null;
  /** The contact has a GST number, so these rules can't apply to it. */
  sellerRegistered: boolean;
};

type Row = {
  status: string;
  second_hand_goods: boolean;
  second_hand_seller_address: string | null;
  contact_name: string;
  postal_address: string | null;
  gst_number: string | null;
  foreign_currency: boolean;
  standard_lines: number;
  standard_at_15: number;
};

async function load(tx: OrgTx, billId: string, lock: boolean): Promise<Row> {
  const found = await tx.query<Row>(
    `select b.status, b.second_hand_goods, b.second_hand_seller_address, c.name as contact_name, c.postal_address, c.gst_number,
            b.currency_code <> $2 as foreign_currency,
            (select count(*)::integer from bill_lines l join tax_codes t on t.id = l.tax_code_id
              where l.bill_id = b.id and t.category = 'standard') as standard_lines,
            (select count(*)::integer from bill_lines l join tax_codes t on t.id = l.tax_code_id
              where l.bill_id = b.id and t.category = 'standard' and l.tax_rate = 0.15) as standard_at_15
       from bills b join contacts c on c.id = b.contact_id where b.id = $1${lock ? " for update of b" : ""}`,
    [billId, tx.baseCurrency],
  );
  if (!found.rows[0]) throw new NotFoundError("Bill not found.");
  return found.rows[0];
}

export async function billSecondHand(tx: OrgTx, billIdInput: unknown): Promise<BillSecondHand> {
  const row = await load(tx, requireId(billIdInput, "billId"), false);
  return {
    secondHandGoods: row.second_hand_goods,
    sellerAddress: row.second_hand_seller_address,
    contactAddress: row.postal_address,
    sellerRegistered: row.gst_number !== null,
  };
}

function assertQualifies(row: Row): void {
  if (row.gst_number !== null) {
    throw new ValidationError(
      `${row.contact_name} has a GST number, so this isn't a second-hand goods bill: claim the GST from their tax invoice in the usual way.`,
    );
  }
  if (row.foreign_currency) {
    throw new ValidationError("A second-hand goods bill has to be in the organisation's own currency: goods bought from overseas don't qualify.");
  }
  if (row.standard_lines === 0 || row.standard_lines !== row.standard_at_15) {
    throw new ValidationError("A second-hand goods bill needs a line with GST at 15%, so its GST is 3/23 of the price. Edit the bill's GST codes first.");
  }
}

/** Marks a draft bill as second-hand goods, or takes the mark off. The person confirms the seller isn't registered. */
export async function setBillSecondHand(
  tx: OrgTx,
  billIdInput: unknown,
  input: { secondHandGoods: unknown; sellerAddress?: unknown; sellerNotRegistered?: unknown },
): Promise<BillSecondHand> {
  const billId = requireId(billIdInput, "billId");
  if (typeof input.secondHandGoods !== "boolean") throw new ValidationError("secondHandGoods must be true or false.");
  const row = await load(tx, billId, true);
  if (row.status !== "draft") {
    throw new ConflictError("Only a draft bill can be marked as second-hand goods. Void this one and enter it again.");
  }
  // What an approver was shown can't change under them, GST treatment included.
  await assertNotWaitingForApproval(tx, "bill", billId, "edited");
  let address: string | null = null;
  if (input.secondHandGoods) {
    if (input.sellerNotRegistered !== true) {
      throw new ValidationError("Confirm the seller isn't registered for GST (sellerNotRegistered). If they are, claim the GST from their tax invoice.");
    }
    assertQualifies(row);
    address = requireString(input.sellerAddress ?? row.postal_address, "sellerAddress", { maxLength: 500 });
  }
  await tx.query("update bills set second_hand_goods = $2, second_hand_seller_address = $3, updated_at = now() where id = $1", [
    billId,
    input.secondHandGoods,
    address,
  ]);
  await writeAuditEvent(tx, {
    eventType: "bill.second_hand_goods_set",
    entityType: "bill",
    entityId: billId,
    details: input.secondHandGoods ? { secondHandGoods: true, seller: row.contact_name, sellerAddress: address, sellerNotRegistered: true } : { secondHandGoods: false },
  });
  return billSecondHand(tx, billId);
}

/** Checked again on approval: the draft's supplier or lines can change after it's marked. */
export async function assertSecondHandCanApprove(tx: OrgTx, billId: string): Promise<void> {
  const row = await load(tx, billId, false);
  if (row.second_hand_goods) assertQualifies(row);
}
