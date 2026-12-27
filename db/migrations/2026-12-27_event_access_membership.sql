-- Event access follows current membership — 2026-12-27
--
-- 1. An event in a group is open to that group's accepted members only. Until now
--    a leftover reply (profiles_events row) or having created the event kept a former
--    member's access to its comments, reactions and wishlist.
-- 2. An organiser can only add people to an event who are in its group, or, for a
--    personal event, who share a group with them. The API checks this too
--    (invitableUserIds in utils/groupAccess.js); this covers direct database access.
--
-- Safe to apply before or after deploying the API change. Test it with
-- db/tests/run_event_access_test.sh (needs Docker).
--
-- =========================== FORWARD ===========================

begin;

create or replace function public.can_access_event(eid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.event_id = eid
      and case when e.groups_id is not null then public.is_group_member(e.groups_id)
          else e.created_by = auth.uid()
            or exists (select 1 from public.profiles_events pe
                       where pe.event_id = e.event_id and pe.user_id = auth.uid())
          end
  );
$$;

create or replace function public.can_manage_event(eid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.event_id = eid
      and case when e.groups_id is not null
          then public.is_group_admin(e.groups_id)
            or (e.created_by = auth.uid() and public.is_group_member(e.groups_id))
          else e.created_by = auth.uid()
          end
  );
$$;

create or replace function public.can_invite_to_event(eid bigint, invitee uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_manage_event(eid) and (
    invitee = auth.uid()
    or exists (
      select 1 from public.events e
        join public.profiles_groups theirs
          on theirs.user_id = invitee and theirs.invite_status = 'accepted'
      where e.event_id = eid
        and case when e.groups_id is not null then theirs.groups_id = e.groups_id
            else public.is_group_member(theirs.groups_id)
            end
    )
  );
$$;
revoke execute on function public.can_invite_to_event(bigint, uuid) from public, anon;
grant  execute on function public.can_invite_to_event(bigint, uuid) to authenticated;

alter policy "rsvps insert" on public.profiles_events
  with check (
    (user_id = auth.uid() and public.can_access_event(event_id))
    or public.can_invite_to_event(event_id, user_id)
  );
alter policy "rsvps update" on public.profiles_events
  with check (
    (user_id = auth.uid() and public.can_access_event(event_id))
    or public.can_invite_to_event(event_id, user_id)
  );

commit;

-- =========================== ROLLBACK ===========================
-- Re-run can_access_event and can_manage_event from 2026-11-02_access_rules.sql, then:
-- alter policy "rsvps insert" on public.profiles_events with check (
--   (user_id = auth.uid() and public.can_access_event(event_id)) or public.can_manage_event(event_id));
-- alter policy "rsvps update" on public.profiles_events with check (
--   (user_id = auth.uid() and public.can_access_event(event_id)) or public.can_manage_event(event_id));
-- drop function public.can_invite_to_event(bigint, uuid);
