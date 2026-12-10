-- HoldMySign: el cliente revisa cada foto (aprobar, pedir otra, reportar) y puede cancelar.
-- Nombres en src/lib/contract.ts (REVIEW_DB). Lógica security definer en private; envoltorios en public.

-- ---------- Columnas y estados ----------
alter table public.order_slots
  add column pickup_review_status text check (pickup_review_status in ('pending', 'approved', 'rejected', 'reported')),
  add column pickup_review_note text check (char_length(pickup_review_note) <= 200),
  add column pickup_reviewed_at timestamptz,
  add column arrival_review_status text check (arrival_review_status in ('pending', 'approved', 'rejected', 'reported')),
  add column arrival_review_note text check (char_length(arrival_review_note) <= 200),
  add column arrival_reviewed_at timestamptz,
  add column cancel_reason text check (char_length(cancel_reason) <= 200);

alter table public.order_slots drop constraint order_slots_status_check;
alter table public.order_slots add constraint order_slots_status_check
  check (status in ('open', 'accepted', 'picked_up', 'on_site', 'done', 'failed', 'cancelled'));

alter table public.slot_checks
  add column review_status text check (review_status in ('pending', 'approved', 'rejected', 'reported')),
  add column review_note text check (char_length(review_note) <= 200),
  add column reviewed_at timestamptz;

-- ---------- Avisos push por eventos (los envía send-push con { event_id }) ----------
create table public.push_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  slot_id uuid references public.order_slots(id) on delete cascade,
  title text not null,
  body text not null,
  url text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index push_events_user_idx on public.push_events (user_id);
create index push_events_slot_idx on public.push_events (slot_id);
alter table public.push_events enable row level security; -- sin políticas: sólo la clave de servicio
revoke all on public.push_events from anon, authenticated;

create function private.notify_holder(p_user uuid, p_slot uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_user is null then return; end if;
  insert into public.push_events (user_id, slot_id, title, body, url)
  values (p_user, p_slot, p_title, p_body, '/cartelero/puesto/' || p_slot::text)
  returning id into v_id;
  perform net.http_post(
    url := 'https://xaehhxthjldwssqxzbqs.supabase.co/functions/v1/send-push',
    body := jsonb_build_object('event_id', v_id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
end $$;

-- Cierra un puesto: pago por el tiempo trabajado (con penalización) y reembolso del resto (+20 %).
create function private.close_slot(p_slot_id uuid, p_status text, p_reason text, p_pay_worked boolean)
returns numeric language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots;
  o public.orders;
  v_labor numeric; v_frac numeric := 0; v_refund numeric;
begin
  select * into s from public.order_slots where id = p_slot_id for update;
  select * into o from public.orders where id = s.order_id for update;
  v_labor := o.hours * o.offer_per_hour;
  if p_pay_worked and s.status = 'on_site' then
    v_frac := least(1, greatest(0,
      extract(epoch from now() - greatest(o.start_at, s.on_site_at)) / (o.hours * 3600.0)));
  end if;
  v_refund := round(v_labor * (1 - v_frac) * 1.2, 2);
  update public.order_slots
     set status = p_status, cancel_reason = p_reason, finished_at = now(), next_check_at = null,
         payout = round(v_labor * v_frac * (1 - penalty_pct), 2), refund = v_refund
   where id = p_slot_id;
  update public.orders set refunded = refunded + v_refund where id = o.id;
  return v_refund;
end $$;

create function private.require_order_client_slot(p_slot_id uuid)
returns public.order_slots language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('client');
  s public.order_slots;
begin
  select * into s from public.order_slots where id = p_slot_id for update;
  if not found or not exists (select 1 from public.orders o where o.id = s.order_id and o.client_id = v_uid) then
    raise exception 'NOT_YOUR_ORDER';
  end if;
  if s.status in ('done', 'failed', 'cancelled') then raise exception 'SLOT_CLOSED'; end if;
  return s;
end $$;

revoke all on function private.notify_holder(uuid, uuid, text, text), private.close_slot(uuid, text, text, boolean),
  private.require_order_client_slot(uuid) from public, anon, authenticated;

-- ---------- Subir foto deja la revisión en 'pending' ----------
create or replace function private.confirm_pickup(p_slot_id uuid, p_photo_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_slot public.order_slots;
begin
  select * into v_slot from public.order_slots where id = p_slot_id for update;
  if not found or v_slot.holder_id is distinct from v_uid then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_slot.status <> 'accepted' then raise exception 'INVALID_STEP'; end if;
  if not private.photo_ok(p_photo_path, v_uid, p_slot_id) then raise exception 'PHOTO_MISSING'; end if;

  update public.order_slots
     set status = 'picked_up', picked_up_at = now(), pickup_photo_path = p_photo_path,
         pickup_review_status = 'pending', pickup_review_note = null, pickup_reviewed_at = null
   where id = p_slot_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.confirm_arrival(
  p_slot_id uuid, p_lat double precision, p_lng double precision, p_photo_path text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_slot public.order_slots;
  v_order public.orders;
  v_dist double precision;
begin
  select * into v_slot from public.order_slots where id = p_slot_id for update;
  if not found or v_slot.holder_id is distinct from v_uid then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_slot.status <> 'picked_up' then raise exception 'INVALID_STEP'; end if;
  if not private.photo_ok(p_photo_path, v_uid, p_slot_id) then raise exception 'PHOTO_MISSING'; end if;
  if p_lat is null or p_lng is null then raise exception 'INVALID_LOCATION'; end if;

  select * into v_order from public.orders where id = v_slot.order_id;
  v_dist := extensions.st_distance(v_order.location, private.point(p_lat, p_lng));

  if v_dist > v_order.radius_m + 15 then
    return jsonb_build_object('ok', false, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
  end if;

  update public.order_slots
     set status = 'on_site', on_site_at = now(), arrival_photo_path = p_photo_path,
         arrival_distance_m = v_dist,
         arrival_review_status = 'pending', arrival_review_note = null, arrival_reviewed_at = null,
         next_check_at = greatest(now(), v_order.start_at) + private.next_check_interval(v_order.is_demo)
   where id = p_slot_id;
  return jsonb_build_object('ok', true, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
end $$;

create or replace function private.submit_check(
  p_check_id uuid, p_lat double precision, p_lng double precision, p_photo_path text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_check public.slot_checks;
  v_order public.orders;
  v_dist double precision;
begin
  select * into v_check from public.slot_checks where id = p_check_id for update;
  if not found or v_check.holder_id is distinct from v_uid then raise exception 'NOT_YOUR_CHECK'; end if;
  if v_check.status <> 'pending' then raise exception 'CHECK_CLOSED'; end if;
  if v_check.due_at < now() then raise exception 'CHECK_EXPIRED'; end if;
  if not exists (select 1 from public.order_slots s where s.id = v_check.slot_id and s.status = 'on_site') then
    raise exception 'SLOT_CLOSED';
  end if;
  if not private.photo_ok(p_photo_path, v_uid, v_check.slot_id) then raise exception 'PHOTO_MISSING'; end if;
  if p_lat is null or p_lng is null then raise exception 'INVALID_LOCATION'; end if;

  select * into v_order from public.orders where id = v_check.order_id;
  v_dist := extensions.st_distance(v_order.location, private.point(p_lat, p_lng));

  if v_dist > v_order.radius_m + 15 then
    return jsonb_build_object('ok', false, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
  end if;

  update public.slot_checks
     set status = 'passed', submitted_at = now(), photo_path = p_photo_path, distance_m = v_dist,
         review_status = 'pending', review_note = null, reviewed_at = null
   where id = p_check_id;
  return jsonb_build_object('ok', true, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
end $$;

-- ---------- review_photo ----------
create function private.review_photo(
  p_slot_id uuid, p_kind text, p_check_id uuid, p_decision text, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots := private.require_order_client_slot(p_slot_id);
  c public.slot_checks;
  v_note text := left(nullif(trim(p_note), ''), 200);
  v_demo boolean;
begin
  if p_decision is null or p_decision not in ('approve', 'reject') then raise exception 'INVALID_DECISION'; end if;

  if p_kind = 'pickup' then
    if s.pickup_photo_path is null then raise exception 'PHOTO_MISSING'; end if;
    if s.pickup_review_status is distinct from 'pending' then raise exception 'ALREADY_REVIEWED'; end if;
    if p_decision = 'approve' then
      update public.order_slots set pickup_review_status = 'approved', pickup_reviewed_at = now() where id = s.id;
    else
      if s.status <> 'picked_up' then raise exception 'INVALID_STEP'; end if;
      update public.order_slots
         set status = 'accepted', pickup_photo_path = null, picked_up_at = null,
             pickup_review_status = 'rejected', pickup_review_note = v_note, pickup_reviewed_at = now()
       where id = s.id;
    end if;

  elsif p_kind = 'arrival' then
    if s.arrival_photo_path is null then raise exception 'PHOTO_MISSING'; end if;
    if s.arrival_review_status is distinct from 'pending' then raise exception 'ALREADY_REVIEWED'; end if;
    if p_decision = 'approve' then
      update public.order_slots set arrival_review_status = 'approved', arrival_reviewed_at = now() where id = s.id;
    else
      if s.status <> 'on_site' then raise exception 'INVALID_STEP'; end if;
      update public.order_slots
         set status = 'picked_up', arrival_photo_path = null, arrival_distance_m = null, on_site_at = null,
             next_check_at = null,
             arrival_review_status = 'rejected', arrival_review_note = v_note, arrival_reviewed_at = now()
       where id = s.id;
    end if;

  elsif p_kind = 'check' then
    select * into c from public.slot_checks where id = p_check_id and slot_id = s.id for update;
    if not found or c.photo_path is null then raise exception 'PHOTO_MISSING'; end if;
    if c.review_status is distinct from 'pending' then raise exception 'ALREADY_REVIEWED'; end if;
    if p_decision = 'approve' then
      update public.slot_checks set review_status = 'approved', reviewed_at = now() where id = c.id;
    else
      if s.status <> 'on_site' then raise exception 'INVALID_STEP'; end if;
      select is_demo into v_demo from public.orders where id = s.order_id;
      update public.slot_checks
         set status = 'pending', photo_path = null, submitted_at = null, distance_m = null,
             due_at = now() + case when v_demo then interval '60 seconds' else interval '5 minutes' end,
             review_status = 'rejected', review_note = v_note, reviewed_at = now()
       where id = c.id;
    end if;

  else
    raise exception 'INVALID_KIND';
  end if;

  if p_decision = 'reject' then
    perform private.notify_holder(s.holder_id, s.id, '📸 El cliente pidió otra foto',
      'El cliente pidió otra foto' || coalesce(': ' || v_note, '.'));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- report_slot: foto falsa ----------
create function private.report_slot(p_slot_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots := private.require_order_client_slot(p_slot_id);
  v_note text := left(nullif(trim(p_reason), ''), 200);
  v_refund numeric;
begin
  if s.pickup_photo_path is null and s.arrival_photo_path is null
     and not exists (select 1 from public.slot_checks c where c.slot_id = s.id and c.photo_path is not null) then
    raise exception 'PHOTO_MISSING';
  end if;

  -- Se marcan como reportadas las fotos que el cliente aún no aprobó.
  update public.order_slots
     set pickup_review_status = case when pickup_photo_path is not null and pickup_review_status is distinct from 'approved'
                                     then 'reported' else pickup_review_status end,
         pickup_review_note = case when pickup_photo_path is not null and pickup_review_status is distinct from 'approved'
                                   then v_note else pickup_review_note end,
         arrival_review_status = case when arrival_photo_path is not null and arrival_review_status is distinct from 'approved'
                                      then 'reported' else arrival_review_status end,
         arrival_review_note = case when arrival_photo_path is not null and arrival_review_status is distinct from 'approved'
                                    then v_note else arrival_review_note end
   where id = s.id;
  update public.slot_checks
     set review_status = 'reported', review_note = v_note, reviewed_at = now()
   where slot_id = s.id and photo_path is not null and review_status is distinct from 'approved';

  v_refund := private.close_slot(s.id, 'failed', 'reported', false);
  perform private.notify_holder(s.holder_id, s.id, '❌ Tu puesto fue cancelado',
    'El cliente reportó tu foto. El puesto fue cancelado.');
  return jsonb_build_object('ok', true, 'refund', v_refund);
end $$;

-- ---------- cancel_slot / cancel_order ----------
create function private.cancel_slot(p_slot_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots := private.require_order_client_slot(p_slot_id);
  v_refund numeric;
begin
  v_refund := private.close_slot(s.id, 'cancelled', 'client_cancelled', true);
  perform private.notify_holder(s.holder_id, s.id, '❌ Tu puesto fue cancelado', 'El cliente canceló este puesto.');
  -- Si ya no queda ningún puesto activo y ninguno terminó, el pedido queda cancelado.
  update public.orders o set status = 'cancelled'
   where o.id = s.order_id
     and not exists (select 1 from public.order_slots x where x.order_id = o.id and x.status not in ('cancelled', 'failed'));
  return jsonb_build_object('ok', true, 'refund', v_refund);
end $$;

create function private.cancel_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('client');
  o public.orders;
  r record;
  v_refund numeric := 0;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.client_id <> v_uid then raise exception 'NOT_YOUR_ORDER'; end if;
  if o.status in ('done', 'cancelled') then raise exception 'ORDER_CLOSED'; end if;

  for r in select id, holder_id from public.order_slots
            where order_id = o.id and status in ('open', 'accepted', 'picked_up', 'on_site')
  loop
    v_refund := v_refund + private.close_slot(r.id, 'cancelled', 'client_cancelled', true);
    perform private.notify_holder(r.holder_id, r.id, '❌ Tu puesto fue cancelado', 'El cliente canceló este puesto.');
  end loop;

  update public.orders set status = 'cancelled' where id = o.id;
  return jsonb_build_object('ok', true, 'refund', v_refund);
end $$;

revoke all on function private.review_photo(uuid, text, uuid, text, text), private.report_slot(uuid, text),
  private.cancel_slot(uuid), private.cancel_order(uuid) from public, anon;
grant execute on function private.review_photo(uuid, text, uuid, text, text), private.report_slot(uuid, text),
  private.cancel_slot(uuid), private.cancel_order(uuid) to authenticated;

-- ---------- Envoltorios públicos (SECURITY INVOKER) ----------
create function public.review_photo(
  p_slot_id uuid, p_kind text, p_check_id uuid, p_decision text, p_note text default null
)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.review_photo(p_slot_id, p_kind, p_check_id, p_decision, p_note)
$$;

create function public.report_slot(p_slot_id uuid, p_reason text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.report_slot(p_slot_id, p_reason)
$$;

create function public.cancel_slot(p_slot_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.cancel_slot(p_slot_id)
$$;

create function public.cancel_order(p_order_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.cancel_order(p_order_id)
$$;

revoke all on function public.review_photo(uuid, text, uuid, text, text), public.report_slot(uuid, text),
  public.cancel_slot(uuid), public.cancel_order(uuid) from public, anon;
grant execute on function public.review_photo(uuid, text, uuid, text, text), public.report_slot(uuid, text),
  public.cancel_slot(uuid), public.cancel_order(uuid) to authenticated;
