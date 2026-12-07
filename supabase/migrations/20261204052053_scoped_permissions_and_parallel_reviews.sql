-- Keep the seven existing role names. Position-specific duties are granted as
-- scoped permissions so a Department Head or Site Inspector does not need a new
-- role with broader inherited access.
insert into public.permissions (name, description) values
  ('review_department_projects', 'Review projects assigned to the users department'),
  ('review_financial_projects', 'Review project funding and budget submissions'),
  ('submit_inspection_reports', 'Submit assigned site inspection reports'),
  ('submit_contractor_updates', 'Submit progress evidence for linked contracts'),
  ('view_external_project_dashboards', 'View installation-scoped external dashboards'),
  ('publish_public_projects', 'Publish approved project information to the public dashboard')
on conflict (name) do nothing;

-- Keep first-run project creation usable before a municipality has configured
-- its full department list. Administrators can rename or replace this later.
insert into public.departments (name, code, description)
select 'Municipal Administration', 'ADMIN', 'Initial department; configure departments for this municipality'
where not exists (select 1 from public.departments);

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.name = 'review_financial_projects'
where r.name in ('finance_officer', 'super_administrator')
on conflict do nothing;

create table public.user_permission_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  scope_department_id uuid references public.departments(id) on delete cascade,
  scope_project_id uuid references public.projects(id) on delete cascade,
  granted_by uuid not null references public.profiles(id),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (scope_department_id is null or scope_project_id is null)
);

create unique index user_permission_grants_global_unique
  on public.user_permission_grants(user_id, permission_id)
  where scope_department_id is null and scope_project_id is null;
create unique index user_permission_grants_department_unique
  on public.user_permission_grants(user_id, permission_id, scope_department_id)
  where scope_department_id is not null;
create unique index user_permission_grants_project_unique
  on public.user_permission_grants(user_id, permission_id, scope_project_id)
  where scope_project_id is not null;
create index user_permission_grants_user_idx
  on public.user_permission_grants(user_id, permission_id, expires_at);

alter table public.user_permission_grants enable row level security;
create policy "user_permission_grants_read_self_or_admin"
  on public.user_permission_grants for select to authenticated
  using ((select auth.uid()) = user_id or public.has_permission('manage_users'));
create policy "user_permission_grants_admin_write"
  on public.user_permission_grants for all to authenticated
  using (public.has_permission('manage_users'))
  with check (public.has_permission('manage_users'));

create or replace function public.has_permission(permission_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions permission on permission.id = rp.permission_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and p.active = true
      and permission.name = permission_name
  ) or exists (
    select 1
    from public.user_permission_grants grant_row
    join public.permissions permission on permission.id = grant_row.permission_id
    join public.profiles p on p.id = grant_row.user_id and p.active = true
    where grant_row.user_id = (select auth.uid())
      and permission.name = permission_name
      and grant_row.scope_department_id is null
      and grant_row.scope_project_id is null
      and (grant_row.expires_at is null or grant_row.expires_at > now())
  );
$$;

create or replace function public.has_project_permission(
  p_permission_name text,
  p_project_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions permission on permission.id = rp.permission_id
    join public.profiles profile on profile.id = ur.user_id and profile.active = true
    where ur.user_id = (select auth.uid())
      and permission.name = p_permission_name
  ) or exists (
    select 1
    from public.user_permission_grants grant_row
    join public.permissions permission on permission.id = grant_row.permission_id
    join public.profiles profile on profile.id = grant_row.user_id and profile.active = true
    join public.projects project on project.id = p_project_id
    where grant_row.user_id = (select auth.uid())
      and permission.name = p_permission_name
      and (grant_row.expires_at is null or grant_row.expires_at > now())
      and (
        (grant_row.scope_department_id is null and grant_row.scope_project_id is null)
        or grant_row.scope_project_id = project.id
        or grant_row.scope_department_id = project.department_id
      )
  );
$$;

create table public.project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  review_round integer not null check (review_round > 0),
  stage text not null check (stage in ('Department', 'Finance')),
  status text not null default 'Pending'
    check (status in ('Pending', 'Approved', 'Rejected', 'Returned')),
  comments text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, review_round, stage),
  check (
    (status = 'Pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'Pending' and reviewed_by is not null and reviewed_at is not null)
  )
);

create index project_reviews_pending_idx
  on public.project_reviews(stage, status, project_id, review_round);
create index project_reviews_project_round_idx
  on public.project_reviews(project_id, review_round desc);
alter table public.project_reviews enable row level security;
create policy "project_reviews_read_authenticated"
  on public.project_reviews for select to authenticated
  using (public.has_any_application_role());

drop policy if exists "projects_write" on public.projects;
create policy "projects_write" on public.projects
for all to authenticated
using (
  public.has_permission('manage_projects')
  or public.has_permission('approve_projects')
  or public.has_project_permission('manage_projects', id)
)
with check (
  public.has_permission('manage_projects')
  or public.has_permission('approve_projects')
  or public.has_project_permission('manage_projects', id)
);

create trigger project_reviews_audit
after insert or update on public.project_reviews
for each row execute function public.log_audit_change();

alter table public.projects drop constraint if exists projects_status_check;
alter table public.projects add constraint projects_status_check check (status in (
  'Draft','Submitted','Under Department Review','Under Financial Review',
  'Pending Final Approval','Returned for Corrections','Rejected','Approved',
  'Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed',
  -- Retained for rows created by earlier releases; new records use the lifecycle above.
  'Proposed','Pending Approval'
));
alter table public.projects alter column status set default 'Draft';

create or replace function public.guard_project_status_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('Draft', 'Proposed')
      or not public.has_project_permission('manage_projects', new.id) then
      raise exception 'Permission denied: new projects must begin as a draft';
    end if;
    return new;
  end if;

  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'Submitted'
    and old.status in ('Draft', 'Proposed', 'Returned for Corrections')
    and public.has_project_permission('manage_projects', new.id) then
    return new;
  end if;

  if new.status in ('Under Department Review', 'Under Financial Review', 'Pending Final Approval')
    and old.status in ('Submitted', 'Under Department Review', 'Under Financial Review')
    and (
      public.has_project_permission('review_department_projects', new.id)
      or public.has_project_permission('review_financial_projects', new.id)
      or public.has_permission('approve_projects')
    ) then
    return new;
  end if;

  if new.status in ('Returned for Corrections', 'Rejected')
    and old.status in ('Submitted','Under Department Review','Under Financial Review','Pending Final Approval')
    and (
      public.has_project_permission('review_department_projects', new.id)
      or public.has_project_permission('review_financial_projects', new.id)
      or public.has_permission('approve_projects')
    ) then
    return new;
  end if;

  if new.status = 'Approved'
    and old.status = 'Pending Final Approval'
    and public.has_permission('approve_projects') then
    return new;
  end if;

  if new.status = 'Planned'
    and old.status = 'Approved'
    and public.has_project_permission('manage_projects', new.id) then
    return new;
  end if;

  if new.status = 'Ongoing'
    and old.status in ('Approved','Planned','Delayed','Suspended')
    and public.has_project_permission('manage_projects', new.id) then
    return new;
  end if;

  if new.status in ('Delayed','Suspended')
    and old.status in ('Planned','Ongoing','Delayed')
    and (
      public.has_project_permission('manage_projects', new.id)
      or public.has_project_permission('manage_monitoring', new.id)
    ) then
    return new;
  end if;

  if new.status = 'Completed'
    and old.status in ('Ongoing','Delayed','Suspended')
    and (public.has_permission('approve_projects') or public.has_project_permission('manage_completion', new.id)) then
    return new;
  end if;

  if new.status = 'Under Evaluation'
    and old.status = 'Completed'
    and public.has_project_permission('manage_monitoring', new.id) then
    return new;
  end if;

  if new.status = 'Closed'
    and old.status = 'Under Evaluation'
    and public.has_permission('approve_projects') then
    return new;
  end if;

  if old.status = 'Rejected' and new.status = 'Draft'
    and public.has_permission('approve_projects') then
    return new;
  end if;

  -- Existing records may be edited without moving their legacy status. Any
  -- transition out of a legacy status must use the new workflow.
  raise exception 'Invalid or unauthorised project status transition: % to %', old.status, new.status;
end;
$$;

create or replace function public.submit_project_for_review(p_project_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_round integer;
  project_department uuid;
  current_status text;
begin
  if not public.has_project_permission('manage_projects', p_project_id) then
    raise exception 'Permission denied: project management permission is required';
  end if;

  select department_id, status into project_department, current_status
  from public.projects where id = p_project_id for update;
  if not found then raise exception 'Project not found'; end if;
  if project_department is null then raise exception 'Assign a department before submitting this project'; end if;
  if current_status not in ('Draft','Proposed','Returned for Corrections') then
    raise exception 'Project is not ready for submission';
  end if;

  select coalesce(max(review_round), 0) + 1 into current_round
  from public.project_reviews where project_id = p_project_id;

  insert into public.project_reviews(project_id, review_round, stage)
  values (p_project_id, current_round, 'Department'),
         (p_project_id, current_round, 'Finance');

  update public.projects set status = 'Submitted' where id = p_project_id;
  return current_round;
end;
$$;

create or replace function public.review_project_stage(
  p_project_id uuid,
  p_stage text,
  p_decision text,
  p_comments text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_round integer;
  required_permission text;
  remaining_department integer;
  remaining_finance integer;
  next_status text;
  review_id uuid;
  current_status text;
begin
  if p_stage not in ('Department','Finance') then raise exception 'Invalid review stage'; end if;
  if p_decision not in ('Approved','Rejected','Returned') then raise exception 'Invalid review decision'; end if;
  if p_decision in ('Rejected','Returned') and nullif(trim(p_comments), '') is null then
    raise exception 'Enter comments for a rejection or return';
  end if;

  required_permission := case p_stage when 'Department' then 'review_department_projects' else 'review_financial_projects' end;
  if not public.has_project_permission(required_permission, p_project_id) then
    raise exception 'Permission denied for this project review';
  end if;

  select max(review_round) into current_round
  from public.project_reviews where project_id = p_project_id;
  if current_round is null then raise exception 'This project has no active review round'; end if;

  select status into current_status from public.projects where id = p_project_id for update;
  if current_status not in ('Submitted','Under Department Review','Under Financial Review') then
    raise exception 'This project is no longer in the review workflow';
  end if;

  update public.project_reviews
  set status = p_decision,
      comments = nullif(trim(p_comments), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where project_id = p_project_id
    and review_round = current_round
    and stage = p_stage
    and status = 'Pending'
  returning id into review_id;
  if review_id is null then raise exception 'This review lane has already been actioned'; end if;

  insert into public.project_approvals(project_id, action, comments, rejection_reason, acted_by)
  values (
    p_project_id,
    p_decision,
    nullif(trim(p_comments), ''),
    case when p_decision = 'Rejected' then nullif(trim(p_comments), '') else null end,
    auth.uid()
  );

  if p_decision = 'Rejected' then
    next_status := 'Rejected';
  elsif p_decision = 'Returned' then
    next_status := 'Returned for Corrections';
  else
    select
      count(*) filter (where stage = 'Department' and status = 'Pending'),
      count(*) filter (where stage = 'Finance' and status = 'Pending')
    into remaining_department, remaining_finance
    from public.project_reviews
    where project_id = p_project_id and review_round = current_round;

    next_status := case
      when remaining_department > 0 and remaining_finance > 0 then 'Submitted'
      when remaining_department > 0 then 'Under Department Review'
      when remaining_finance > 0 then 'Under Financial Review'
      else 'Pending Final Approval'
    end;
  end if;

  if p_decision in ('Rejected','Returned') then
    update public.project_reviews
    set status = 'Returned',
        comments = 'Closed because the other review lane ' || lower(p_decision) || ' this project.',
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where project_id = p_project_id
      and review_round = current_round
      and stage <> p_stage
      and status = 'Pending';
  end if;

  update public.projects set status = next_status where id = p_project_id;
  return current_round;
end;
$$;

create or replace function public.submit_project_approval(
  p_project_id uuid,
  p_action text,
  p_comments text default null,
  p_rejection_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare approval_id uuid;
begin
  if not public.has_permission('approve_projects') then raise exception 'Permission denied'; end if;
  if p_action not in ('Approved','Rejected','Returned') then raise exception 'Invalid final decision'; end if;
  if p_action in ('Rejected','Returned') and nullif(trim(coalesce(p_rejection_reason,p_comments)), '') is null then
    raise exception 'Enter written comments for a rejection or return';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and status = 'Pending Final Approval'
    for update
  ) then raise exception 'Both review lanes must approve before final approval'; end if;

  insert into public.project_approvals(project_id, action, comments, rejection_reason, acted_by)
  values (
    p_project_id,
    p_action,
    nullif(trim(p_comments), ''),
    case when p_action in ('Rejected','Returned') then nullif(trim(coalesce(p_rejection_reason,p_comments)), '') else null end,
    auth.uid()
  ) returning id into approval_id;

  update public.projects set status = case p_action
    when 'Approved' then 'Approved'
    when 'Rejected' then 'Rejected'
    else 'Returned for Corrections'
  end where id = p_project_id;
  return approval_id;
end;
$$;

create or replace function public.notify_project_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reviewer_id uuid;
  notification_title text;
  notification_message text;
begin
  if tg_op = 'UPDATE' and old.status is distinct from new.status and new.status = 'Submitted' then
    notification_title := 'Project review required';
    notification_message := format('%s (%s) is ready for parallel department and finance review.', new.name, new.project_reference);

    for reviewer_id in
      select distinct reviewer.user_id from (
        select ur.user_id
        from public.user_roles ur
        join public.role_permissions rp on rp.role_id = ur.role_id
        join public.permissions permission on permission.id = rp.permission_id
        join public.profiles profile on profile.id = ur.user_id and profile.active
        where permission.name = 'review_financial_projects'
        union
        select grant_row.user_id
        from public.user_permission_grants grant_row
        join public.permissions permission on permission.id = grant_row.permission_id
        join public.profiles profile on profile.id = grant_row.user_id and profile.active
        where permission.name = 'review_department_projects'
          and (grant_row.scope_department_id is null or grant_row.scope_department_id = new.department_id)
          and (grant_row.scope_project_id is null or grant_row.scope_project_id = new.id)
          and (grant_row.expires_at is null or grant_row.expires_at > now())
      ) reviewer
      where reviewer.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
    loop
      insert into public.notifications(user_id, title, message, link, category)
      values (reviewer_id, notification_title, notification_message, '/projects', 'Primary');
    end loop;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status
    and new.project_manager_id is not null
    and new.project_manager_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
    notification_title := case new.status
      when 'Approved' then 'Project approved'
      when 'Rejected' then 'Project rejected'
      when 'Returned for Corrections' then 'Project returned for corrections'
      when 'Pending Final Approval' then 'Final project approval required'
      else 'Project status updated'
    end;
    notification_message := format('%s (%s) is now %s.', new.name, new.project_reference, lower(new.status));
    insert into public.notifications(user_id, title, message, link, category)
    values(new.project_manager_id, notification_title, notification_message, '/projects', 'Primary');
  end if;
  return new;
end;
$$;

revoke execute on function public.has_project_permission(text, uuid) from public, anon;
grant execute on function public.has_project_permission(text, uuid) to authenticated;
revoke execute on function public.submit_project_for_review(uuid) from public, anon;
grant execute on function public.submit_project_for_review(uuid) to authenticated;
revoke execute on function public.review_project_stage(uuid, text, text, text) from public, anon;
grant execute on function public.review_project_stage(uuid, text, text, text) to authenticated;
revoke execute on function public.notify_project_lifecycle() from public, anon, authenticated;
revoke execute on function public.guard_project_status_permissions() from public, anon, authenticated;
revoke execute on function public.submit_project_approval(uuid, text, text, text) from public, anon;
grant execute on function public.submit_project_approval(uuid, text, text, text) to authenticated;
