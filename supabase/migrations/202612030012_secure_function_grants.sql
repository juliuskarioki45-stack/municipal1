-- Keep policy helpers and authenticated workflows available to signed-in
-- users while removing the default PUBLIC/anon RPC access from SECURITY DEFINER
-- functions. Trigger-only functions are not callable as application RPCs.
revoke execute on function public.handle_new_user()
  from public, anon, authenticated;
revoke execute on function public.log_audit_change()
  from public, anon, authenticated;
revoke execute on function public.record_project_status_change()
  from public, anon, authenticated;
revoke execute on function public.write_audit_log(text, text, uuid, jsonb, jsonb)
  from public, anon, authenticated;

revoke execute on function public.approve_project_budget(uuid, text, text)
  from public, anon;
revoke execute on function public.assign_user_role(uuid, text)
  from public, anon;
revoke execute on function public.submit_project_approval(uuid, text, text, text)
  from public, anon;
revoke execute on function public.has_any_application_role()
  from public, anon;
revoke execute on function public.has_permission(text)
  from public, anon;
revoke execute on function public.has_role(text)
  from public, anon;

grant execute on function public.approve_project_budget(uuid, text, text)
  to authenticated;
grant execute on function public.assign_user_role(uuid, text)
  to authenticated;
grant execute on function public.submit_project_approval(uuid, text, text, text)
  to authenticated;
grant execute on function public.has_any_application_role()
  to authenticated;
grant execute on function public.has_permission(text)
  to authenticated;
grant execute on function public.has_role(text)
  to authenticated;
