import { coreQuery } from "@/lib/db/transactions";

/**
 * Where mail for an address really goes (AGT4): an AI agent account's
 * address is only a label, so anything meant for it goes to its person.
 * Any other address comes back as it is. Never throws: when the lookup
 * can't be made the address is used as given.
 */
export async function mailAddressFor(address: string): Promise<string> {
  try {
    const found = await coreQuery<{ email: string }>(
      "select p.email from users a join users p on p.id = a.agent_of_user_id where a.email = $1",
      [address.trim().toLowerCase()],
    );
    return found.rows[0]?.email ?? address;
  } catch {
    return address;
  }
}
