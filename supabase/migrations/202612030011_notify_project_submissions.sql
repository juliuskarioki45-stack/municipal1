-- A project is often created as Proposed and submitted later. Notify approvers
-- on either path so the inbox reflects the real approval workflow.
create or replace function public.notify_project_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  notification_title text;
  notification_message text;
begin
  if (tg_op = 'INSERT' and new.status = 'Pending Approval')
    or (tg_op = 'UPDATE' and old.status is distinct from new.status and new.status = 'Pending Approval') then
    insert into public.notifications (user_id, title, message, link, category)
    select distinct ur.user_id,
      'Project needs review',
      format('%s (%s) was submitted for approval.', new.name, new.project_reference),
      '/projects',
      'Primary'
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions permission on permission.id = rp.permission_id
    join public.profiles profile on profile.id = ur.user_id and profile.active
    where permission.name = 'approve_projects'
      and ur.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid);
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    notification_title := case new.status
      when 'Approved' then 'Project approved'
      when 'Proposed' then 'Project returned for revision'
      when 'Ongoing' then 'Project implementation started'
      when 'Delayed' then 'Project marked delayed'
      when 'Completed' then 'Project completed'
      else 'Project status updated'
    end;
    notification_message := format('%s (%s) is now %s.', new.name, new.project_reference, lower(new.status));

    if new.project_manager_id is not null
      and new.project_manager_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.notifications (user_id, title, message, link, category)
      values (new.project_manager_id, notification_title, notification_message, '/projects', 'Primary');
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.notify_project_lifecycle()
  from public, anon, authenticated;
