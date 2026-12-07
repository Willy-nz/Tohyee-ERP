import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0334",
  name: "gst-evidence-supplier-registered",
  sql: `
-- GSR10a: an AI may claim GST on its own judgement that the supplier is
-- registered and charges it (gst_evidence 'supplier_registered'), with no
-- document read. Kept on a proposed coding so the person reviewing it sees
-- what the GST rests on. Mixed-use reviews don't take it (MU5).
alter table bank_coding_proposal_rows drop constraint bank_coding_proposal_rows_gst_evidence_check;
alter table bank_coding_proposal_rows add constraint bank_coding_proposal_rows_gst_evidence_check
  check (gst_evidence is null or gst_evidence in ('tax_document', 'person_said', 'contact_usual', 'supplier_registered', 'no_gst_supply'));
`,
};
