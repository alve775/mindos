-- Neon only. Not for the Supabase project: its migrations are in the parent folder.
--
-- Run once per Neon branch as the project owner role, after enabling Neon Auth on that branch.
-- The app must never use the owner role: it can bypass row-level security. DATABASE_URL uses mindos_app.
--
-- This file creates mindos_app without a password, so it cannot connect yet. Set one afterwards from a
-- trusted client, never in a file. Neon needs a plain-text value here, so psql's \password does not work:
--   alter role mindos_app with password '<temporary password>';
-- Then reset it with the Neon CLI or API so the real password never appears in SQL history.

begin;

do $$
begin
  if to_regclass('neon_auth."user"') is null then
    raise exception 'neon_auth."user" does not exist. Enable Neon Auth on this branch first.';
  end if;

  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'mindos_app') then
    create role mindos_app login noinherit nocreatedb nocreaterole nobypassrls;
  end if;

  -- A role made in the Neon Console joins neon_superuser, which would defeat every policy below
  if exists (
    select 1 from pg_catalog.pg_roles
    where rolname = 'mindos_app' and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
  ) or exists (
    select 1 from pg_catalog.pg_auth_members where member = 'mindos_app'::regrole
  ) then
    raise exception 'mindos_app has more access than it should. Drop it, then run this file again.';
  end if;
end
$$;

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  entry_date date not null,
  title text check (char_length(title) <= 200),
  content text not null check (char_length(content) between 1 and 50000),
  mood int check (mood between 1 and 10),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_journal_entries_user_date
  on public.journal_entries (user_id, entry_date desc, created_at desc);

create function public.set_journal_entry_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create trigger set_journal_entry_updated_at
  before update on public.journal_entries
  for each row execute function public.set_journal_entry_updated_at();

-- Row-level security. The app sets app.user_id inside each transaction. When it is unset, or left empty
-- by an earlier transaction on a pooled connection, the comparison is null and no row matches.
-- An owner without BYPASSRLS is held to the policies too. Account deletion still cascades.
alter table public.journal_entries enable row level security;
alter table public.journal_entries force row level security;

create policy journal_entries_select on public.journal_entries
  for select to mindos_app
  using (user_id = (select nullif(current_setting('app.user_id', true), '')::uuid));

create policy journal_entries_insert on public.journal_entries
  for insert to mindos_app
  with check (user_id = (select nullif(current_setting('app.user_id', true), '')::uuid));

create policy journal_entries_update on public.journal_entries
  for update to mindos_app
  using (user_id = (select nullif(current_setting('app.user_id', true), '')::uuid))
  with check (user_id = (select nullif(current_setting('app.user_id', true), '')::uuid));

create policy journal_entries_delete on public.journal_entries
  for delete to mindos_app
  using (user_id = (select nullif(current_setting('app.user_id', true), '')::uuid));

-- Only what the app uses. It cannot change an entry's owner, dates or id, and has no access to neon_auth.
revoke all on public.journal_entries from public;
grant usage on schema public to mindos_app;
grant select, delete on public.journal_entries to mindos_app;
grant insert (user_id, entry_date, title, content, mood, tags) on public.journal_entries to mindos_app;
grant update (title, content, mood, tags) on public.journal_entries to mindos_app;

commit;
