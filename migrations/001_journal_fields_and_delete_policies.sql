-- Run once in the Supabase SQL Editor on databases created from an older schema.sql.
-- schema.sql already includes these changes for fresh setups.

-- Journal entries gain the title and mood fields the UI already collects
alter table journal_entries add column if not exists title text;
alter table journal_entries add column if not exists mood int check (mood >= 1 and mood <= 10);

-- Let users delete their own focus sessions and metrics ("delete my data" in Settings)
drop policy if exists "Users can delete their own focus sessions" on focus_sessions;
create policy "Users can delete their own focus sessions"
  on focus_sessions for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own metrics" on computed_daily_metrics;
create policy "Users can delete their own metrics"
  on computed_daily_metrics for delete
  using (auth.uid() = user_id);
