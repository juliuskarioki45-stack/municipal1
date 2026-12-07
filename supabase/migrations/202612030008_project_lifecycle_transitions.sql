-- Enforce the project lifecycle in the database while allowing assigned roles
-- to perform the work their permissions describe.
create or replace function public.guard_project_status_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('Proposed', 'Pending Approval') then
      raise exception 'Invalid initial project status: projects must be proposed or submitted for approval';
    end if;

    if not public.has_permission('manage_projects') then
      raise exception 'Permission denied: project management permission is required to create or submit a project';
    end if;
    return new;
  end if;

  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'Approved' then
    if old.status <> 'Pending Approval'
      or not public.has_permission('approve_projects') then
      raise exception 'Permission denied: only an approver can approve a project awaiting approval';
    end if;
    return new;
  end if;

  if new.status = 'Proposed' then
    if old.status <> 'Pending Approval'
      or not public.has_permission('approve_projects') then
      raise exception 'Permission denied: only an approver can return a project to Proposed';
    end if;
    return new;
  end if;

  if new.status = 'Ongoing' then
    if old.status not in ('Approved', 'Delayed')
      or not public.has_permission('manage_projects') then
      raise exception 'Permission denied: project management permission is required to start or resume implementation';
    end if;
    return new;
  end if;

  if new.status = 'Delayed' then
    if old.status not in ('Approved', 'Ongoing')
      or (not public.has_permission('manage_projects')
        and not public.has_permission('manage_monitoring')) then
      raise exception 'Permission denied: project or monitoring permission is required to record a delay';
    end if;
    return new;
  end if;

  if new.status = 'Completed' then
    if old.status not in ('Ongoing', 'Delayed')
      or not public.has_permission('approve_projects') then
      raise exception 'Permission denied: an approver must approve completion after implementation';
    end if;
    return new;
  end if;

  if new.status = 'Pending Approval' then
    if old.status <> 'Proposed'
      or not public.has_permission('manage_projects') then
      raise exception 'Permission denied: project management permission is required to submit a proposal';
    end if;
    return new;
  end if;

  raise exception 'Invalid project status transition from % to %', old.status, new.status;
end;
$$;
