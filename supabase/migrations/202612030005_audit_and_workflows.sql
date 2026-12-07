create or replace function public.write_audit_log(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_old_values jsonb default null,
  p_new_values jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (
    user_id,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values
  ) values (
    auth.uid(),
    p_action,
    p_entity_type,
    p_entity_id,
    p_old_values,
    p_new_values
  );
end;
$$;

create or replace function public.log_audit_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  action_name text;
  record_id uuid;
begin
  if tg_op = 'DELETE' then
    record_id := old.id;
  else
    record_id := new.id;
  end if;

  action_name := case tg_op
    when 'INSERT' then 'CREATE'
    when 'UPDATE' then 'UPDATE'
    when 'DELETE' then 'DELETE'
  end;

  perform public.write_audit_log(
    action_name,
    tg_table_name,
    record_id,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger projects_audit
after insert or update or delete on public.projects
for each row execute function public.log_audit_change();

create trigger project_budgets_audit
after insert or update or delete on public.project_budgets
for each row execute function public.log_audit_change();

create trigger expenditures_audit
after insert or update or delete on public.expenditures
for each row execute function public.log_audit_change();

create trigger payments_audit
after insert or update or delete on public.payments
for each row execute function public.log_audit_change();

create trigger contracts_audit
after insert or update or delete on public.contracts
for each row execute function public.log_audit_change();

create trigger project_completions_audit
after insert or update or delete on public.project_completions
for each row execute function public.log_audit_change();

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
declare
  approval_id uuid;
begin
  if not public.has_permission('approve_projects') then
    raise exception 'Permission denied';
  end if;

  if p_action not in ('Approved', 'Rejected', 'Returned') then
    raise exception 'Invalid project approval action';
  end if;

  insert into public.project_approvals (
    project_id,
    action,
    comments,
    rejection_reason,
    acted_by
  ) values (
    p_project_id,
    p_action,
    p_comments,
    p_rejection_reason,
    auth.uid()
  )
  returning id into approval_id;

  update public.projects
  set status = case p_action
    when 'Approved' then 'Approved'
    when 'Rejected' then 'Proposed'
    else 'Pending Approval'
  end
  where id = p_project_id;

  return approval_id;
end;
$$;

create or replace function public.approve_project_budget(
  p_budget_id uuid,
  p_action text,
  p_rejection_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission('approve_budgets') then
    raise exception 'Permission denied';
  end if;

  if p_action not in ('Approved', 'Rejected') then
    raise exception 'Invalid budget approval action';
  end if;

  update public.project_budgets
  set status = p_action,
      approved_by = case when p_action = 'Approved' then auth.uid() else null end,
      approved_at = case when p_action = 'Approved' then now() else null end,
      approved_amount = case when p_action = 'Approved' then original_amount else 0 end,
      rejection_reason = case when p_action = 'Rejected' then p_rejection_reason else null end
  where id = p_budget_id;

  if p_action = 'Approved' then
    update public.projects p
    set approved_budget = pb.approved_amount
    from public.project_budgets pb
    where pb.id = p_budget_id and p.id = pb.project_id;
  end if;

  return found;
end;
$$;

create or replace function public.assign_user_role(
  p_user_id uuid,
  p_role_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  role_record uuid;
  assignment_id uuid;
begin
  if not public.has_permission('manage_users') then
    raise exception 'Permission denied';
  end if;

  select id into role_record
  from public.roles
  where name = p_role_name;

  if role_record is null then
    raise exception 'Role not found';
  end if;

  insert into public.user_roles (user_id, role_id, assigned_by)
  values (p_user_id, role_record, auth.uid())
  on conflict (user_id, role_id) do update
  set assigned_by = excluded.assigned_by
  returning id into assignment_id;

  return assignment_id;
end;
$$;
