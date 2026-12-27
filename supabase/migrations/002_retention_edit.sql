-- Already applied to the live project
alter table cars add constraint cars_plate_len check (char_length(plate) <= 20) not valid;
alter table owners add constraint owners_name_len check (char_length(trim(name)) between 1 and 60) not valid;
grant update (plate) on cars to authenticated;
grant update (name) on owners to authenticated;
create policy o_upd on owners for update using (id = auth.uid()) with check (id = auth.uid());
grant delete on alerts to authenticated;
create policy a_del on alerts for delete using (car_id in (select id from cars where owner_id = auth.uid()) and created_at < now() - interval '2 hours');
select cron.schedule('purge-alerts', '17 * * * *', $$delete from public.alerts where created_at < now() - interval '7 days'$$);
