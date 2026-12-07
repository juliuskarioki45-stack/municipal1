create table public.monitoring_schedules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  scheduled_date date not null,
  frequency_months integer not null default 1 check (frequency_months > 0),
  assigned_officer_id uuid references public.profiles(id),
  status text not null default 'Scheduled'
    check (status in ('Scheduled', 'Completed', 'Rescheduled', 'Cancelled')),
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_visits (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  schedule_id uuid references public.monitoring_schedules(id) on delete set null,
  visit_date date not null,
  location text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  observations text,
  challenges text,
  recommendations text,
  status text not null default 'Draft'
    check (status in ('Draft', 'Submitted', 'Reviewed')),
  visited_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.inspection_checklists (
  id uuid primary key default gen_random_uuid(),
  site_visit_id uuid not null references public.site_visits(id) on delete cascade,
  item text not null,
  result text not null check (result in ('Pass', 'Fail', 'Not Applicable', 'Pending')),
  comments text,
  created_at timestamptz not null default now()
);

create table public.inspection_reports (
  id uuid primary key default gen_random_uuid(),
  site_visit_id uuid not null references public.site_visits(id) on delete cascade,
  report_number text not null unique,
  summary text,
  findings text,
  recommendations text,
  status text not null default 'Draft'
    check (status in ('Draft', 'Submitted', 'Reviewed')),
  submitted_by uuid not null references public.profiles(id),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.performance_indicators (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  description text,
  unit text,
  baseline numeric(14,4),
  target numeric(14,4),
  actual numeric(14,4),
  reporting_date date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_risks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text,
  category text,
  probability text not null check (probability in ('Low', 'Medium', 'High')),
  impact text not null check (impact in ('Low', 'Medium', 'High')),
  severity text,
  mitigation_strategy text,
  responsible_officer_id uuid references public.profiles(id),
  status text not null default 'Open'
    check (status in ('Open', 'Mitigating', 'Resolved', 'Closed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_delays (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  delay_start date not null,
  delay_end date,
  reason text not null,
  impact text,
  corrective_action text,
  responsible_officer_id uuid references public.profiles(id),
  resolution_status text not null default 'Open'
    check (resolution_status in ('Open', 'In Progress', 'Resolved', 'Closed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.corrective_actions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  risk_id uuid references public.project_risks(id) on delete set null,
  delay_id uuid references public.project_delays(id) on delete set null,
  site_visit_id uuid references public.site_visits(id) on delete set null,
  action text not null,
  responsible_officer_id uuid references public.profiles(id),
  due_date date,
  status text not null default 'Open'
    check (status in ('Open', 'In Progress', 'Completed', 'Overdue', 'Cancelled')),
  resolution_notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  proposal_id uuid references public.project_proposals(id) on delete cascade,
  title text not null,
  document_type text,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  file_size bigint check (file_size is null or file_size >= 0),
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.project_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  site_visit_id uuid references public.site_visits(id) on delete cascade,
  progress_update_id uuid references public.project_progress_updates(id) on delete cascade,
  title text,
  file_name text not null,
  storage_path text not null,
  caption text,
  taken_at timestamptz,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.project_completions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  completion_request_number text not null unique,
  final_expenditure numeric(14,2) check (final_expenditure is null or final_expenditure >= 0),
  completion_summary text,
  final_inspection_id uuid references public.site_visits(id),
  status text not null default 'Draft'
    check (status in ('Draft', 'Submitted', 'Approved', 'Rejected')),
  requested_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_handovers (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  completion_id uuid not null references public.project_completions(id) on delete cascade,
  handover_date date not null,
  handover_from uuid references public.profiles(id),
  handover_to_department_id uuid references public.departments(id),
  handover_to_user_id uuid references public.profiles(id),
  handover_notes text,
  certificate_document_id uuid references public.project_documents(id),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  maintenance_type text not null check (maintenance_type in ('Scheduled', 'Reactive', 'Preventive')),
  title text not null,
  description text,
  scheduled_date date,
  completed_date date,
  maintenance_cost numeric(14,2) check (maintenance_cost is null or maintenance_cost >= 0),
  responsible_department_id uuid references public.departments(id),
  responsible_user_id uuid references public.profiles(id),
  status text not null default 'Scheduled'
    check (status in ('Scheduled', 'In Progress', 'Completed', 'Overdue', 'Cancelled')),
  report text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index monitoring_project_idx on public.monitoring_schedules(project_id, scheduled_date);
create index site_visits_project_idx on public.site_visits(project_id, visit_date);
create index risks_project_idx on public.project_risks(project_id);
create index delays_project_idx on public.project_delays(project_id);
create index corrective_project_idx on public.corrective_actions(project_id);
create index documents_project_idx on public.project_documents(project_id);
create index photos_project_idx on public.project_photos(project_id);
create index maintenance_project_idx on public.maintenance_records(project_id);
create index audit_created_idx on public.audit_logs(created_at desc);
create index audit_entity_idx on public.audit_logs(entity_type, entity_id);

create trigger monitoring_schedules_updated_at
before update on public.monitoring_schedules
for each row execute function public.set_updated_at();
create trigger site_visits_updated_at
before update on public.site_visits
for each row execute function public.set_updated_at();
create trigger inspection_reports_updated_at
before update on public.inspection_reports
for each row execute function public.set_updated_at();
create trigger performance_indicators_updated_at
before update on public.performance_indicators
for each row execute function public.set_updated_at();
create trigger project_risks_updated_at
before update on public.project_risks
for each row execute function public.set_updated_at();
create trigger project_delays_updated_at
before update on public.project_delays
for each row execute function public.set_updated_at();
create trigger corrective_actions_updated_at
before update on public.corrective_actions
for each row execute function public.set_updated_at();
create trigger project_completions_updated_at
before update on public.project_completions
for each row execute function public.set_updated_at();
create trigger maintenance_records_updated_at
before update on public.maintenance_records
for each row execute function public.set_updated_at();
