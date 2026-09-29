-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 0. Users (Public Profile Data)
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Trigger to automatically create a user profile when a new user signs up in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, email, full_name, avatar_url)
  values (
    new.id, 
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

-- Trigger the function every time a user is created
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Enable RLS on users table
alter table users enable row level security;

create policy "Users can view their own profile"
  on users for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on users for update
  using (auth.uid() = id);

-- 1. Daily Check-ins
create table daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  mood int not null check (mood >= 1 and mood <= 10),
  stress int not null check (stress >= 1 and stress <= 10),
  energy int not null check (energy >= 1 and energy <= 10),
  sleep_hours numeric not null check (sleep_hours >= 0),
  anxiety int check (anxiety >= 1 and anxiety <= 10),
  tags text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, date)
);

-- 2. Journal Entries
create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  title text,
  content text not null,
  mood int check (mood >= 1 and mood <= 10),
  tags text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. Tasks
create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text default 'general',
  priority int default 2 check (priority >= 1 and priority <= 3),
  due_date date,
  estimated_minutes int,
  status text default 'todo' check (status in ('todo', 'doing', 'done')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 4. Focus Sessions
create table focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  planned_minutes int not null,
  actual_minutes int not null,
  distraction_count int default 0,
  -- nullable: rated after the session ends, NULL if the user skips the rating
  perceived_difficulty int check (perceived_difficulty >= 1 and perceived_difficulty <= 10),
  perceived_focus int check (perceived_focus >= 1 and perceived_focus <= 10),
  break_count int default 0,
  notes text,
  created_at timestamptz default now()
);

-- 5. Computed Daily Metrics
create table computed_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  total_focus_minutes int default 0,
  avg_difficulty numeric default 0,
  avg_focus numeric default 0,
  total_distractions int default 0,
  load_score int default 0 check (load_score >= 0 and load_score <= 100),
  explanation text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, date)
);

-- RLS Policies

-- Enable RLS
alter table daily_checkins enable row level security;
alter table journal_entries enable row level security;
alter table tasks enable row level security;
alter table focus_sessions enable row level security;
alter table computed_daily_metrics enable row level security;

-- Policies for daily_checkins
create policy "Users can view their own checkins"
  on daily_checkins for select
  using (auth.uid() = user_id);

create policy "Users can insert their own checkins"
  on daily_checkins for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own checkins"
  on daily_checkins for update
  using (auth.uid() = user_id);

create policy "Users can delete their own checkins"
  on daily_checkins for delete
  using (auth.uid() = user_id);

-- Policies for journal_entries
create policy "Users can view their own journal entries"
  on journal_entries for select
  using (auth.uid() = user_id);

create policy "Users can insert their own journal entries"
  on journal_entries for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own journal entries"
  on journal_entries for update
  using (auth.uid() = user_id);

create policy "Users can delete their own journal entries"
  on journal_entries for delete
  using (auth.uid() = user_id);

-- Policies for tasks
create policy "Users can view their own tasks"
  on tasks for select
  using (auth.uid() = user_id);

create policy "Users can insert their own tasks"
  on tasks for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own tasks"
  on tasks for update
  using (auth.uid() = user_id);

create policy "Users can delete their own tasks"
  on tasks for delete
  using (auth.uid() = user_id);

-- Policies for focus_sessions
create policy "Users can view their own focus sessions"
  on focus_sessions for select
  using (auth.uid() = user_id);

create policy "Users can insert their own focus sessions"
  on focus_sessions for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own focus sessions"
  on focus_sessions for update
  using (auth.uid() = user_id);

create policy "Users can delete their own focus sessions"
  on focus_sessions for delete
  using (auth.uid() = user_id);

-- Policies for computed_daily_metrics
create policy "Users can view their own metrics"
  on computed_daily_metrics for select
  using (auth.uid() = user_id);

create policy "Users can insert their own metrics"
  on computed_daily_metrics for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own metrics"
  on computed_daily_metrics for update
  using (auth.uid() = user_id);

create policy "Users can delete their own metrics"
  on computed_daily_metrics for delete
  using (auth.uid() = user_id);

-- Indexes
create index idx_checkins_user_date on daily_checkins(user_id, date);
create index idx_journal_user_date on journal_entries(user_id, entry_date);
create index idx_tasks_user on tasks(user_id);
create index idx_focus_user_start on focus_sessions(user_id, start_time);
create index idx_metrics_user_date on computed_daily_metrics(user_id, date);

-- Updated_at Trigger Function
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

-- Triggers
create trigger update_daily_checkins_updated_at
before update on daily_checkins
for each row execute procedure update_updated_at_column();

create trigger update_journal_entries_updated_at
before update on journal_entries
for each row execute procedure update_updated_at_column();

create trigger update_tasks_updated_at
before update on tasks
for each row execute procedure update_updated_at_column();

create trigger update_computed_daily_metrics_updated_at
before update on computed_daily_metrics
for each row execute procedure update_updated_at_column();
