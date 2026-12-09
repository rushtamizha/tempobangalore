-- The newsletter was taken out of the admin and the website on 2026-12-09 (the owner sends no newsletter), and its
-- table was empty. The check stops the drop if anyone signed up in the meantime, so no email address is lost.
do $$
begin
  if exists (select 1 from public.newsletter_subscribers) then
    raise exception 'newsletter_subscribers has rows: export them before dropping the table';
  end if;
end $$;

drop table public.newsletter_subscribers;
