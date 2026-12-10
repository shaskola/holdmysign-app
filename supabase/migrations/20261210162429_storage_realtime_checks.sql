-- HoldMySign: bucket de fotos, realtime y controles de foto con pg_cron.

-- ---------- Bucket privado photos: {user_id}/{slot_id}/{kind}-{timestamp}.jpg ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- El cartelero sube sólo a su carpeta y sólo para un puesto que es suyo.
create function private.can_upload_photo(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
     and exists (
       select 1 from public.order_slots s
        where s.id::text = (storage.foldername(p_name))[2]
          and s.holder_id = (select auth.uid())
     )
$$;

-- Lee el dueño de la foto o el cliente del pedido de ese puesto.
create function private.can_read_photo(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.order_slots s
          join public.orders o on o.id = s.order_id
         where s.id::text = (storage.foldername(p_name))[2]
           and o.client_id = (select auth.uid())
      )
$$;

revoke all on function private.can_upload_photo(text), private.can_read_photo(text) from public, anon;
grant execute on function private.can_upload_photo(text), private.can_read_photo(text) to authenticated;

create policy photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and private.can_upload_photo(name));

create policy photos_select_owner_or_client on storage.objects for select to authenticated
  using (bucket_id = 'photos' and private.can_read_photo(name));

-- ---------- Realtime (cambios de filas; respeta RLS) ----------
alter publication supabase_realtime add table public.orders, public.order_slots, public.slot_checks;

-- ---------- process_checks: crea controles, marca perdidos, penaliza ----------
create function public.process_checks()
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_check uuid;
begin
  -- 1) Controles vencidos sin foto: perdidos. 1 perdido = 25 % menos; 2 = pierde todo.
  for r in
    update public.slot_checks set status = 'missed'
     where status = 'pending' and due_at < now()
    returning slot_id
  loop
    update public.order_slots s
       set missed_checks = s.missed_checks + 1,
           penalty_pct = case when s.missed_checks + 1 >= 2 then 1 else 0.25 end
     where s.id = r.slot_id and s.status = 'on_site';
  end loop;

  -- 2) Dos perdidos: puesto incumplido y reembolso al cliente de ese tiempo (+20 %).
  for r in
    update public.order_slots s
       set status = 'failed', finished_at = now(), payout = 0,
           refund = round(o.hours * o.offer_per_hour * 1.2, 2)
      from public.orders o
     where o.id = s.order_id and s.status = 'on_site' and s.missed_checks >= 2
    returning s.order_id, s.refund
  loop
    update public.orders set refunded = refunded + r.refund where id = r.order_id;
  end loop;

  -- 3) Fin del turno: puesto listo, pago con penalización aplicada.
  update public.order_slots s
     set status = 'done', finished_at = now(),
         payout = round(o.hours * o.offer_per_hour * (1 - s.penalty_pct), 2)
    from public.orders o
   where o.id = s.order_id and s.status = 'on_site'
     and now() >= o.start_at + make_interval(hours => o.hours);

  update public.orders o set status = 'done'
   where o.status in ('open', 'in_progress')
     and now() >= o.start_at + make_interval(hours => o.hours);

  -- 4) Nuevos controles (demo: cada 60 s, ventana 60 s; normal: cada 10–15 min, ventana 5 min).
  for r in
    select s.id, s.order_id, s.holder_id, o.is_demo
      from public.order_slots s
      join public.orders o on o.id = s.order_id
     where s.status = 'on_site'
       and s.next_check_at <= now()
       and now() >= o.start_at
       and not exists (select 1 from public.slot_checks c where c.slot_id = s.id and c.status = 'pending')
       for update of s skip locked
  loop
    insert into public.slot_checks (slot_id, order_id, holder_id, due_at)
    values (r.id, r.order_id, r.holder_id,
            now() + case when r.is_demo then interval '60 seconds' else interval '5 minutes' end)
    returning id into v_check;

    update public.order_slots set next_check_at = now() + private.next_check_interval(r.is_demo)
     where id = r.id;

    -- Aviso push al cartelero (la Edge Function valida el control antes de enviar).
    perform net.http_post(
      url := 'https://xaehhxthjldwssqxzbqs.supabase.co/functions/v1/send-push',
      body := jsonb_build_object('check_id', v_check),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end loop;
end $$;

revoke all on function public.process_checks() from public, anon, authenticated;

select cron.schedule('process-checks', '5 seconds', 'select public.process_checks()');
