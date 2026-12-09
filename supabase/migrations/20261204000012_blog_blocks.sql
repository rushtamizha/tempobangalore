-- Blog posts are written as a list of blocks: headings, paragraphs, lists, tables, photos, buttons, quotes,
-- notes, places, vehicle cards and booking boxes (see src/modules/cms/blog-blocks.ts). `body` keeps an HTML
-- copy for excerpts, the SEO score and older code. Posts saved before this column have `blocks = []` and
-- still show their HTML body; the editor turns them into blocks the next time they are saved.
alter table pages
  add column blocks jsonb not null default '[]'::jsonb
  constraint pages_blocks_is_array check (jsonb_typeof(blocks) = 'array');
