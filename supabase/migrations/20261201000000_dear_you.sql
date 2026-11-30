create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  category text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  report_count integer not null default 0,
  constraint messages_message_length check (char_length(btrim(message)) between 2 and 500),
  constraint messages_category_check check (category in (
    'Confession', 'Crush Confession', 'Appreciation', 'Compliment',
    'Friendship', 'Questions', 'Greetings', 'Random Thoughts'
  )),
  constraint messages_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint messages_report_count_check check (report_count >= 0)
);

create index if not exists messages_public_wall_idx
  on public.messages (created_at desc) where status = 'approved';
create index if not exists messages_moderation_idx
  on public.messages (status, created_at desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending',
  constraint reports_reason_check check (char_length(btrim(reason)) between 1 and 200),
  constraint reports_status_check check (status in ('pending', 'reviewed', 'dismissed'))
);

create index if not exists reports_moderation_idx
  on public.reports (status, created_at desc);

create table if not exists public.admin_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role = 'admin'),
  created_at timestamptz not null default now()
);

create table if not exists public.abuse_events (
  id bigint generated always as identity primary key,
  fingerprint text not null,
  event_type text not null check (event_type in ('submit', 'report')),
  content_hash text,
  created_at timestamptz not null default now()
);

create index if not exists abuse_events_fingerprint_idx
  on public.abuse_events (fingerprint, event_type, created_at desc);
alter table public.abuse_events enable row level security;
revoke all on public.abuse_events from anon, authenticated;
grant all on public.abuse_events to service_role;
grant usage, select on sequence public.abuse_events_id_seq to service_role;

alter table public.messages enable row level security;
alter table public.reports enable row level security;
alter table public.admin_profiles enable row level security;

create or replace function public.is_dear_you_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_profiles profile
    where profile.id = (select auth.uid())
      and profile.role = 'admin'
  );
$$;

revoke all on function public.is_dear_you_admin() from public;
grant execute on function public.is_dear_you_admin() to authenticated;

create or replace function public.record_message_report(p_message_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_report_id uuid;
begin
  if p_reason not in (
    'Harassment or bullying', 'Threat or harmful content', 'Personal information', 'Other'
  ) then
    raise exception 'Invalid report reason';
  end if;

  update public.messages
  set report_count = report_count + 1
  where id = p_message_id and status = 'approved';

  if not found then
    raise exception 'Message is not available for reporting';
  end if;

  insert into public.reports (message_id, reason)
  values (p_message_id, p_reason)
  returning id into new_report_id;

  return new_report_id;
end;
$$;

revoke all on function public.record_message_report(uuid, text) from public, anon, authenticated;
grant execute on function public.record_message_report(uuid, text) to service_role;

create or replace function public.register_abuse_event(
  p_fingerprint text,
  p_event_type text,
  p_content_hash text,
  p_maximum integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent_count integer;
begin
  if p_event_type not in ('submit', 'report')
    or p_maximum not between 1 and 20
    or p_fingerprint !~ '^[a-f0-9]{64}$'
    or (p_content_hash is not null and p_content_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid abuse event';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(p_fingerprint),
    pg_catalog.hashtext(p_event_type)
  );
  delete from public.abuse_events
    where created_at < (pg_catalog.now() - interval '24 hours');

  if p_content_hash is not null and exists (
    select 1 from public.abuse_events
    where fingerprint = p_fingerprint
      and event_type = p_event_type
      and content_hash = p_content_hash
      and created_at >= (pg_catalog.now() - interval '10 minutes')
  ) then
    return 'duplicate';
  end if;

  select count(*) into recent_count
  from public.abuse_events
  where fingerprint = p_fingerprint
    and event_type = p_event_type
    and created_at >= (pg_catalog.now() - interval '1 hour');

  if recent_count >= p_maximum then
    return 'rate_limited';
  end if;

  insert into public.abuse_events (fingerprint, event_type, content_hash)
  values (p_fingerprint, p_event_type, p_content_hash);
  return 'accepted';
end;
$$;

revoke all on function public.register_abuse_event(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.register_abuse_event(text, text, text, integer) to service_role;

drop policy if exists "Anyone can read approved messages" on public.messages;
create policy "Anyone can read approved messages"
  on public.messages for select to anon, authenticated
  using (status = 'approved');

drop policy if exists "Admins can read every message" on public.messages;
create policy "Admins can read every message"
  on public.messages for select to authenticated
  using ((select public.is_dear_you_admin()));

drop policy if exists "Admins can moderate messages" on public.messages;
create policy "Admins can moderate messages"
  on public.messages for update to authenticated
  using ((select public.is_dear_you_admin()))
  with check ((select public.is_dear_you_admin()));

drop policy if exists "Admins can delete messages" on public.messages;
create policy "Admins can delete messages"
  on public.messages for delete to authenticated
  using ((select public.is_dear_you_admin()));

drop policy if exists "Admins can review reports" on public.reports;
create policy "Admins can review reports"
  on public.reports for select to authenticated
  using ((select public.is_dear_you_admin()));

drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
  on public.reports for update to authenticated
  using ((select public.is_dear_you_admin()))
  with check ((select public.is_dear_you_admin()));

drop policy if exists "Admins can delete reports" on public.reports;
create policy "Admins can delete reports"
  on public.reports for delete to authenticated
  using ((select public.is_dear_you_admin()));

drop policy if exists "Users can read their own admin profile" on public.admin_profiles;
create policy "Users can read their own admin profile"
  on public.admin_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_dear_you_admin()));

revoke all on public.messages, public.reports, public.admin_profiles from anon, authenticated;
grant select on public.messages to anon, authenticated;
grant update, delete on public.messages to authenticated;
grant select, update, delete on public.reports to authenticated;
grant select on public.admin_profiles to authenticated;
grant all on public.messages, public.reports, public.admin_profiles to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reports'
  ) then
    alter publication supabase_realtime add table public.reports;
  end if;
end
$$;
