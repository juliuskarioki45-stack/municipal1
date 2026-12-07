-- Publish only the municipality name and code. This narrowly scoped view is
-- intentionally owner-executed so anonymous visitors do not need table access.
create or replace view public.public_municipality_identity
with (security_invoker = false) as
select municipality_name, municipality_code
from public.municipality_settings
order by created_at asc
limit 1;
revoke all on public.public_municipality_identity from public;
grant select on public.public_municipality_identity to anon, authenticated;

-- A progress report is not reflected in headline completion until a separate
-- authorized reviewer approves it. A submitter cannot review their own report.
create or replace function public.review_project_progress(
  p_update_id uuid,
  p_decision text,
  p_comments text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  progress_row public.project_progress_updates%rowtype;
begin
  if p_decision not in ('Approved','Returned') then
    raise exception 'Decision must be Approved or Returned';
  end if;
  if p_decision = 'Returned' and nullif(trim(p_comments),'') is null then
    raise exception 'Comments are required when returning progress';
  end if;

  select * into progress_row
  from public.project_progress_updates
  where id = p_update_id and status = 'Submitted'
  for update;
  if not found then raise exception 'Progress submission not found or already reviewed'; end if;
  if progress_row.created_by = auth.uid() then
    raise exception 'The progress submitter cannot review their own submission';
  end if;
  if not (
    public.has_project_permission('review_department_projects', progress_row.project_id)
    or public.has_project_permission('approve_projects', progress_row.project_id)
    or public.has_project_permission('manage_monitoring', progress_row.project_id)
  ) then
    raise exception 'Permission denied to review this progress submission';
  end if;

  update public.project_progress_updates
  set status = p_decision,
      review_comments = nullif(trim(p_comments),''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_update_id;

  if p_decision = 'Approved' then
    update public.projects p
    set completion_percentage = coalesce((
      select latest.actual_percentage
      from public.project_progress_updates latest
      where latest.project_id = progress_row.project_id
        and latest.status = 'Approved'
      order by latest.update_date desc, latest.reviewed_at desc
      limit 1
    ), 0)
    where p.id = progress_row.project_id;
  end if;
  return true;
end;
$$;

revoke execute on function public.review_project_progress(uuid,text,text) from public, anon;
grant execute on function public.review_project_progress(uuid,text,text) to authenticated;
