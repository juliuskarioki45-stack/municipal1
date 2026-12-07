-- Payment requests keep preparation, review, approval, and actual recording
-- distinct. No function below transfers money or connects to a bank.
insert into public.permissions (name, description) values
  ('manage_payment_requests', 'Prepare and record payment requests'),
  ('approve_payments', 'Give final approval to payment requests'),
  ('publish_public_projects', 'Publish approved project summaries')
on conflict (name) do nothing;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r cross join public.permissions p
where (r.name = 'finance_officer' and p.name = 'manage_payment_requests')
   or (r.name = 'super_administrator' and p.name = 'manage_payment_requests')
   or (r.name in ('municipality_administrator','super_administrator') and p.name = 'approve_payments')
on conflict do nothing;

alter table public.project_progress_updates
  add column status text not null default 'Submitted' check (status in ('Submitted','Approved','Returned')),
  add column reviewed_by uuid references public.profiles(id),
  add column reviewed_at timestamptz,
  add column review_comments text;
drop policy if exists "project_progress_write" on public.project_progress_updates;
create policy "project_progress_insert" on public.project_progress_updates
for insert to authenticated with check (public.has_permission('manage_projects') and created_by = (select auth.uid()));

create or replace function public.review_project_progress(p_update_id uuid,p_decision text,p_comments text default null)
returns boolean language plpgsql security definer set search_path = public
as $$
declare target_project uuid;
begin
  if p_decision not in ('Approved','Returned') then raise exception 'Decision must be Approved or Returned'; end if;
  if p_decision = 'Returned' and nullif(trim(p_comments),'') is null then raise exception 'Comments are required when returning progress'; end if;
  select project_id into target_project from public.project_progress_updates where id=p_update_id and status='Submitted' for update;
  if target_project is null then raise exception 'Progress submission not found or already reviewed'; end if;
  if not (public.has_project_permission('review_department_projects',target_project) or public.has_project_permission('approve_projects',target_project) or public.has_project_permission('manage_monitoring',target_project)) then raise exception 'Permission denied to review this progress submission'; end if;
  update public.project_progress_updates set status=p_decision,review_comments=nullif(trim(p_comments),''),reviewed_by=auth.uid(),reviewed_at=now() where id=p_update_id;
  return true;
end;
$$;

drop policy if exists "project_budgets_write" on public.project_budgets;
create policy "project_budgets_insert_draft" on public.project_budgets for insert to authenticated
with check (public.has_permission('manage_budgets') and status='Draft' and submitted_by=(select auth.uid()));
create policy "project_budgets_update_draft" on public.project_budgets for update to authenticated
using (public.has_permission('manage_budgets') and submitted_by=(select auth.uid()) and status in ('Draft','Rejected'))
with check (public.has_permission('manage_budgets') and submitted_by=(select auth.uid()) and status in ('Draft','Rejected'));

create or replace function public.submit_project_budget(p_budget_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$ begin
  if not public.has_permission('manage_budgets') then raise exception 'Permission denied'; end if;
  update public.project_budgets set status='Submitted',submitted_by=auth.uid(),rejection_reason=null where id=p_budget_id and submitted_by=auth.uid() and status in ('Draft','Rejected');
  if not found then raise exception 'Budget draft not found or cannot be submitted'; end if;
  return true;
end; $$;

create or replace function public.approve_project_budget(p_budget_id uuid,p_action text,p_rejection_reason text default null)
returns boolean language plpgsql security definer set search_path = public
as $$
declare budget_row public.project_budgets%rowtype;
begin
  if not public.has_permission('approve_budgets') then raise exception 'Permission denied'; end if;
  if p_action not in ('Approved','Rejected') then raise exception 'Invalid budget decision'; end if;
  select * into budget_row from public.project_budgets where id=p_budget_id and status='Submitted' for update;
  if not found then raise exception 'Submitted budget not found'; end if;
  if budget_row.submitted_by=auth.uid() then raise exception 'The budget requester cannot approve their own budget'; end if;
  update public.project_budgets set status=p_action,approved_by=case when p_action='Approved' then auth.uid() else null end,approved_at=case when p_action='Approved' then now() else null end,approved_amount=case when p_action='Approved' then original_amount else 0 end,rejection_reason=case when p_action='Rejected' then nullif(trim(p_rejection_reason),'') else null end where id=p_budget_id;
  update public.projects set approved_budget=(select coalesce(sum(approved_amount),0) from public.project_budgets where project_id=budget_row.project_id and status='Approved') where id=budget_row.project_id;
  return true;
end; $$;

create table public.payment_requests (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
  budget_id uuid not null references public.project_budgets(id), request_number text not null unique, invoice_reference text,
  description text not null, amount numeric(14,2) not null check (amount>0), supplier_id uuid references public.suppliers(id), contractor_id uuid references public.contractors(id),
  requested_by uuid not null references public.profiles(id), status text not null default 'Submitted' check (status in ('Submitted','Finance Reviewed','Approved','Rejected','Recorded')),
  finance_reviewed_by uuid references public.profiles(id), finance_reviewed_at timestamptz, finance_comments text,
  approved_by uuid references public.profiles(id), approved_at timestamptz, approval_comments text, rejection_reason text,
  payment_id uuid references public.payments(id), recorded_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (supplier_id is null or contractor_id is null), check (status <> 'Recorded' or (payment_id is not null and recorded_at is not null))
);
create index payment_requests_project_status_idx on public.payment_requests(project_id,status,created_at desc);
alter table public.payment_requests enable row level security;
create policy "payment_requests_read_roles" on public.payment_requests for select to authenticated using (public.has_any_application_role());
create policy "payment_requests_insert_finance" on public.payment_requests for insert to authenticated with check (public.has_permission('manage_payment_requests') and requested_by=(select auth.uid()));
create trigger payment_requests_audit after insert or update on public.payment_requests for each row execute function public.log_audit_change();
create trigger payment_requests_updated_at before update on public.payment_requests for each row execute function public.set_updated_at();

create or replace function public.review_payment_request(p_request_id uuid,p_comments text default null)
returns boolean language plpgsql security definer set search_path=public
as $$ begin
  if not public.has_permission('manage_payment_requests') then raise exception 'Finance permission required'; end if;
  update public.payment_requests set status='Finance Reviewed',finance_reviewed_by=auth.uid(),finance_reviewed_at=now(),finance_comments=nullif(trim(p_comments),'') where id=p_request_id and status='Submitted' and requested_by<>auth.uid();
  if not found then raise exception 'Request is not eligible for finance review'; end if;
  return true;
end; $$;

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
    select b.approved_amount-coalesce((select sum(e.amount) from public.expenditures e where e.project_id=request_row.project_id and e.budget_id=request_row.budget_id),0)-coalesce((select sum(other.amount) from public.payment_requests other where other.budget_id=request_row.budget_id and other.id<>request_row.id and other.status in ('Finance Reviewed','Approved','Recorded')),0)
    into remaining from public.project_budgets b where b.id=request_row.budget_id and b.project_id=request_row.project_id and b.status='Approved';
    if remaining is null then raise exception 'An approved project budget is required'; end if;
    if request_row.amount>remaining then raise exception 'Payment request exceeds the remaining approved budget'; end if;
  end if;
  update public.payment_requests set status=p_action,approved_by=auth.uid(),approved_at=now(),approval_comments=nullif(trim(p_comments),''),rejection_reason=case when p_action='Rejected' then nullif(trim(p_comments),'') else null end where id=p_request_id;
  return true;
end; $$;

create or replace function public.record_approved_payment(p_request_id uuid,p_payment_reference text,p_payment_date date)
returns uuid language plpgsql security definer set search_path=public
as $$
declare request_row public.payment_requests%rowtype; new_payment uuid;
begin
  if not public.has_permission('manage_payment_requests') then raise exception 'Finance permission required'; end if;
  select * into request_row from public.payment_requests where id=p_request_id and status='Approved' for update;
  if not found then raise exception 'Only approved requests can be recorded'; end if;
  insert into public.payments(project_id,contractor_id,supplier_id,payment_date,description,amount,payment_reference,created_by) values(request_row.project_id,request_row.contractor_id,request_row.supplier_id,p_payment_date,request_row.description,request_row.amount,p_payment_reference,auth.uid()) returning id into new_payment;
  update public.payment_requests set status='Recorded',payment_id=new_payment,recorded_at=now() where id=p_request_id;
  return new_payment;
end; $$;

alter table public.projects add column is_public boolean not null default false;
alter table public.projects add column public_summary text;
alter table public.projects add column public_updated_at timestamptz;
create or replace view public.public_project_dashboard with (security_barrier=true) as
select p.project_reference,p.name,p.public_summary,p.location,p.status,p.completion_percentage,p.proposed_start_date,p.proposed_completion_date,c.name as category,d.name as department
from public.projects p left join public.project_categories c on c.id=p.category_id left join public.departments d on d.id=p.department_id
where p.is_public and p.status in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed');
grant select on public.public_project_dashboard to anon,authenticated;

create table public.project_evaluations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
  evaluation_date date not null default current_date, outcome text not null, impact text, quality text, lessons_learned text,
  beneficiary_feedback text, evaluated_by uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create index project_evaluations_project_date_idx on public.project_evaluations(project_id,evaluation_date desc);
alter table public.project_evaluations enable row level security;
create policy "project_evaluations_read_roles" on public.project_evaluations for select to authenticated using (public.has_any_application_role());
create policy "project_evaluations_write" on public.project_evaluations for all to authenticated using (public.has_permission('manage_monitoring') or public.has_permission('manage_completion'))
with check ((public.has_permission('manage_monitoring') or public.has_permission('manage_completion')) and evaluated_by=(select auth.uid()));
create trigger project_evaluations_audit after insert or update or delete on public.project_evaluations for each row execute function public.log_audit_change();

revoke execute on function public.review_project_progress(uuid,text,text) from public,anon;
grant execute on function public.review_project_progress(uuid,text,text) to authenticated;
revoke execute on function public.submit_project_budget(uuid) from public,anon;
grant execute on function public.submit_project_budget(uuid) to authenticated;
revoke execute on function public.approve_project_budget(uuid,text,text) from public,anon;
grant execute on function public.approve_project_budget(uuid,text,text) to authenticated;
revoke execute on function public.review_payment_request(uuid,text) from public,anon;
grant execute on function public.review_payment_request(uuid,text) to authenticated;
revoke execute on function public.approve_payment_request(uuid,text,text) from public,anon;
grant execute on function public.approve_payment_request(uuid,text,text) to authenticated;
revoke execute on function public.record_approved_payment(uuid,text,date) from public,anon;
grant execute on function public.record_approved_payment(uuid,text,date) to authenticated;
