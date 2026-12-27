-- Already applied live. Recorded so the repo can rebuild the database.
create table scan_hits (key text not null, created_at timestamptz not null default now());
create index on scan_hits (key, created_at);
alter table scan_hits enable row level security;
revoke all on scan_hits from anon, authenticated;
create function scan_ok(k text, max_hits int) returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(k));
  delete from scan_hits where created_at < now() - interval '1 hour';
  if (select count(*) from scan_hits where key = k and created_at > now() - interval '1 minute') >= max_hits then return false; end if;
  insert into scan_hits (key) values (k); return true;
end $$;
revoke execute on function scan_ok from public, anon, authenticated;
grant execute on function scan_ok to service_role;
grant select, insert, update, delete on cars, owners, alerts, messages, push_subscriptions to service_role;
alter table alerts add column resolved_at timestamptz;
grant update (resolved_at) on alerts to authenticated;
drop policy a_del on alerts;
create policy a_del on alerts for delete using (car_id in (select id from cars where owner_id = auth.uid()) and (resolved_at is not null or created_at < now() - interval '2 hours'));
create function reopen_alert() returns trigger language plpgsql security definer set search_path = public as $$
begin update alerts set resolved_at = null where id = new.alert_id and resolved_at is not null; return new; end $$;
revoke execute on function reopen_alert from public, anon, authenticated;
create trigger messages_reopen after insert on messages for each row when (new.sender = 'scanner') execute function reopen_alert();
