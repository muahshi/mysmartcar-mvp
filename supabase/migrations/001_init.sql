create extension if not exists pgcrypto with schema extensions;
create table cars (id text primary key, pin_hash text not null, pin_tries int not null default 0,
  owner_id uuid references auth.users on delete set null, plate text,
  status text not null default 'unassigned' check (status in ('unassigned','active','paused')));
create table owners (id uuid primary key references auth.users on delete cascade,
  name text not null, phone text not null, consent_at timestamptz not null default now());
create table alerts (id uuid primary key default gen_random_uuid(), car_id text not null references cars,
  kind text not null check (kind in ('blocking','window','emergency','custom')),
  token uuid not null unique default gen_random_uuid(), created_at timestamptz not null default now(),
  seen_at timestamptz, escalated_at timestamptz);
create table messages (id bigint generated always as identity primary key,
  alert_id uuid not null references alerts on delete cascade,
  sender text not null check (sender in ('scanner','owner')),
  body text not null check (char_length(body) between 1 and 300), created_at timestamptz not null default now());
create table push_subscriptions (endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, subscription jsonb not null);

alter table cars enable row level security; alter table owners enable row level security;
alter table alerts enable row level security; alter table messages enable row level security;
alter table push_subscriptions enable row level security;
revoke all on cars, owners, alerts, messages, push_subscriptions from anon, authenticated;
grant select (id, plate, status, owner_id), update (status) on cars to authenticated;
grant select on owners, alerts, messages to authenticated;
grant update (seen_at) on alerts to authenticated;
grant insert (alert_id, sender, body) on messages to authenticated;
grant select, insert, update, delete on push_subscriptions to authenticated;

create policy c_sel on cars for select using (owner_id = auth.uid());
create policy c_upd on cars for update using (owner_id = auth.uid()) with check (status in ('active','paused'));
create policy o_sel on owners for select using (id = auth.uid());
create policy a_sel on alerts for select using (car_id in (select id from cars where owner_id = auth.uid()));
create policy a_upd on alerts for update using (car_id in (select id from cars where owner_id = auth.uid()));
create policy m_sel on messages for select using (alert_id in (select id from alerts));
create policy m_ins on messages for insert with check (sender = 'owner' and alert_id in (select id from alerts));
create policy p_all on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create function car_state(code text) returns text language sql security definer set search_path = public as
$$ select status from cars where id = code $$;

create function activate(code text, pin text, name text, phone text, plate text, consent boolean)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare c cars;
begin
  if auth.uid() is null or consent is not true then return 'denied'; end if;
  select * into c from cars where id = code for update;
  if not found or c.status <> 'unassigned' or c.pin_tries >= 10 then return 'unavailable'; end if;
  if crypt(pin, c.pin_hash) <> c.pin_hash then
    update cars set pin_tries = pin_tries + 1 where id = code; return 'bad_pin'; end if;
  insert into owners (id, name, phone) values (auth.uid(), name, phone)
    on conflict (id) do update set name = excluded.name, phone = excluded.phone;
  update cars set owner_id = auth.uid(), status = 'active', plate = nullif(activate.plate,''), pin_tries = 0 where id = code;
  return 'ok';
end $$;

-- Called only by the Edge Function: new alert (code) or scanner reply (tok)
create function post_scan(code text, k text, msg text, tok uuid)
returns table (alert_id uuid, token uuid, owner_id uuid, kind text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare a alerts; o uuid;
begin
  if tok is null then
    select c.owner_id into o from cars c where c.id = code and c.status = 'active' for update;
    if o is null then raise exception 'inactive'; end if;
    if (select count(*) from alerts x where x.car_id = code and x.created_at > now() - interval '10 minutes') >= 3
      then raise exception 'rate_limit'; end if;
    insert into alerts (car_id, kind) values (code, k) returning * into a;
  else
    select x.* into a from alerts x join cars c on c.id = x.car_id
      where x.token = tok and c.status = 'active' and x.created_at > now() - interval '2 hours';
    if not found or coalesce(trim(msg),'') = '' or (select count(*) from messages m where m.alert_id = a.id) >= 20
      then raise exception 'closed'; end if;
    select c.owner_id into o from cars c where c.id = a.car_id;
  end if;
  if coalesce(trim(msg),'') <> '' then insert into messages (alert_id, sender, body) values (a.id, 'scanner', left(msg,300)); end if;
  return query select a.id, a.token, o, a.kind;
end $$;

create function thread(tok uuid) returns json language sql security definer set search_path = public as $$
  select json_build_object('seen', a.seen_at is not null, 'messages', coalesce(
    (select json_agg(json_build_object('id',m.id,'sender',m.sender,'body',m.body) order by m.id) from messages m where m.alert_id = a.id), '[]'))
  from alerts a where a.token = tok and a.created_at > now() - interval '2 hours' $$;

create function delete_me() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from alerts where car_id in (select id from cars where owner_id = auth.uid());
  update cars set owner_id = null, plate = null, status = 'unassigned' where owner_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function car_state, activate, post_scan, thread, delete_me from public, anon, authenticated;
grant execute on function car_state, thread to anon, authenticated;
grant execute on function activate, delete_me to authenticated;
grant execute on function post_scan to service_role;
alter publication supabase_realtime add table alerts, messages;

-- Sticker stock: one random PIN each (print it under a scratch panel, never on the sticker face)
-- insert into cars (id, pin_hash) values ('DXB-001', extensions.crypt('483920', extensions.gen_salt('bf')));
