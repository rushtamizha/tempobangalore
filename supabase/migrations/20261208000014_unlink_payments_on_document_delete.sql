-- Deleting an issued invoice (allowed since 000013) keeps the payments shown on it: the foreign key clears their
-- document_id once the invoice is gone. Any other change to a payment's invoice link stays blocked, and so does
-- editing a payment.
create or replace function payments_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;
  -- Nested so the document_id check is only compiled for customer payments (vendor_payments has no such column).
  if tg_table_name = 'payments' then
    if old.document_id is not null and new.document_id is distinct from old.document_id
       and (new.document_id is not null or exists (select 1 from documents where id = old.document_id)) then
      raise exception 'PAYMENT_LOCKED: this payment is already on an invoice.';
    end if;
  end if;
  if (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token', 'document_id'])
     is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token', 'document_id']) then
    raise exception 'PAYMENT_LOCKED: payments cannot be edited. Delete it and record the payment again.';
  end if;
  if old.voided_at is not null and new.voided_at is null then
    raise exception 'PAYMENT_LOCKED: a voided payment stays voided.';
  end if;
  return new;
end $$;
