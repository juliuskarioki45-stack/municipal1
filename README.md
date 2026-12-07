# Municipality Project Management System
# municipal1

A Next.js and Supabase application for managing municipality development projects,
budgets, procurement, implementation, monitoring and evaluation, reporting, and
maintenance.

## Phase 1 foundation

The initial workspace now contains:

- Next.js App Router with TypeScript
- Tailwind CSS and shadcn/ui configuration
- Supabase SSR browser and server clients
- Protected-route Proxy with refreshed Supabase sessions
- Email/password login
- Auth callback route
- Government-style base theme
- Environment variable template

## Project workspace

Open `/projects` to manage project records. Users with project management or
project approval permissions can create, edit, and delete records. The workspace
supports list and board views, project-name search, status/category filters,
sorting, and pagination. All data operations use the signed-in Supabase client
and are restricted by database RLS policies.

The application role assigned in Supabase must include `manage_projects` or
`approve_projects` to see project editing controls. Database permissions govern
each lifecycle transition, including approval and completion.

The `/inbox` workspace reads user-owned Supabase notifications and supports
Primary, Other, Later, and Cleared views, unread/read filtering, snoozing,
clearing, restoring, and mark-read actions. Migrations 009–011 add inbox state,
project lifecycle notifications, restrict function execution, and enforce
per-user notification privacy with RLS.

## Proposed structure

```text
app/
  (auth)/login/
  auth/callback/
  proxy.ts
  (dashboard)/
    dashboard/
    projects/
    proposals/
    planning/
    procurement/
    contractors/
    implementation/
    progress/
    monitoring/
    inspections/
    finance/
    risks/
    reports/
    maintenance/
    users/
    settings/
    audit/
components/
  ui/
  layout/
  forms/
  tables/
  charts/
lib/
  supabase/
  auth/
  permissions/
  validation/
  reports/
types/
supabase/
  migrations/
  seed.sql
```

See [docs/architecture-and-database.md](docs/architecture-and-database.md) for
the deployment model, schema domains, role outline, and phased implementation
plan.

## Architecture

Each municipality deployment uses its own independent Next.js installation and
Supabase project. The application does not share municipal data through a
cross-municipality database or tenant key.

Authorization is enforced at two levels:

1. Frontend route and navigation checks provide usable interface boundaries.
2. Supabase RLS policies, database functions, and server authorization enforce
   actual access to data.

The service role key must never be used in browser code or exposed through
`NEXT_PUBLIC_*` variables.

## Database design summary

Core configuration and identity:

- `municipality_settings`
- `profiles`
- `roles`
- `permissions`
- `role_permissions`
- `departments`
- `project_categories`

Project lifecycle:

- `project_proposals`
- `projects`
- `project_approvals`
- `project_activities`
- `project_milestones`
- `project_progress_updates`
- `project_completions`
- `project_handovers`

Financial and procurement:

- `project_budgets`
- `budget_revisions`
- `expenditures`
- `payments`
- `contractors`
- `suppliers`
- `procurement_plans`
- `tenders`
- `contracts`

Monitoring and governance:

- `monitoring_schedules`
- `site_visits`
- `inspection_checklists`
- `inspection_reports`
- `performance_indicators`
- `project_risks`
- `project_delays`
- `corrective_actions`
- `project_documents`
- `project_photos`
- `maintenance_records`
- `notifications`
- `audit_logs`

Approval state and status history remain append-only audit records. Financial
totals are calculated through database views or SQL functions rather than
stored as editable totals.

## Supabase setup

1. Create a separate Supabase project for this municipality.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Leave `SUPABASE_SERVICE_ROLE_KEY` empty unless a server-only administrative
   operation explicitly requires it.
5. In Supabase SQL Editor, run each migration under `supabase/migrations` in
   filename order.
6. The migrations create private project file storage, RLS policies, financial
   views, approval functions, role assignments, and audit triggers.
7. Create the initial Super Administrator in Supabase Authentication.
8. In Supabase SQL Editor, assign the role using the authenticated account UUID:

```sql
insert into public.user_roles (user_id, role_id)
select '00000000-0000-0000-0000-000000000001'::uuid, id
from public.roles
where name = 'super_administrator';
```

The initial assignment must be performed by a database administrator because
no application role exists yet. An existing Super Administrator can later assign
roles through `assign_user_role`.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Important setup requirement

Supabase credentials are installation-specific. The application cannot connect
to a real database until `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are supplied for the municipality project.
