import type { OrgTx } from "@/lib/db/org-transaction";
import { COLUMNS, type Contact, type ContactRow, toContact } from "@/lib/contacts/service";
import { ValidationError } from "@/lib/errors";
import { optionalString, requireArray, requireId, requireOneOf } from "@/lib/validation";

/** Contacts on a page of the list, and in the picker's list at a time. */
export const CONTACT_PAGE_SIZE = 50;
/** Chosen contacts looked up at once. */
export const MAX_CONTACT_IDS = 200;

export type ContactType = "customers" | "suppliers";
export type ContactPage = { contacts: Contact[]; nextOffset: number | null };

/**
 * One page of contacts in name order, for the Contacts page and the contact
 * picker. An organisation with a shop can have thousands, so these never load
 * them all; listContacts still gives everything to callers that need it.
 */
export async function pageContacts(
  tx: OrgTx,
  options: { search?: unknown; type?: unknown; includeArchived?: boolean; offset?: unknown } = {},
): Promise<ContactPage> {
  const search = optionalString(options.search, "search", { maxLength: 100 });
  const pattern = search === null ? null : `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const type = options.type == null || options.type === "" ? null : requireOneOf(options.type, "type", ["customers", "suppliers"] as const);
  const offset = Number(options.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) throw new ValidationError("offset must be a whole number, zero or more.");
  const result = await tx.query<ContactRow>(
    `select ${COLUMNS} from contacts
      where ($1::boolean or not is_archived)
        and ($2::text is null or name ilike $2 or email ilike $2)
        and ($3::text is null or ($3 = 'customers' and is_customer) or ($3 = 'suppliers' and is_supplier))
      order by lower(name), id
      limit $4 offset $5`,
    [options.includeArchived ?? false, pattern, type, CONTACT_PAGE_SIZE + 1, offset],
  );
  return {
    contacts: result.rows.slice(0, CONTACT_PAGE_SIZE).map(toContact),
    nextOffset: result.rows.length > CONTACT_PAGE_SIZE ? offset + CONTACT_PAGE_SIZE : null,
  };
}

/** The contacts with these ids, archived or not, for what's already chosen on a form. Unknown ids are left out. */
export async function contactsById(tx: OrgTx, idsInput: unknown): Promise<Contact[]> {
  const ids = [...new Set(requireArray(idsInput, "ids", MAX_CONTACT_IDS).map((id) => requireId(id, "ids")))];
  if (ids.length === 0) return [];
  const result = await tx.query<ContactRow>(`select ${COLUMNS} from contacts where id = any($1::bigint[]) order by lower(name), id`, [ids]);
  return result.rows.map(toContact);
}
