-- Rebuild public allowlist views so they honor caller privileges and RLS.
revoke all on table public.projects, public.project_categories, public.departments, public.municipality_settings from anon;

grant select (
  id, project_reference, name, public_summary, location, status,
  completion_percentage, proposed_start_date, proposed_completion_date,
  category_id, department_id, is_public
) on public.projects to anon;
grant select (id, name) on public.project_categories to anon;
grant select (id, name) on public.departments to anon;
grant select (municipality_name, municipality_code) on public.municipality_settings to anon;

drop policy if exists "projects_public_dashboard_read" on public.projects;
create policy "projects_public_dashboard_read" on public.projects
for select to anon
using (
  is_public
  and status in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed')
);

drop policy if exists "project_categories_public_dashboard_read" on public.project_categories;
create policy "project_categories_public_dashboard_read" on public.project_categories
for select to anon
using (
  exists (
    select 1 from public.projects p
    where p.category_id = project_categories.id
      and p.is_public
      and p.status in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed')
  )
);

drop policy if exists "departments_public_dashboard_read" on public.departments;
create policy "departments_public_dashboard_read" on public.departments
for select to anon
using (
  exists (
    select 1 from public.projects p
    where p.department_id = departments.id
      and p.is_public
      and p.status in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed')
  )
);

drop policy if exists "municipality_public_identity_read" on public.municipality_settings;
create policy "municipality_public_identity_read" on public.municipality_settings
for select to anon using (true);

create or replace view public.public_project_dashboard
with (security_invoker = true, security_barrier = true) as
select
  p.project_reference,
  p.name,
  p.public_summary,
  p.location,
  p.status,
  p.completion_percentage,
  p.proposed_start_date,
  p.proposed_completion_date,
  c.name as category,
  d.name as department
from public.projects p
left join public.project_categories c on c.id = p.category_id
left join public.departments d on d.id = p.department_id
where p.is_public
  and p.status in ('Approved','Planned','Ongoing','Delayed','Suspended','Completed','Under Evaluation','Closed');

create or replace view public.public_municipality_identity
with (security_invoker = true) as
select municipality_name, municipality_code
from public.municipality_settings
order by created_at asc
limit 1;

grant select on public.public_project_dashboard to anon, authenticated;
grant select on public.public_municipality_identity to anon, authenticated;
