alter table events add column if not exists js_verified boolean;

create or replace view verified_apply_clicks as
  select * from events
  where kind = 'apply_click'
    and js_verified is true
    and (has_site_referer is true or sec_fetch_user is true)
    and coalesce(ua_family, '') <> 'bot';
