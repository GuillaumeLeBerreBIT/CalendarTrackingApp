-- One line per check, ending in t (pass) or f (fail).
create function u(n int) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-00000000000'||n)::uuid$$;
-- 1 admin, 2 member, 3 former member who had replied, 4 invited, 5 stranger, 6 former member who created an event
insert into profiles(user_id) select u(n) from generate_series(1,6) n;
insert into groups values (1),(2);
insert into profiles_groups(user_id,groups_id,role,invite_status) values
  (u(1),1,'admin','accepted'),(u(2),1,'member','accepted'),(u(4),1,'member','pending'),(u(5),2,'admin','accepted');
insert into events values (1,1,u(1),'group'),(2,1,u(2),'by member'),(3,1,u(6),'by former member'),(4,null,u(1),'personal');
insert into profiles_events values (u(3),1,'going'),(u(2),4,'going'),(u(3),4,'going'),(u(2),1,'pending');
insert into event_comments values (1,u(1),'c'),(3,u(1),'c'),(4,u(1),'c');
create function act(n int) returns void language sql as $$select set_config('app.uid',u(n)::text,false)$$;
create function try(q text) returns boolean language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n > 0;
exception when insufficient_privilege then return false;
  when unique_violation then return true; -- allowed, just already there
end $$;
grant execute on function u(int), act(int), try(text) to authenticated;
set role authenticated;
\o /dev/null
select act(1);
\o
select 'admin reads group comments', (select count(*) from event_comments) = 3;
select 'admin edits a member''s event', try('update events set event_title=''x'' where event_id=2');
select 'admin invites a member', try('insert into profiles_events values (u(2),2,''pending'')');
select 'admin cannot invite a stranger to a group event', not try('insert into profiles_events values (u(5),1,''pending'')');
select 'admin cannot invite a pending member', not try('insert into profiles_events values (u(4),1,''pending'')');
select 'organiser cannot invite a stranger to a personal event', not try('insert into profiles_events values (u(5),4,''pending'')');
select 'organiser cannot hand a reply to a stranger', not try('update profiles_events set user_id=u(5) where event_id=4 and user_id=u(2)');
select 'organiser adds themselves', try('insert into profiles_events values (u(1),4,''going'')');
\o /dev/null
select act(2);
\o
select 'member reads group and invited personal comments', (select count(*) from event_comments) = 3;
select 'member replies', try('update profiles_events set rsvp_status=''going'' where event_id=1 and user_id=u(2)');
select 'member edits own group event', try('update events set event_title=''y'' where event_id=2');
select 'member cannot edit another''s event', not try('update events set event_title=''z'' where event_id=1');
\o /dev/null
select act(3);
\o
select 'former member reads only the personal event''s comments', (select array_agg(event_id) from event_comments) = array[4];
select 'former member cannot comment', not try('insert into event_comments values (1,u(3),''x'')');
select 'former member can still remove their own reply', try('delete from profiles_events where event_id=1 and user_id=u(3)');
\o /dev/null
select act(6);
\o
select 'former member loses the group event they created', not can_access_event(3) and not can_manage_event(3);
select 'former member cannot delete it', not try('delete from events where event_id=3');
\o /dev/null
select act(5);
\o
select 'stranger sees nothing', (select count(*) from event_comments) = 0 and (select count(*) from events) = 0;
