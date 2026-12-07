create or replace view public.project_financial_summary
with (security_invoker = true) as
with budget_totals as (
  select
    project_id,
    sum(approved_amount) filter (where status = 'Approved') as approved_budget
  from public.project_budgets
  group by project_id
),
expenditure_totals as (
  select project_id, sum(amount) as total_expenditure
  from public.expenditures
  group by project_id
)
select
  p.id as project_id,
  p.project_reference,
  p.name,
  coalesce(bt.approved_budget, 0)::numeric(14,2) as approved_budget,
  coalesce(et.total_expenditure, 0)::numeric(14,2) as total_expenditure,
  coalesce(bt.approved_budget, 0) - coalesce(et.total_expenditure, 0) as remaining_budget,
  case
    when coalesce(bt.approved_budget, 0) > 0
    then round(coalesce(et.total_expenditure, 0) / nullif(bt.approved_budget, 0) * 100, 2)
    else 0
  end as budget_utilization_percentage
from public.projects p
left join budget_totals bt on bt.project_id = p.id
left join expenditure_totals et on et.project_id = p.id;

create or replace view public.project_financial_totals
with (security_invoker = true) as
select
  coalesce(sum(approved_budget), 0)::numeric(16,2) as approved_budget,
  coalesce(sum(total_expenditure), 0)::numeric(16,2) as total_expenditure,
  coalesce(sum(remaining_budget), 0)::numeric(16,2) as remaining_budget
from public.project_financial_summary;

create or replace view public.project_category_summary
with (security_invoker = true) as
select
  coalesce(pc.name, 'Uncategorized') as category_name,
  count(p.id)::bigint as project_count
from public.projects p
left join public.project_categories pc on pc.id = p.category_id
group by coalesce(pc.name, 'Uncategorized');

drop policy if exists "user_roles_select_self" on public.user_roles;
create policy "user_roles_select_self" on public.user_roles
for select to authenticated
using (user_id = auth.uid() or public.has_permission('manage_users'));
