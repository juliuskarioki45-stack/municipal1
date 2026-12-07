create extension if not exists "pgcrypto";

create table public.municipality_settings (
  id uuid primary key default gen_random_uuid(),
  municipality_name text not null,
  municipality_code text,
  country text not null default 'Kenya',
  currency text not null default 'KES',
  monitoring_frequency_months integer not null default 1 check (monitoring_frequency_months > 0),
  default_financial_year text,
  address text,
  phone text,
  email text,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text,
  department_id uuid,
  active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  assigned_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (user_id, role_id)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add constraint profiles_department_fkey
  foreign key (department_id) references public.departments(id) on delete set null;

create table public.project_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.has_role(role_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid()
      and r.name = role_name
      and p.active = true
  );
$$;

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
    where ur.user_id = auth.uid()
      and permission.name = permission_name
      and p.active = true
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.email, '')
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger municipality_settings_updated_at
before update on public.municipality_settings
for each row execute function public.set_updated_at();

create trigger profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger departments_updated_at
before update on public.departments
for each row execute function public.set_updated_at();

create trigger project_categories_updated_at
before update on public.project_categories
for each row execute function public.set_updated_at();

insert into public.roles (name, description) values
  ('super_administrator', 'Manages the installation and system configuration'),
  ('municipality_administrator', 'Manages municipality operations and approvals'),
  ('project_manager', 'Creates and manages projects and implementation'),
  ('monitoring_evaluation_officer', 'Conducts inspections and performance monitoring'),
  ('finance_officer', 'Manages budgets, expenditure and payments'),
  ('procurement_officer', 'Manages procurement and contracts'),
  ('auditor', 'Performs independent financial and operational review');

insert into public.permissions (name, description) values
  ('manage_settings', 'Configure municipality settings'),
  ('manage_users', 'Manage users and role assignments'),
  ('manage_departments', 'Manage departments'),
  ('manage_categories', 'Manage project categories'),
  ('manage_projects', 'Create and maintain projects'),
  ('approve_projects', 'Approve or reject projects'),
  ('manage_budgets', 'Prepare and revise budgets'),
  ('approve_budgets', 'Approve or reject budgets'),
  ('manage_finances', 'Record expenditure and payments'),
  ('manage_procurement', 'Manage procurement and contractors'),
  ('manage_monitoring', 'Schedule and conduct monitoring'),
  ('manage_completion', 'Submit and approve completion'),
  ('manage_maintenance', 'Manage maintenance records'),
  ('view_audit_logs', 'View system audit history'),
  ('generate_reports', 'Generate and export reports');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on
  (r.name = 'super_administrator')
  or (r.name = 'municipality_administrator' and p.name in (
    'manage_settings','manage_users','manage_departments','manage_categories',
    'manage_projects','approve_projects','approve_budgets',
    'view_audit_logs','generate_reports'
  ))
  or (r.name = 'project_manager' and p.name in (
    'manage_projects','manage_monitoring','manage_completion','generate_reports'
  ))
  or (r.name = 'monitoring_evaluation_officer' and p.name in (
    'manage_monitoring','generate_reports'
  ))
  or (r.name = 'finance_officer' and p.name in (
    'manage_budgets','manage_finances','generate_reports'
  ))
  or (r.name = 'procurement_officer' and p.name in (
    'manage_procurement','generate_reports'
  ))
  or (r.name = 'auditor' and p.name in (
    'view_audit_logs','generate_reports'
  ));

insert into public.project_categories (name, code) values
  ('Road construction and rehabilitation', 'ROADS'),
  ('Water supply and sanitation', 'WATER'),
  ('Drainage and sewerage', 'DRAINAGE'),
  ('Street lighting and electricity', 'LIGHTING'),
  ('Markets and business facilities', 'MARKETS'),
  ('Public buildings and offices', 'BUILDINGS'),
  ('Health facilities', 'HEALTH'),
  ('Education and community facilities', 'EDUCATION'),
  ('Parks, recreation and sports facilities', 'RECREATION'),
  ('Waste management and environmental projects', 'ENVIRONMENT'),
  ('Housing and urban development', 'HOUSING'),
  ('Transport and parking facilities', 'TRANSPORT'),
  ('Security and public safety', 'SAFETY');
