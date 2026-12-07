# Architecture and database design

## Deployment model

Each municipality receives an independent Next.js deployment and Supabase
project. The database has no municipality tenant key: physical project
separation is provided by separate installations. Supabase Auth identifies
users; `profiles`, `user_roles`, `roles`, `permissions`, `role_permissions`, and
scoped user permission grants provide application identity and RBAC. The browser uses the publishable key,
and all reads and writes remain subject to PostgreSQL RLS.

## Application structure

```text
app/                    App Router pages and route handlers
components/auth/        Sign-in and authentication UI
components/dashboard/   Live dashboard metrics and charts
components/layout/      Shared application shell and navigation
components/projects/    Project list, filters, editor, and board view
lib/supabase/           Browser, server, and request-session clients
supabase/migrations/    Ordered schema, RLS, workflow, and view changes
docs/                   Architecture decisions and implementation plan
```

The App Router renders authenticated pages on the server. Supabase SSR refreshes
session cookies in the root `proxy.ts`; page and mutation authorization still
comes from the signed-in Supabase client and database RLS. The service-role key
is not used by the application.

## Database domains

The migrations are ordered by dependency and divide the schema into these
domains:

| Domain | Tables and views | Purpose |
| --- | --- | --- |
| Installation and access | `municipality_settings`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, scoped user permission grants, `departments`, `project_categories`, `notifications` | Municipality configuration, seven stable roles, and least-privilege position grants |
| Proposal and project lifecycle | `project_proposals`, `projects`, `project_reviews`, `project_approvals`, `project_status_history`, `project_activities`, `project_milestones`, `project_progress_updates` | Parallel review lanes, final approval, planning, schedules, and progress history |
| Budget and procurement | `project_budgets`, `budget_revisions`, `expenditures`, `payments`, `contractors`, `suppliers`, `procurement_plans`, `tenders`, `contracts` | Approved allocations, ledger records, tenders, and awards |
| Monitoring and closeout | `monitoring_schedules`, `site_visits`, `inspection_checklists`, `inspection_reports`, `performance_indicators`, `project_risks`, `project_delays`, `corrective_actions`, `project_completions`, `project_handovers`, `maintenance_records` | Field monitoring, risks, handover, and ongoing maintenance |
| Evidence and accountability | `project_documents`, `project_photos`, `audit_logs`, private `municipal-project-files` Storage bucket | Restricted project evidence and audit history |
| Notifications | `notifications` | Per-user inbox categories, snooze state, read state, and cleared history |
| Read models | `project_financial_summary`, `project_financial_totals`, `project_category_summary`, `project_dashboard_summary` | Database-calculated figures for reports and dashboards |

Money is stored as `numeric`, identifiers are UUIDs, and calculated balances
come from views. Project status transitions are validated in a database trigger;
status changes are appended to `project_status_history`. Permission checks
must be repeated at the database boundary even when the interface hides an
action.

## Role and permission outline

| Role | Main permissions |
| --- | --- |
| Super Administrator | Installation settings, users, projects, finance, procurement, monitoring, closeout, reports, and audit |
| Municipality Administrator | Users, departments, categories, projects and approvals, budget approvals, reports, and audit |
| Project Manager | Projects, implementation, monitoring submissions, completion requests, and reports |
| Monitoring and Evaluation Officer | Site monitoring, inspections, risks, and reports |
| Finance Officer | Budget preparation, expenditure, payments, and reports |
| Procurement Officer | Contractors, suppliers, tenders, plans, contracts, and reports |
| Auditor | Read-only review through RLS, audit history, and reports |

The database permission catalogue is the source of truth. Role grants seed
baseline access; Department Head, Site Inspector, Contractor, and external
read-only access are scoped user permission grants, not extra role names.
Reviewers are restricted to projects in their assigned department or explicitly
assigned project. Department Head and Finance Officer lanes start together;
the Municipality Administrator's final decision is available only when both
lanes are approved. The status is an aggregate label; `project_reviews` retains
each lane's independent state.

## Delivery sequence

1. Foundation: application shell, Auth, Supabase clients, core schema, RBAC,
   RLS, project CRUD, dashboard, and setup documentation.
2. Parallel project review, scoped permission administration, approval
   history, configurable categories, departments, and user administration.
3. Plans, activities, milestones, budget submission and approval, and
   procurement records.
4. Progress updates, monitoring schedules, inspections, risks, corrective
   actions, and secure document/photo workflows.
5. Completion, handover, maintenance, filters, and report exports.
6. Role-based verification, responsive review, and deployment readiness.

The current workspace is the first foundation slice. Modules in later phases
must be added as real Supabase-backed routes; navigation must not advertise
unfinished actions as if they work.

## Setup boundary

The repository can provide migrations and application code, but a deployment
still requires municipality-specific Supabase URL and publishable key, applying
the migrations, creating the initial Auth administrator, and assigning its
Super Administrator role through the documented database bootstrap. No
credentials are committed to this project.
