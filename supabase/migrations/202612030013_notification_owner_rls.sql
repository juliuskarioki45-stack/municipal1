-- Notifications are private per-user records. Remove the broad default table
-- read policy so inbox privacy is enforced by RLS, not only by client filters.
drop policy if exists "notifications_select_select" on public.notifications;

drop policy if exists "notifications_owner" on public.notifications;
create policy "notifications_owner" on public.notifications
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
