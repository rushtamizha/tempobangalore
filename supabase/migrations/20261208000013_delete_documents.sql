-- Issued documents can be deleted (the owner's call, 2026-12-08), so any booking or customer can be deleted to free
-- space. The app deletes credit and debit notes before the invoice they correct and writes each delete to the audit
-- log. Editing an issued document stays blocked: corrections still go through credit and debit notes.
create or replace function documents_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;
  if old.status = 'draft' then return new; end if;
  if (new.kind, new.number, new.booking_id, new.parent_id, new.doc_date, new.data, new.taxable, new.cgst, new.sgst, new.igst,
      new.round_off, new.total, new.issued_at, new.issued_by)
     is distinct from
     (old.kind, old.number, old.booking_id, old.parent_id, old.doc_date, old.data, old.taxable, old.cgst, old.sgst, old.igst,
      old.round_off, old.total, old.issued_at, old.issued_by) then
    raise exception 'DOCUMENT_LOCKED: issued documents cannot be edited. Issue a credit or debit note instead.';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'DOCUMENT_LOCKED: a cancelled document stays cancelled.';
  end if;
  if new.status = 'draft' then
    raise exception 'DOCUMENT_LOCKED: an issued document cannot return to draft.';
  end if;
  return new;
end $$;
