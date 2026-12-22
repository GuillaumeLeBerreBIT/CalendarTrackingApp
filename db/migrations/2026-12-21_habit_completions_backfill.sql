-- Habit backfill: a completion logged for a past day (tap on the heatmap) is
-- flagged so group challenges, pacts and XP only ever count days logged on the day.
alter table public.habit_completions
  add column if not exists is_backfill boolean not null default false;

comment on column public.habit_completions.is_backfill is
  'true = logged afterwards for a past day; counts for streak/heatmap only, never for challenges, pacts or XP';
