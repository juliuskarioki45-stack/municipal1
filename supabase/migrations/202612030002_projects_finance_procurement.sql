create table public.project_proposals (
  id uuid primary key default gen_random_uuid(),
  proposal_number text not null unique,
  name text not null,
  description text,
  category_id uuid references public.project_categories(id),
  location text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  objectives text,
  community_need text,
  expected_outcomes text,
  estimated_cost numeric(14,2) not null default 0 check (estimated_cost >= 0),
  status text not null default 'Proposed'
    check (status in ('Proposed', 'Pending Approval', 'Approved', 'Rejected')),
  rejection_reason text,
  submitted_by uuid not null references public.profiles(id),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  project_reference text not null unique,
  name text not null,
  description text,
  category_id uuid references public.project_categories(id),
  department_id uuid references public.departments(id),
  proposal_id uuid references public.project_proposals(id),
  location text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  objectives text,
  expected_outcomes text,
  estimated_budget numeric(14,2) not null default 0 check (estimated_budget >= 0),
  approved_budget numeric(14,2) check (approved_budget is null or approved_budget >= 0),
  proposed_start_date date,
  proposed_completion_date date,
  actual_start_date date,
  actual_completion_date date,
  project_manager_id uuid references public.profiles(id),
  contractor_id uuid,
  status text not null default 'Proposed'
    check (status in ('Proposed', 'Pending Approval', 'Approved', 'Ongoing', 'Completed', 'Delayed')),
  completion_percentage numeric(5,2) not null default 0
    check (completion_percentage between 0 and 100),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_approvals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  action text not null check (action in ('Submitted', 'Approved', 'Rejected', 'Returned')),
  comments text,
  rejection_reason text,
  acted_by uuid not null references public.profiles(id),
  acted_at timestamptz not null default now()
);

create table public.project_status_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  old_status text,
  new_status text not null,
  reason text,
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now()
);

create table public.project_activities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  description text,
  wbs_code text,
  planned_start date,
  planned_end date,
  actual_start date,
  actual_end date,
  budget_amount numeric(14,2) check (budget_amount is null or budget_amount >= 0),
  completion_percentage numeric(5,2) not null default 0
    check (completion_percentage between 0 and 100),
  responsible_user_id uuid references public.profiles(id),
  status text not null default 'Not Started'
    check (status in ('Not Started', 'In Progress', 'Completed', 'Delayed', 'Cancelled')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  activity_id uuid references public.project_activities(id) on delete set null,
  name text not null,
  description text,
  target_date date not null,
  achieved_date date,
  completion_percentage numeric(5,2) not null default 0
    check (completion_percentage between 0 and 100),
  status text not null default 'Pending'
    check (status in ('Pending', 'Achieved', 'Delayed', 'Cancelled')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  milestone_id uuid references public.project_milestones(id) on delete set null,
  update_date date not null default current_date,
  planned_percentage numeric(5,2) not null check (planned_percentage between 0 and 100),
  actual_percentage numeric(5,2) not null check (actual_percentage between 0 and 100),
  work_completed text,
  challenges text,
  next_steps text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.project_budgets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  financial_year text not null,
  original_amount numeric(14,2) not null check (original_amount >= 0),
  approved_amount numeric(14,2) not null default 0 check (approved_amount >= 0),
  status text not null default 'Draft'
    check (status in ('Draft', 'Submitted', 'Approved', 'Rejected')),
  submitted_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, financial_year)
);

create table public.budget_revisions (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.project_budgets(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  previous_amount numeric(14,2) not null,
  revised_amount numeric(14,2) not null check (revised_amount >= 0),
  reason text not null,
  status text not null default 'Draft'
    check (status in ('Draft', 'Submitted', 'Approved', 'Rejected')),
  requested_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (budget_id, revision_number)
);

create table public.expenditures (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  budget_id uuid references public.project_budgets(id),
  expenditure_date date not null,
  description text not null,
  amount numeric(14,2) not null check (amount >= 0),
  financial_year text not null,
  category text,
  reference text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  expenditure_id uuid references public.expenditures(id) on delete set null,
  contractor_id uuid,
  supplier_id uuid,
  payment_date date not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_reference text not null unique,
  status text not null default 'Recorded'
    check (status in ('Recorded', 'Reversed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.contractors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  registration_number text unique,
  contact_person text,
  email text,
  phone text,
  address text,
  tax_number text,
  active boolean not null default true,
  performance_rating numeric(3,2) check (performance_rating between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  registration_number text unique,
  contact_person text,
  email text,
  phone text,
  address text,
  tax_number text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects
  add constraint projects_contractor_fkey
  foreign key (contractor_id) references public.contractors(id) on delete set null;

alter table public.payments
  add constraint payments_contractor_fkey
  foreign key (contractor_id) references public.contractors(id) on delete set null,
  add constraint payments_supplier_fkey
  foreign key (supplier_id) references public.suppliers(id) on delete set null;

create table public.procurement_plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  financial_year text not null,
  title text not null,
  method text,
  estimated_value numeric(14,2) check (estimated_value is null or estimated_value >= 0),
  planned_date date,
  status text not null default 'Draft'
    check (status in ('Draft', 'Planned', 'In Progress', 'Completed', 'Cancelled')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tenders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  procurement_plan_id uuid references public.procurement_plans(id) on delete set null,
  tender_number text not null unique,
  title text not null,
  advert_date date,
  closing_date date,
  opening_date date,
  estimated_value numeric(14,2) check (estimated_value is null or estimated_value >= 0),
  status text not null default 'Draft'
    check (status in ('Draft', 'Advertised', 'Evaluation', 'Awarded', 'Cancelled', 'Completed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  tender_id uuid references public.tenders(id) on delete set null,
  contractor_id uuid not null references public.contractors(id),
  contract_number text not null unique,
  title text not null,
  contract_value numeric(14,2) not null check (contract_value >= 0),
  start_date date,
  end_date date,
  status text not null default 'Draft'
    check (status in ('Draft', 'Active', 'Suspended', 'Completed', 'Terminated')),
  performance_rating numeric(3,2) check (performance_rating between 0 and 5),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_status_idx on public.projects(status);
create index projects_category_idx on public.projects(category_id);
create index projects_department_idx on public.projects(department_id);
create index project_progress_project_idx on public.project_progress_updates(project_id, update_date);
create index expenditures_project_idx on public.expenditures(project_id, expenditure_date);
create index payments_project_idx on public.payments(project_id, payment_date);
create index procurements_project_idx on public.procurement_plans(project_id);
create index tenders_project_idx on public.tenders(project_id);

create trigger project_proposals_updated_at
before update on public.project_proposals
for each row execute function public.set_updated_at();
create trigger projects_updated_at
before update on public.projects
for each row execute function public.set_updated_at();
create trigger project_activities_updated_at
before update on public.project_activities
for each row execute function public.set_updated_at();
create trigger project_milestones_updated_at
before update on public.project_milestones
for each row execute function public.set_updated_at();
create trigger project_budgets_updated_at
before update on public.project_budgets
for each row execute function public.set_updated_at();
create trigger expenditures_updated_at
before update on public.expenditures
for each row execute function public.set_updated_at();
create trigger contractors_updated_at
before update on public.contractors
for each row execute function public.set_updated_at();
create trigger suppliers_updated_at
before update on public.suppliers
for each row execute function public.set_updated_at();
create trigger procurement_plans_updated_at
before update on public.procurement_plans
for each row execute function public.set_updated_at();
create trigger tenders_updated_at
before update on public.tenders
for each row execute function public.set_updated_at();
create trigger contracts_updated_at
before update on public.contracts
for each row execute function public.set_updated_at();

create or replace function public.record_project_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status then
    insert into public.project_status_history (
      project_id, old_status, new_status, reason, changed_by
    ) values (
      new.id, old.status, new.status, 'Status updated', auth.uid()
    );
  end if;
  return new;
end;
$$;

create trigger projects_status_history
after update of status on public.projects
for each row execute function public.record_project_status_change();
