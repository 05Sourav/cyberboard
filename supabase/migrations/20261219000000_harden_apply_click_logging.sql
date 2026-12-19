alter table events
  add column if not exists has_site_referer boolean,
  add column if not exists sec_fetch_user boolean,
  add column if not exists sec_fetch_site text,
  add column if not exists ua_family text,
  add column if not exists user_agent text;

create or replace view clean_apply_clicks as
  select * from events
  where kind = 'apply_click'
    and (has_site_referer is true or sec_fetch_user is true)
    and coalesce(ua_family, '') <> 'bot';
