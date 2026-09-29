-- Run once in the Supabase SQL Editor (after 001) on databases created from an older schema.sql.
-- schema.sql already includes this change for fresh setups.

-- Sessions are saved the moment they finish; difficulty and focus ratings are added afterwards,
-- and stay NULL if the user skips them. The 1-10 check constraints still apply to non-null values.
alter table focus_sessions alter column perceived_difficulty drop not null;
alter table focus_sessions alter column perceived_focus drop not null;
