alter view clean_apply_clicks set (security_invoker = true);
alter view verified_apply_clicks set (security_invoker = true);
drop policy if exists "Public can insert events" on events;
