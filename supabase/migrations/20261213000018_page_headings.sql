-- The large heading at the top of each vehicle category's and vehicle's page, written in the admin
-- (Admin → Vehicle Categories and the vehicle editor). Empty shows the name.
alter table vehicle_categories add column page_heading text check (char_length(page_heading) <= 120);
alter table vehicle_models add column page_heading text check (char_length(page_heading) <= 120);

-- Start from the headings the pages show today, so the admin opens with them filled in: a category's own page
-- heading where one was written, otherwise "<name> on Rent in Bangalore".
update vehicle_categories c
   set page_heading = coalesce(
     (select p.h1 from pages p where p.category_id = c.id and p.type = 'vehicle_category' order by p.updated_at desc limit 1),
     c.name || ' on Rent in Bangalore')
 where c.page_heading is null;

update vehicle_models m
   set page_heading = coalesce(
     (select p.h1 from pages p where p.model_id = m.id and p.type = 'vehicle' order by p.updated_at desc limit 1),
     m.name || ' on Rent in Bangalore')
 where m.page_heading is null;
