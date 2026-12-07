-- Trigger-only SECURITY DEFINER functions are not application RPC endpoints.
-- Remove default PUBLIC execution while preserving authenticated role helpers
-- and workflow RPCs through their existing grants.
revoke execute on function public.guard_project_status_permissions()
  from public, anon, authenticated;
revoke execute on function public.notify_project_lifecycle()
  from public, anon, authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
