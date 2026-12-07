create or replace function public.has_any_application_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid() and p.active = true
  );
$$;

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
    then round(
      coalesce(et.total_expenditure, 0) /
      nullif(bt.approved_budget, 0) * 100,
      2
    )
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

create or replace view public.project_dashboard_summary
with (security_invoker = true) as
select
  count(*)::bigint as total_projects,
  count(*) filter (where status = 'Proposed')::bigint as proposed_projects,
  count(*) filter (where status = 'Pending Approval')::bigint as awaiting_approval_projects,
  count(*) filter (where status = 'Approved')::bigint as approved_projects,
  count(*) filter (where status = 'Ongoing')::bigint as ongoing_projects,
  count(*) filter (where status = 'Completed')::bigint as completed_projects,
  count(*) filter (where status = 'Delayed')::bigint as delayed_projects,
  round(avg(completion_percentage), 2) as overall_completion_percentage
from public.projects;

alter table public.municipality_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.departments enable row level security;
alter table public.project_categories enable row level security;
alter table public.notifications enable row level security;
alter table public.project_proposals enable row level security;
alter table public.projects enable row level security;
alter table public.project_approvals enable row level security;
alter table public.project_status_history enable row level security;
alter table public.project_activities enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_progress_updates enable row level security;
alter table public.project_budgets enable row level security;
alter table public.budget_revisions enable row level security;
alter table public.expenditures enable row level security;
alter table public.payments enable row level security;
alter table public.contractors enable row level security;
alter table public.suppliers enable row level security;
alter table public.procurement_plans enable row level security;
alter table public.tenders enable row level security;
alter table public.contracts enable row level security;
alter table public.monitoring_schedules enable row level security;
alter table public.site_visits enable row level security;
alter table public.inspection_checklists enable row level security;
alter table public.inspection_reports enable row level security;
alter table public.performance_indicators enable row level security;
alter table public.project_risks enable row level security;
alter table public.project_delays enable row level security;
alter table public.corrective_actions enable row level security;
alter table public.project_documents enable row level security;
alter table public.project_photos enable row level security;
alter table public.project_completions enable row level security;
alter table public.project_handovers enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.audit_logs enable row level security;

-- Read access for every active application role.
do $$
declare
  table_name text;
  operational_tables text[] := array[
    'municipality_settings','profiles','roles','permissions','role_permissions','user_roles',
    'departments','project_categories','notifications','project_proposals','projects',
    'project_approvals','project_status_history','project_activities','project_milestones',
    'project_progress_updates','project_budgets','budget_revisions','expenditures','payments',
    'contractors','suppliers','procurement_plans','tenders','contracts','monitoring_schedules',
    'site_visits','inspection_checklists','inspection_reports','performance_indicators',
    'project_risks','project_delays','corrective_actions','project_documents','project_photos',
    'project_completions','project_handovers','maintenance_records'
  ];
begin
  foreach table_name in array operational_tables loop
    execute format(
      'create policy "%I_select" on public.%I for select to authenticated using (public.has_any_application_role())',
      table_name || '_select', table_name
    );
  end loop;
end;
$$;

-- Self-service profile and notification access, without weakening role administration.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
for select to authenticated
using (id = auth.uid() or public.has_permission('manage_users'));

create policy "notifications_owner" on public.notifications
for all to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "user_roles_select_self" on public.user_roles
for select to authenticated
using (user_id = auth.uid() or public.has_permission('manage_users'));

create policy "municipality_settings_write" on public.municipality_settings
for all to authenticated
using (public.has_permission('manage_settings'))
with check (public.has_permission('manage_settings'));

create policy "departments_write" on public.departments
for all to authenticated
using (public.has_permission('manage_departments'))
with check (public.has_permission('manage_departments'));

create policy "project_categories_write" on public.project_categories
for all to authenticated
using (public.has_permission('manage_categories'))
with check (public.has_permission('manage_categories'));

create policy "profiles_admin_write" on public.profiles
for update to authenticated
using (public.has_permission('manage_users'))
with check (public.has_permission('manage_users'));

create policy "user_roles_write" on public.user_roles
for all to authenticated
using (public.has_permission('manage_users'))
with check (public.has_permission('manage_users'));

create policy "project_proposals_write" on public.project_proposals
for all to authenticated
using (
  submitted_by = auth.uid()
  or public.has_permission('approve_projects')
)
with check (
  submitted_by = auth.uid()
  or public.has_permission('approve_projects')
);

create policy "projects_write" on public.projects
for all to authenticated
using (public.has_permission('manage_projects') or public.has_permission('approve_projects'))
with check (public.has_permission('manage_projects') or public.has_permission('approve_projects'));

create policy "project_activities_write" on public.project_activities
for all to authenticated
using (public.has_permission('manage_projects'))
with check (public.has_permission('manage_projects'));

create policy "project_milestones_write" on public.project_milestones
for all to authenticated
using (public.has_permission('manage_projects'))
with check (public.has_permission('manage_projects'));

create policy "project_progress_write" on public.project_progress_updates
for all to authenticated
using (public.has_permission('manage_projects'))
with check (public.has_permission('manage_projects'));

create policy "project_approvals_write" on public.project_approvals
for all to authenticated
using (public.has_permission('approve_projects'))
with check (public.has_permission('approve_projects'));

create policy "project_status_history_write" on public.project_status_history
for insert to authenticated
with check (public.has_permission('manage_projects') or public.has_permission('approve_projects'));

create policy "project_budgets_write" on public.project_budgets
for all to authenticated
using (public.has_permission('manage_budgets') or public.has_permission('approve_budgets'))
with check (public.has_permission('manage_budgets') or public.has_permission('approve_budgets'));

create policy "budget_revisions_write" on public.budget_revisions
for all to authenticated
using (public.has_permission('manage_budgets') or public.has_permission('approve_budgets'))
with check (public.has_permission('manage_budgets') or public.has_permission('approve_budgets'));

create policy "expenditures_write" on public.expenditures
for all to authenticated
using (public.has_permission('manage_finances'))
with check (public.has_permission('manage_finances'));

create policy "payments_write" on public.payments
for all to authenticated
using (public.has_permission('manage_finances'))
with check (public.has_permission('manage_finances'));

create policy "procurement_write" on public.contractors
for all to authenticated
using (public.has_permission('manage_procurement'))
with check (public.has_permission('manage_procurement'));

create policy "suppliers_write" on public.suppliers
for all to authenticated
using (public.has_permission('manage_procurement'))
with check (public.has_permission('manage_procurement'));

create policy "procurement_plans_write" on public.procurement_plans
for all to authenticated
using (public.has_permission('manage_procurement'))
with check (public.has_permission('manage_procurement'));

create policy "tenders_write" on public.tenders
for all to authenticated
using (public.has_permission('manage_procurement'))
with check (public.has_permission('manage_procurement'));

create policy "contracts_write" on public.contracts
for all to authenticated
using (public.has_permission('manage_procurement'))
with check (public.has_permission('manage_procurement'));

create policy "monitoring_schedules_write" on public.monitoring_schedules
for all to authenticated
using (public.has_permission('manage_monitoring'))
with check (public.has_permission('manage_monitoring'));

create policy "site_visits_write" on public.site_visits
for all to authenticated
using (public.has_permission('manage_monitoring'))
with check (public.has_permission('manage_monitoring'));

create policy "inspection_checklists_write" on public.inspection_checklists
for all to authenticated
using (public.has_permission('manage_monitoring'))
with check (public.has_permission('manage_monitoring'));

create policy "inspection_reports_write" on public.inspection_reports
for all to authenticated
using (public.has_permission('manage_monitoring'))
with check (public.has_permission('manage_monitoring'));

create policy "performance_indicators_write" on public.performance_indicators
for all to authenticated
using (public.has_permission('manage_monitoring'))
with check (public.has_permission('manage_monitoring'));

create policy "project_risks_write" on public.project_risks
for all to authenticated
using (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'))
with check (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'));

create policy "project_delays_write" on public.project_delays
for all to authenticated
using (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'))
with check (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'));

create policy "corrective_actions_write" on public.corrective_actions
for all to authenticated
using (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'))
with check (public.has_permission('manage_monitoring') or public.has_permission('manage_projects'));

create policy "project_documents_write" on public.project_documents
for all to authenticated
using (
  uploaded_by = auth.uid()
  or public.has_permission('manage_projects')
  or public.has_permission('manage_monitoring')
  or public.has_permission('manage_procurement')
)
with check (
  uploaded_by = auth.uid()
  or public.has_permission('manage_projects')
  or public.has_permission('manage_monitoring')
  or public.has_permission('manage_procurement')
);

create policy "project_photos_write" on public.project_photos
for all to authenticated
using (
  uploaded_by = auth.uid()
  or public.has_permission('manage_projects')
  or public.has_permission('manage_monitoring')
)
with check (
  uploaded_by = auth.uid()
  or public.has_permission('manage_projects')
  or public.has_permission('manage_monitoring')
);

create policy "project_completions_write" on public.project_completions
for all to authenticated
using (
  public.has_permission('manage_completion')
  or public.has_permission('approve_projects')
)
with check (
  public.has_permission('manage_completion')
  or public.has_permission('approve_projects')
);

create policy "project_handovers_write" on public.project_handovers
for all to authenticated
using (public.has_permission('manage_completion') or public.has_permission('approve_projects'))
with check (public.has_permission('manage_completion') or public.has_permission('approve_projects'));

create policy "maintenance_records_write" on public.maintenance_records
for all to authenticated
using (public.has_permission('manage_maintenance'))
with check (public.has_permission('manage_maintenance'));

create policy "audit_logs_select" on public.audit_logs
for select to authenticated
using (
  public.has_permission('view_audit_logs')
  or public.has_permission('manage_users')
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'municipal-project-files',
  'municipal-project-files',
  false,
  52428800,
  array[
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv','image/jpeg','image/png','image/webp'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "municipal_project_files_read"
on storage.objects for select to authenticated
using (
  bucket_id = 'municipal-project-files'
  and public.has_any_application_role()
);

create policy "municipal_project_files_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'municipal-project-files'
  and (
    public.has_permission('manage_projects')
    or public.has_permission('manage_monitoring')
    or public.has_permission('manage_finances')
    or public.has_permission('manage_procurement')
  )
);

create policy "municipal_project_files_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'municipal-project-files'
  and (
    public.has_permission('manage_projects')
    or public.has_permission('manage_settings')
  )
);
