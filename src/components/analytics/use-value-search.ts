"use client";

import { useEffect, useState } from "react";
import { useApiData } from "@/components/hooks";

type Values = { values: string[]; type?: string };
type Query = { organisationId: string; table: string; field: string; dashboardId?: string };

/** Keep local label matching for small lists. Search the full authorised source for capped lists. */
export function useValueSearch(query: Query, enabled = true) {
  const path = "/api/analytics/values";
  const initial = useApiData<Values>(enabled ? path : null, query);
  const capped = initial.data?.values.length === 500;
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const remote = useApiData<Values>(capped && term ? path : null, { ...query, search: term });
  const active = capped && search.trim() ? remote : initial;
  const pending = capped && search.trim() !== term;
  return { search, setSearch, capped, error: active.error, data: pending ? null : active.data };
}
