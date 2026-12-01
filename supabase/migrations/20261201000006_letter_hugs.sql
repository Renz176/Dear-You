create table if not exists public.letter_hugs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  category text not null,
  paper_style text not null default 'classic',
  font_style text not null default 'handwritten',
  decoration jsonb not null default '{}'::jsonb,
  signature text not null default '',
  is_featured boolean not null default false,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint letter_hugs_title_length check (char_length(btrim(title)) between 1 and 90),
  constraint letter_hugs_content_length check (char_length(btrim(content)) between 20 and 2500),
  constraint letter_hugs_category_check check (category in ('A Little Comfort','You Are Loved','Keep Going','You''re Enough','A Gentle Reminder','For Your Heavy Days','A Little Hope','Just Because')),
  constraint letter_hugs_paper_check check (paper_style in ('classic','pink','lavender','cream','sticky','grid','lined','floral','minimal','parchment')),
  constraint letter_hugs_font_check check (font_style in ('handwritten','serif','rounded','sans')),
  constraint letter_hugs_status_check check (status in ('pending','approved','rejected'))
);
create index if not exists letter_hugs_public_idx on public.letter_hugs (created_at desc) where status = 'approved';
create index if not exists letter_hugs_moderation_idx on public.letter_hugs (status, created_at desc);
create unique index if not exists letter_hugs_single_featured_idx on public.letter_hugs (is_featured) where is_featured;
alter table public.letter_hugs enable row level security;
revoke all on public.letter_hugs from anon, authenticated;
grant select on public.letter_hugs to anon, authenticated;
grant update, delete on public.letter_hugs to authenticated;
grant all on public.letter_hugs to service_role;
drop policy if exists "Anyone can submit pending letter hugs" on public.letter_hugs;
drop policy if exists "Anyone can read approved letter hugs" on public.letter_hugs;
create policy "Anyone can read approved letter hugs" on public.letter_hugs for select to anon, authenticated
  using (status = 'approved');
drop policy if exists "Admins can read every letter hug" on public.letter_hugs;
create policy "Admins can read every letter hug" on public.letter_hugs for select to authenticated
  using ((select public.is_dear_you_admin()));
drop policy if exists "Admins can moderate letter hugs" on public.letter_hugs;
create policy "Admins can moderate letter hugs" on public.letter_hugs for update to authenticated
  using ((select public.is_dear_you_admin())) with check ((select public.is_dear_you_admin()));
drop policy if exists "Admins can delete letter hugs" on public.letter_hugs;
create policy "Admins can delete letter hugs" on public.letter_hugs for delete to authenticated
  using ((select public.is_dear_you_admin()));
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='letter_hugs') then
    alter publication supabase_realtime add table public.letter_hugs;
  end if;
end $$;
