-- Minimal stand-in for the tables 2026-11-02_access_rules.sql needs.
create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
grant usage on schema auth, public to authenticated; grant execute on function auth.uid() to authenticated;
create table profiles(user_id uuid primary key,username text,bio text,avatar_url text,created_at timestamp,updated_at timestamp,email text,email_digest_enabled boolean,city text,notification_prefs jsonb,has_completed_onboarding boolean,searchable boolean,total_xp int);
create table groups(groups_id int primary key);
create table profiles_groups(user_id uuid,groups_id int,role text,invite_status text,color text,primary key(user_id,groups_id));
create table events(event_id int primary key,groups_id int,created_by uuid,event_title text);
create table profiles_events(user_id uuid,event_id int,rsvp_status text,primary key(user_id,event_id));
create table event_comments(event_id int,user_id uuid,body text);
create table event_reactions(event_id int,user_id uuid,emoji text);
create table event_overrides(event_id int);
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table %I enable row level security', t);
    execute format('grant all on %I to authenticated', t);
  end loop;
end $$;
