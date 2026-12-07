insert into public.permissions(name,description) values
  ('publish_public_projects','Publish approved project summaries')
on conflict(name) do nothing;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.name in ('municipality_administrator','super_administrator') and p.name='publish_public_projects'
on conflict do nothing;

-- Enforce the opt-in publication boundary at the database boundary.
create or replace function public.guard_project_publication()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if new.is_public and new.status not in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed') then
    raise exception 'Only approved projects can be published';
  end if;
  if (new.is_public is distinct from old.is_public or new.public_summary is distinct from old.public_summary)
    and not (public.has_project_permission('publish_public_projects',old.id) or public.has_permission('manage_settings')) then
    raise exception 'Permission denied to change public project information';
  end if;
  if new.is_public is distinct from old.is_public or new.public_summary is distinct from old.public_summary then new.public_updated_at=now(); end if;
  return new;
end;
$$;
create trigger projects_publication_guard before update of is_public,public_summary,status on public.projects
for each row execute function public.guard_project_publication();
revoke execute on function public.guard_project_publication() from public,anon,authenticated;

-- Reserve pending payment requests and prevent expenditure from exceeding an
-- approved budget. Payment recording also creates its linked expenditure.
alter table public.expenditures add column payment_request_id uuid unique references public.payment_requests(id);
create or replace function public.guard_expenditure_budget()
returns trigger language plpgsql security definer set search_path=public
as $$
declare approved_amount numeric; used_amount numeric; reserved_amount numeric;
begin
  if new.budget_id is null then raise exception 'An approved project budget must be selected'; end if;
  select b.approved_amount into approved_amount from public.project_budgets b
  where b.id=new.budget_id and b.project_id=new.project_id and b.status='Approved' for update;
  if approved_amount is null then raise exception 'Selected budget is not approved for this project'; end if;
  select coalesce(sum(amount),0) into used_amount from public.expenditures
  where budget_id=new.budget_id and (tg_op='INSERT' or id<>new.id);
  select coalesce(sum(amount),0) into reserved_amount from public.payment_requests
  where budget_id=new.budget_id and status in ('Submitted','Finance Reviewed','Approved')
    and (new.payment_request_id is null or id<>new.payment_request_id);
  if used_amount+reserved_amount+new.amount>approved_amount then
    raise exception 'Expenditure exceeds remaining approved budget';
  end if;
  return new;
end;
$$;
create trigger expenditures_budget_guard before insert or update on public.expenditures
for each row execute function public.guard_expenditure_budget();
revoke execute on function public.guard_expenditure_budget() from public,anon,authenticated;

create or replace function public.approve_payment_request(p_request_id uuid,p_action text,p_comments text default null)
returns boolean language plpgsql security definer set search_path=public
as $$
declare request_row public.payment_requests%rowtype; remaining numeric;
begin
  if not public.has_permission('approve_payments') then raise exception 'Payment approval permission required'; end if;
  if p_action not in ('Approved','Rejected') then raise exception 'Invalid payment decision'; end if;
  if p_action='Rejected' and nullif(trim(p_comments),'') is null then raise exception 'Enter the reason for rejection'; end if;
  select * into request_row from public.payment_requests where id=p_request_id and status='Finance Reviewed' for update;
  if not found then raise exception 'Finance-reviewed payment request not found'; end if;
  if request_row.requested_by=auth.uid() then raise exception 'The requester cannot approve their own payment request'; end if;
  if p_action='Approved' then
    perform 1 from public.project_budgets where id=request_row.budget_id for update;
    select b.approved_amount
      - coalesce((select sum(e.amount) from public.expenditures e where e.project_id=request_row.project_id and e.budget_id=request_row.budget_id),0)
      - coalesce((select sum(other.amount) from public.payment_requests other where other.budget_id=request_row.budget_id and other.id<>request_row.id and other.status in ('Submitted','Finance Reviewed','Approved')),0)
    into remaining from public.project_budgets b where b.id=request_row.budget_id and b.project_id=request_row.project_id and b.status='Approved';
    if remaining is null then raise exception 'An approved project budget is required'; end if;
    if request_row.amount>remaining then raise exception 'Payment request exceeds the remaining approved budget'; end if;
  end if;
  update public.payment_requests set status=p_action,approved_by=auth.uid(),approved_at=now(),approval_comments=nullif(trim(p_comments),''),rejection_reason=case when p_action='Rejected' then nullif(trim(p_comments),'') else null end where id=p_request_id;
  return true;
end;
$$;

create or replace function public.record_approved_payment(p_request_id uuid,p_payment_reference text,p_payment_date date)
returns uuid language plpgsql security definer set search_path=public
as $$
declare request_row public.payment_requests%rowtype; budget_year text; new_payment uuid; new_expenditure uuid;
begin
  if not public.has_permission('manage_payment_requests') then raise exception 'Finance permission required'; end if;
  select * into request_row from public.payment_requests where id=p_request_id and status='Approved' for update;
  if not found then raise exception 'Only approved requests can be recorded'; end if;
  select financial_year into budget_year from public.project_budgets where id=request_row.budget_id and project_id=request_row.project_id and status='Approved';
  if budget_year is null then raise exception 'Approved budget not found'; end if;
  insert into public.payments(project_id,contractor_id,supplier_id,payment_date,description,amount,payment_reference,created_by)
    values(request_row.project_id,request_row.contractor_id,request_row.supplier_id,p_payment_date,request_row.description,request_row.amount,p_payment_reference,auth.uid()) returning id into new_payment;
  insert into public.expenditures(project_id,budget_id,payment_request_id,expenditure_date,description,amount,financial_year,category,reference,created_by)
    values(request_row.project_id,request_row.budget_id,request_row.id,p_payment_date,request_row.description,request_row.amount,budget_year,'Payment',p_payment_reference,auth.uid()) returning id into new_expenditure;
  update public.payments set expenditure_id=new_expenditure where id=new_payment;
  update public.payment_requests set status='Recorded',payment_id=new_payment,recorded_at=now() where id=p_request_id;
  return new_payment;
end;
$$;

-- Completion requests require verified milestones, a reviewed final visit, and
-- a reconciliation to the recorded expenditure total.
drop policy if exists "project_completions_write" on public.project_completions;
create policy "project_completions_insert_draft" on public.project_completions for insert to authenticated
with check (public.has_permission('manage_completion') and requested_by=(select auth.uid()) and status='Draft');
create policy "project_completions_update_draft" on public.project_completions for update to authenticated
using (public.has_permission('manage_completion') and requested_by=(select auth.uid()) and status in ('Draft','Rejected'))
with check (public.has_permission('manage_completion') and requested_by=(select auth.uid()) and status in ('Draft','Rejected'));

create or replace function public.submit_project_completion(p_completion_id uuid)
returns boolean language plpgsql security definer set search_path=public
as $$
declare completion_row public.project_completions%rowtype; actual_expenditure numeric;
begin
  if not public.has_permission('manage_completion') then raise exception 'Completion permission required'; end if;
  select * into completion_row from public.project_completions where id=p_completion_id and requested_by=auth.uid() and status in ('Draft','Rejected') for update;
  if not found then raise exception 'Completion draft not found'; end if;
  if exists(select 1 from public.project_milestones where project_id=completion_row.project_id and status not in ('Achieved','Cancelled')) then raise exception 'All active milestones must be achieved before completion'; end if;
  if completion_row.final_inspection_id is null or not exists(select 1 from public.site_visits where id=completion_row.final_inspection_id and project_id=completion_row.project_id and status='Reviewed') then raise exception 'A reviewed final site inspection is required'; end if;
  select coalesce(sum(amount),0) into actual_expenditure from public.expenditures where project_id=completion_row.project_id;
  if completion_row.final_expenditure is null or abs(completion_row.final_expenditure-actual_expenditure)>0.01 then raise exception 'Final expenditure must reconcile with recorded expenditure'; end if;
  update public.project_completions set status='Submitted' where id=p_completion_id;
  return true;
end;
$$;

create or replace function public.decide_project_completion(p_completion_id uuid,p_action text,p_comments text default null)
returns boolean language plpgsql security definer set search_path=public
as $$
declare completion_row public.project_completions%rowtype;
begin
  if not public.has_permission('approve_projects') then raise exception 'Final project approval permission required'; end if;
  if p_action not in ('Approved','Rejected') then raise exception 'Invalid completion decision'; end if;
  if p_action='Rejected' and nullif(trim(p_comments),'') is null then raise exception 'Enter the completion rejection reason'; end if;
  select * into completion_row from public.project_completions where id=p_completion_id and status='Submitted' for update;
  if not found then raise exception 'Submitted completion request not found'; end if;
  if completion_row.requested_by=auth.uid() then raise exception 'The completion requester cannot approve their own completion'; end if;
  update public.project_completions set status=p_action,approved_by=case when p_action='Approved' then auth.uid() else null end,approved_at=case when p_action='Approved' then now() else null end,rejection_reason=case when p_action='Rejected' then nullif(trim(p_comments),'') else null end where id=p_completion_id;
  if p_action='Approved' then update public.projects set status='Completed',actual_completion_date=current_date where id=completion_row.project_id; end if;
  return true;
end;
$$;

drop policy if exists "project_handovers_write" on public.project_handovers;
create policy "handover_requires_approved_completion" on public.project_handovers
for all to authenticated using (public.has_permission('manage_completion') or public.has_permission('approve_projects'))
with check (
  (public.has_permission('manage_completion') or public.has_permission('approve_projects'))
  and exists(select 1 from public.project_completions c where c.id=completion_id and c.project_id=project_id and c.status='Approved')
);

revoke execute on function public.submit_project_completion(uuid) from public,anon;
grant execute on function public.submit_project_completion(uuid) to authenticated;
revoke execute on function public.decide_project_completion(uuid,text,text) from public,anon;
grant execute on function public.decide_project_completion(uuid,text,text) to authenticated;
revoke execute on function public.approve_payment_request(uuid,text,text) from public,anon;
grant execute on function public.approve_payment_request(uuid,text,text) to authenticated;
revoke execute on function public.record_approved_payment(uuid,text,date) from public,anon;
grant execute on function public.record_approved_payment(uuid,text,date) to authenticated;
