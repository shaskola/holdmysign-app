-- HoldMySign: RPC del flujo. Todo cambio de estado pasa por aquí (security definer).
-- Errores: se lanzan con el código en el mensaje (p. ej. 'SLOT_TAKEN'); la pantalla los traduce.

-- ---------- Ayudas privadas ----------
create function private.require_role(p_role text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.role = p_role) then
    raise exception 'WRONG_ROLE';
  end if;
  return v_uid;
end $$;

-- La foto debe existir en el bucket photos bajo {uid}/{slot_id}/…
create function private.photo_ok(p_path text, p_uid uuid, p_slot_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_path is not null
     and p_path like p_uid::text || '/' || p_slot_id::text || '/%'
     and exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = p_path)
$$;

create function private.next_check_interval(p_is_demo boolean)
returns interval language sql volatile set search_path = '' as $$
  select case when p_is_demo then interval '60 seconds'
              else make_interval(secs => 600 + floor(random() * 301)) end
$$;

revoke all on function private.require_role(text), private.photo_ok(text, uuid, uuid),
  private.next_check_interval(boolean) from public, anon, authenticated;

-- ---------- set_role: rol único, una sola vez ----------
create function public.set_role(p_role text, p_full_name text default null, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_role is null or p_role not in ('client', 'holder') then raise exception 'INVALID_ROLE'; end if;

  select role into v_current from public.profiles where id = v_uid for update;
  if not found then
    insert into public.profiles (id) values (v_uid);
  elsif v_current is not null and v_current <> p_role then
    raise exception 'ROLE_ALREADY_SET';
  end if;

  update public.profiles
     set role = p_role,
         full_name = coalesce(left(nullif(trim(p_full_name), ''), 120), full_name),
         phone = coalesce(left(nullif(trim(p_phone), ''), 30), phone)
   where id = v_uid;

  if p_role = 'holder' then
    insert into public.holder_status (holder_id) values (v_uid) on conflict (holder_id) do nothing;
  end if;
end $$;

-- ---------- create_order: precio igual que priceOrder() ----------
create function public.create_order(
  p_place_name text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_radius_m int,
  p_stand_hint text,
  p_message text,
  p_format_codes text[],
  p_hours int,
  p_offer_per_hour numeric,
  p_start_at timestamptz default null,
  p_is_demo boolean default false
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('client');
  v_count int; v_print numeric; v_people int; v_print_hours int;
  v_labor numeric; v_subtotal numeric; v_commission numeric; v_total numeric;
  v_start timestamptz; v_ready timestamptz; v_loc extensions.geography;
  v_shop uuid; v_order uuid; v_sign uuid; r record;
begin
  if p_format_codes is null or cardinality(p_format_codes) = 0 then raise exception 'NO_FORMATS'; end if;
  if p_hours is null or p_hours not between 1 and 4 then raise exception 'INVALID_HOURS'; end if;
  if p_offer_per_hour is null or p_offer_per_hour not between 5 and 30 then raise exception 'INVALID_OFFER'; end if;
  if p_radius_m is null or p_radius_m not in (20, 50, 100) then raise exception 'INVALID_RADIUS'; end if;
  if p_message is null or char_length(trim(p_message)) not between 1 and 40 then raise exception 'INVALID_MESSAGE'; end if;
  if p_lat is null or p_lng is null then raise exception 'INVALID_LOCATION'; end if;

  select count(*), sum(f.price), sum(f.people_min), max(f.print_hours)
    into v_count, v_print, v_people, v_print_hours
    from unnest(p_format_codes) c(code)
    join public.sign_formats f on f.code = c.code;
  if v_count <> cardinality(p_format_codes) then raise exception 'INVALID_FORMAT'; end if;
  if v_people > 5 then raise exception 'TOO_MANY_PEOPLE'; end if;

  v_labor := p_hours * p_offer_per_hour * v_people;
  v_subtotal := v_print + v_labor;
  v_commission := round(v_subtotal * 0.2, 2);
  v_total := v_subtotal + v_commission;

  v_ready := now() + make_interval(hours => v_print_hours);
  v_start := coalesce(p_start_at, case when p_is_demo then now() else v_ready end);
  -- 5 minutos de gracia por el tiempo entre elegir la hora y pagar.
  if not p_is_demo and v_start < v_ready - interval '5 minutes' then raise exception 'START_TOO_SOON'; end if;

  v_loc := private.point(p_lat, p_lng);
  select s.id into v_shop from public.print_shops s
   order by extensions.st_distance(s.location, v_loc) limit 1;

  insert into public.orders (
    client_id, is_demo, place_name, address, lat, lng, location, radius_m, stand_hint, message,
    start_at, hours, offer_per_hour, people, print_total, labor_total, subtotal, commission, total, print_shop_id
  ) values (
    v_uid, coalesce(p_is_demo, false), left(coalesce(nullif(trim(p_place_name), ''), 'Punto'), 120),
    left(p_address, 200), p_lat, p_lng, v_loc, p_radius_m, left(p_stand_hint, 120), trim(p_message),
    v_start, p_hours, p_offer_per_hour, v_people, v_print, v_labor, v_subtotal, v_commission, v_total, v_shop
  ) returning id into v_order;

  for r in
    select c.code, c.ord, f.people_min
      from unnest(p_format_codes) with ordinality c(code, ord)
      join public.sign_formats f on f.code = c.code
     order by c.ord
  loop
    insert into public.order_signs (order_id, format_code, position)
    values (v_order, r.code, r.ord) returning id into v_sign;
    insert into public.order_slots (order_id, order_sign_id)
    select v_order, v_sign from generate_series(1, r.people_min);
  end loop;

  return jsonb_build_object('order_id', v_order, 'total', v_total, 'start_at', v_start);
end $$;

-- ---------- set_availability: exige notificaciones activas ----------
create function public.set_availability(
  p_available boolean,
  p_lat double precision default null,
  p_lng double precision default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_notif boolean;
  v_lat double precision := round(p_lat::numeric, 3)::double precision; -- aproximada (~100 m)
  v_lng double precision := round(p_lng::numeric, 3)::double precision;
begin
  insert into public.holder_status (holder_id) values (v_uid) on conflict (holder_id) do nothing;
  select notifications_enabled into v_notif from public.holder_status where holder_id = v_uid for update;
  if p_available and not v_notif then raise exception 'PUSH_REQUIRED'; end if;

  update public.holder_status
     set available = p_available,
         approx_lat = coalesce(v_lat, approx_lat),
         approx_lng = coalesce(v_lng, approx_lng),
         approx_location = case when v_lat is not null and v_lng is not null
                                then private.point(v_lat, v_lng) else approx_location end,
         updated_at = now()
   where holder_id = v_uid;
end $$;

-- ---------- nearby_orders: pedidos con puestos libres, por distancia ----------
create function public.nearby_orders(p_lat double precision, p_lng double precision)
returns table (
  order_id uuid,
  slot_id uuid,
  distance_m double precision,
  place_name text,
  address text,
  lat double precision,
  lng double precision,
  radius_m int,
  stand_hint text,
  message text,
  start_at timestamptz,
  hours int,
  offer_per_hour numeric,
  payout numeric,
  open_slots int,
  formats text,
  print_shop_name text,
  print_shop_lat double precision,
  print_shop_lng double precision,
  is_demo boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_here extensions.geography := private.point(p_lat, p_lng);
begin
  return query
  select o.id,
         (select s.id from public.order_slots s
           where s.order_id = o.id and s.status = 'open' and s.holder_id is null
           order by s.created_at, s.id limit 1),
         round(extensions.st_distance(o.location, v_here)::numeric, 0)::double precision,
         o.place_name, o.address, o.lat, o.lng, o.radius_m, o.stand_hint, o.message,
         o.start_at, o.hours, o.offer_per_hour, (o.hours * o.offer_per_hour)::numeric,
         (select count(*)::int from public.order_slots s
           where s.order_id = o.id and s.status = 'open' and s.holder_id is null),
         (select string_agg(f.name, ', ' order by g.position)
            from public.order_signs g join public.sign_formats f on f.code = g.format_code
           where g.order_id = o.id),
         ps.name, ps.lat, ps.lng, o.is_demo
    from public.orders o
    left join public.print_shops ps on ps.id = o.print_shop_id
   where o.status in ('open', 'in_progress')
     and o.start_at + make_interval(hours => o.hours) > now()
     and extensions.st_dwithin(o.location, v_here, 30000)
     and exists (select 1 from public.order_slots s
                  where s.order_id = o.id and s.status = 'open' and s.holder_id is null)
     and not exists (select 1 from public.order_slots s
                      where s.order_id = o.id and s.holder_id = v_uid)
   order by extensions.st_distance(o.location, v_here)
   limit 50;
end $$;

-- ---------- accept_slot: atómico ----------
create function public.accept_slot(p_slot_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('holder');
  v_order uuid;
  v_id uuid;
begin
  select s.order_id into v_order from public.order_slots s where s.id = p_slot_id;
  if v_order is null then raise exception 'SLOT_NOT_FOUND'; end if;

  begin
    update public.order_slots s
       set holder_id = v_uid, status = 'accepted', accepted_at = now()
      from public.orders o
     where s.id = p_slot_id
       and s.holder_id is null
       and s.status = 'open'
       and o.id = s.order_id
       and o.status in ('open', 'in_progress')
    returning s.id into v_id;
  exception when unique_violation then
    raise exception 'ALREADY_IN_ORDER';
  end;

  if v_id is null then raise exception 'SLOT_TAKEN'; end if;

  update public.orders set status = 'in_progress' where id = v_order and status = 'open';
  return jsonb_build_object('ok', true, 'slot_id', v_id, 'order_id', v_order);
end $$;

-- ---------- confirm_pickup: exige foto subida ----------
create function public.confirm_pickup(p_slot_id uuid, p_photo_path text)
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
     set status = 'picked_up', picked_up_at = now(), pickup_photo_path = p_photo_path
   where id = p_slot_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- confirm_arrival: foto + distancia medida por la base ----------
create function public.confirm_arrival(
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
         next_check_at = greatest(now(), v_order.start_at) + private.next_check_interval(v_order.is_demo)
   where id = p_slot_id;
  return jsonb_build_object('ok', true, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
end $$;

-- ---------- submit_check: igual que la llegada ----------
create function public.submit_check(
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
  if not private.photo_ok(p_photo_path, v_uid, v_check.slot_id) then raise exception 'PHOTO_MISSING'; end if;
  if p_lat is null or p_lng is null then raise exception 'INVALID_LOCATION'; end if;

  select * into v_order from public.orders where id = v_check.order_id;
  v_dist := extensions.st_distance(v_order.location, private.point(p_lat, p_lng));

  if v_dist > v_order.radius_m + 15 then
    return jsonb_build_object('ok', false, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
  end if;

  update public.slot_checks
     set status = 'passed', submitted_at = now(), photo_path = p_photo_path, distance_m = v_dist
   where id = p_check_id;
  return jsonb_build_object('ok', true, 'distance_m', round(v_dist::numeric, 0), 'radius_m', v_order.radius_m);
end $$;

-- ---------- coverage_public: carteleros disponibles, ubicación aproximada (~1 km) ----------
create function public.coverage_public()
returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select round(h.approx_lat::numeric, 2)::double precision, round(h.approx_lng::numeric, 2)::double precision
    from public.holder_status h
   where h.available and h.approx_lat is not null and h.updated_at > now() - interval '12 hours'
$$;

-- ---------- Permisos de ejecución ----------
revoke all on function public.set_role(text, text, text) from public, anon;
revoke all on function public.create_order(text, text, double precision, double precision, int, text, text, text[], int, numeric, timestamptz, boolean) from public, anon;
revoke all on function public.set_availability(boolean, double precision, double precision) from public, anon;
revoke all on function public.nearby_orders(double precision, double precision) from public, anon;
revoke all on function public.accept_slot(uuid) from public, anon;
revoke all on function public.confirm_pickup(uuid, text) from public, anon;
revoke all on function public.confirm_arrival(uuid, double precision, double precision, text) from public, anon;
revoke all on function public.submit_check(uuid, double precision, double precision, text) from public, anon;
revoke all on function public.coverage_public() from public;

grant execute on function public.set_role(text, text, text) to authenticated;
grant execute on function public.create_order(text, text, double precision, double precision, int, text, text, text[], int, numeric, timestamptz, boolean) to authenticated;
grant execute on function public.set_availability(boolean, double precision, double precision) to authenticated;
grant execute on function public.nearby_orders(double precision, double precision) to authenticated;
grant execute on function public.accept_slot(uuid) to authenticated;
grant execute on function public.confirm_pickup(uuid, text) to authenticated;
grant execute on function public.confirm_arrival(uuid, double precision, double precision, text) to authenticated;
grant execute on function public.submit_check(uuid, double precision, double precision, text) to authenticated;
grant execute on function public.coverage_public() to anon, authenticated;
