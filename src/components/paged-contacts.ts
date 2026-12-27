"use client";

import { useCallback, useState } from "react";
import { useApiData } from "@/components/hooks";
import { api, errorMessage } from "@/lib/client/api";
import type { ContactPage, ContactType } from "@/lib/contacts/pages";
import type { Contact } from "@/lib/contacts/service";

/** The Contacts page's list, 50 at a time: `more` loads the next page, and is null at the end. */
export function usePagedContacts(organisationId: string, filter: { search: string; type: ContactType | null; includeArchived: boolean }) {
  const query = { organisationId, search: filter.search || null, type: filter.type, includeArchived: filter.includeArchived ? "true" : null };
  const first = useApiData<ContactPage>("/api/contacts/search", query);
  // Later pages belong to the first page they follow: a new search, or a reload, starts again.
  const [later, setLater] = useState<{ after: ContactPage; contacts: Contact[]; nextOffset: number | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const start = first.data;
  const following = later && later.after === start ? later : null;
  const nextOffset = following ? following.nextOffset : (start?.nextOffset ?? null);
  const seen = new Set<string>();

  async function loadMore() {
    if (!start || nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api<ContactPage>("/api/contacts/search", { query: { ...query, offset: nextOffset } });
      setLater({ after: start, contacts: [...(following?.contacts ?? []), ...page.contacts], nextOffset: page.nextOffset });
    } catch (caught) {
      setMoreError(errorMessage(caught));
    } finally {
      setLoadingMore(false);
    }
  }

  const { reload } = first;
  return {
    // Someone added meanwhile can push a contact onto the next page too: once is enough.
    rows: [...(start?.contacts ?? []), ...(following?.contacts ?? [])].filter((contact) => !seen.has(contact.id) && seen.add(contact.id)),
    loaded: start !== null,
    error: first.error ?? moreError,
    more: nextOffset === null ? null : () => void loadMore(),
    loadingMore,
    reload: useCallback(() => reload(), [reload]),
  };
}
