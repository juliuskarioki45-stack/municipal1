create or replace function public.guard_project_status_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status in ('Approved', 'Completed')
      and not public.has_permission('approve_projects') then
      raise exception 'Permission denied: project approval is required for this status';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
    and old.status in ('Approved', 'Completed')
    and old.status is distinct from new.status
    and not public.has_permission('approve_projects') then
    raise exception 'Permission denied: only an approver can change an approved or completed project';
  end if;

  if old.status is distinct from new.status
    and new.status in ('Approved', 'Completed')
    and not public.has_permission('approve_projects') then
    raise exception 'Permission denied: project approval is required for this status';
  end if;

  return new;
end;
$$;

create trigger guard_project_status_permissions
before insert or update of status on public.projects
for each row execute function public.guard_project_status_permissions();
