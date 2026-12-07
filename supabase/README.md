# Supabase database setup

For a fresh Supabase project, run **every** SQL file in `supabase/migrations/` in ascending filename order. The current ordered list is:

1. `202612030001_foundation.sql`
2. `202612030002_projects_finance_procurement.sql`
3. `202612030003_monitoring_completion_governance.sql`
4. `202612030004_views_storage_rls.sql`
5. `202612030005_audit_and_workflows.sql`
6. `202612030006_dashboard_data_access.sql`
7. `202612030007_project_status_permissions.sql`
8. `202612030008_project_lifecycle_transitions.sql`
9. `202612030009_notification_inbox.sql`
10. `202612030010_internal_function_privileges.sql`
11. `202612030011_notify_project_submissions.sql`
12. `202612030012_secure_function_grants.sql`
13. `202612030013_notification_owner_rls.sql`
14. `20261204052053_scoped_permissions_and_parallel_reviews.sql`
15. `20261204052230_dashboard_workflow_summary.sql`
16. `20261204060035_payment_requests_publication_and_evaluation.sql`
17. `20261204060901_completion_publication_and_budget_guards.sql`
18. `20261204070803_public_municipality_identity_and_progress_review.sql`
19. `20261204071125_public_dashboard_invoker_security.sql`
20. `20261204071225_public_municipality_identity_view_columns.sql`

The numbered list is a snapshot for the current release. If more files appear in the folder, run those too in filename order; do not stop at migration 13.

The migrations are intended for a fresh Supabase project for one municipality.
Do not apply this database to a shared multi-municipality project.

For in-app user invitations, set `SUPABASE_SECRET_KEY` in `.env.local` using
the project's secret API key. Keep it server-side and never prefix it with
`NEXT_PUBLIC_`. Add the local app URL (for example, `http://localhost:3000/**`)
to Supabase Authentication's allowed redirect URLs so invitation links return
to the app.

## Apply migrations with the Supabase CLI (Windows PowerShell)

The Supabase CLI is the preferred way to keep the local migration history and
the hosted database in sync. CLI v3 targets the local stack by default, so use
`--remote` explicitly for the hosted municipality project. Review the dry run
before applying changes.

```powershell
supabase.cmd login
supabase.cmd link --project-ref <PROJECT_REF>
supabase.cmd migration list --remote
supabase.cmd db push --remote --dry-run
supabase.cmd db push --remote
supabase.cmd migration list --remote
```

Find `<PROJECT_REF>` in the project's Supabase URL (the subdomain before
`.supabase.co`). The link and push commands may ask for the database password.
Do not put that password in `.env.local` or commit it. On Windows, use
`supabase.cmd` in PowerShell if the `supabase` PowerShell shim is blocked by
execution policy. Do not use `--yes` for the first push; review the migration
list and the CLI confirmation before applying hosted changes.

If you have a local Supabase stack running, omit `--remote` to inspect or apply
migrations locally first.

## Initial administrator

Create the first account in Supabase Auth, then identify its UUID and run:

```sql
insert into public.user_roles (user_id, role_id)
select '<AUTH_USER_UUID>'::uuid, id
from public.roles
where name = 'super_administrator';
```

Replace `<AUTH_USER_UUID>` with the `id` of the initial Auth user before
running this bootstrap statement.

Execute the direct insert in a Supabase SQL Editor session as a database
administrator only for initial bootstrap. Subsequent assignments should use
the `assign_user_role` function from an authenticated account with the
`manage_users` permission.
