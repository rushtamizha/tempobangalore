-- Payments entered by mistake are deleted instead of voided (the owner's call, 2026-12-03). Customer and vendor
-- payments can now be deleted on any booking; the app writes each delete to the audit log. Editing a payment stays
-- blocked: a wrong entry is deleted and recorded again, so every receipt keeps the amount it was issued with.
-- Older voided payments keep their void details, and a voided payment still can't be un-voided.
create or replace function payments_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;
  -- Nested so the document_id check is only compiled for customer payments (vendor_payments has no such column).
  if tg_table_name = 'payments' then
    if old.document_id is not null and new.document_id is distinct from old.document_id then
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
