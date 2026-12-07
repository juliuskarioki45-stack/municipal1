-- Make the dashboard metrics reflect the expanded, controlled lifecycle while
-- preserving the view's existing API for the application.
create or replace view public.project_dashboard_summary
with (security_invoker = true) as
select
  count(*)::bigint as total_projects,
  count(*) filter (where status in ('Draft', 'Proposed'))::bigint as proposed_projects,
  count(*) filter (where status in (
    'Submitted', 'Under Department Review', 'Under Financial Review',
    'Pending Final Approval', 'Pending Approval'
  ))::bigint as awaiting_approval_projects,
  count(*) filter (where status in ('Approved', 'Planned'))::bigint as approved_projects,
  count(*) filter (where status = 'Ongoing')::bigint as ongoing_projects,
  count(*) filter (where status in ('Completed', 'Under Evaluation', 'Closed'))::bigint as completed_projects,
  count(*) filter (where status in ('Delayed', 'Suspended'))::bigint as delayed_projects,
  round(avg(completion_percentage), 2) as overall_completion_percentage
from public.projects;
