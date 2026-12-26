import type { Migration } from "@/lib/db/migrations/types";

/**
 * Why an opening invoice or bill was voided (IM29), and bills for second-hand
 * goods from a seller who isn't registered for GST (SHG1-SHG6).
 */
export const migration: Migration = {
  version: "0354",
  name: "opening-voids-and-second-hand-goods",
  sql: `
alter table sales_invoices add column void_gst_reason text
  check (void_gst_reason in ('entered_by_mistake', 'supply_cancelled')),
  add constraint sales_invoices_void_gst_opening_check check (void_gst_reason is null or (status = 'voided' and is_opening_balance));
alter table bills add column void_gst_reason text
  check (void_gst_reason in ('entered_by_mistake', 'supply_cancelled')),
  add constraint bills_void_gst_opening_check check (void_gst_reason is null or (status = 'voided' and is_opening_balance));

-- Second-hand goods count in the GST return only when and as they're paid
-- for, on every GST basis. The seller is the bill's contact; their address is
-- kept with the bill because the contact can change.
alter table bills add column second_hand_goods boolean not null default false,
  add column second_hand_seller_address text check (length(second_hand_seller_address) between 1 and 500),
  add constraint bills_second_hand_check check (
    (second_hand_goods and second_hand_seller_address is not null and not is_opening_balance)
    or (not second_hand_goods and second_hand_seller_address is null));
create index bills_second_hand_idx on bills (id) where second_hand_goods;

-- Voiding may set the reason; everything else stays frozen as before.
create or replace function toeyee_guard_sales_invoice() returns trigger
language plpgsql as $$
begin
  if tg_op = 'TRUNCATE' then
    raise exception 'sales_invoices can''t be truncated' using errcode = 'P0001';
  end if;
  if old.status = 'draft' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Invoice % is %, so it can''t be deleted', old.invoice_number, old.status
      using errcode = 'P0001';
  end if;
  if old.status = 'approved' and new.status = 'voided'
     and (to_jsonb(new) - array['status', 'void_date', 'void_journal_id', 'void_command_source',
            'void_idempotency_key', 'void_request_hash', 'voided_by_user_id', 'voided_by_email',
            'voided_at', 'updated_at', 'void_gst_reason'])
       = (to_jsonb(old) - array['status', 'void_date', 'void_journal_id', 'void_command_source',
            'void_idempotency_key', 'void_request_hash', 'voided_by_user_id', 'voided_by_email',
            'voided_at', 'updated_at', 'void_gst_reason']) then
    return new;
  end if;
  raise exception 'Invoice % is %, so it can''t be changed', old.invoice_number, old.status
    using errcode = 'P0001';
end;
$$;
create or replace function tohyee_guard_bill() returns trigger
language plpgsql as $$
begin
  if tg_op = 'TRUNCATE' then
    raise exception 'bills can''t be truncated' using errcode = 'P0001';
  end if;
  if old.status = 'draft' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    if new.status = 'voided' then
      raise exception 'Bill #% is a draft, so it can''t be voided; delete it instead', old.id
        using errcode = 'P0001';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Bill #% is %, so it can''t be deleted', old.id, old.status using errcode = 'P0001';
  end if;
  if old.status = 'approved' and new.status = 'voided'
     and (to_jsonb(new) - array['status', 'void_date', 'void_journal_id', 'void_command_source',
            'void_idempotency_key', 'void_request_hash', 'voided_by_user_id', 'voided_by_email',
            'voided_at', 'updated_at', 'void_gst_reason'])
       = (to_jsonb(old) - array['status', 'void_date', 'void_journal_id', 'void_command_source',
            'void_idempotency_key', 'void_request_hash', 'voided_by_user_id', 'voided_by_email',
            'voided_at', 'updated_at', 'void_gst_reason']) then
    return new;
  end if;
  raise exception 'Bill #% is %, so it can''t be changed', old.id, old.status using errcode = 'P0001';
end;
$$;
`,
};
