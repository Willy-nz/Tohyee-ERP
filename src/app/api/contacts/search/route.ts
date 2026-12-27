import { json, route, searchParams } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { contactsById, pageContacts } from "@/lib/contacts/pages";

/**
 * Contacts 50 at a time, by name or email and `type` (customers or
 * suppliers), with `nextOffset` for the next page; or, with `ids`
 * (comma-separated), just those contacts. The same people can read these as
 * GET /api/contacts, which returns every match.
 */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const ids = params.get("ids");
  const result = await withCrm(request, params.get("organisationId"), "read", async (tx) =>
    ids !== null
      ? { contacts: await contactsById(tx, ids.split(",").filter(Boolean)), nextOffset: null }
      : pageContacts(tx, {
          search: params.get("search"),
          type: params.get("type"),
          includeArchived: params.get("includeArchived") === "true",
          offset: params.get("offset"),
        }),
  );
  return json(result);
});
