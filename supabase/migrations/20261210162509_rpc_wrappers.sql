-- HoldMySign: la lógica security definer vive en el esquema private (no expuesto).
-- En public quedan envoltorios SECURITY INVOKER con los mismos nombres del contrato.
-- authenticated tiene USAGE en private y EXECUTE sólo en estas funciones.

alter function public.set_role(text, text, text) set schema private;
alter function public.create_order(text, text, double precision, double precision, int, text, text, text[], int, numeric, timestamptz, boolean) set schema private;
alter function public.set_availability(boolean, double precision, double precision) set schema private;
alter function public.nearby_orders(double precision, double precision) set schema private;
alter function public.accept_slot(uuid) set schema private;
alter function public.confirm_pickup(uuid, text) set schema private;
alter function public.confirm_arrival(uuid, double precision, double precision, text) set schema private;
alter function public.submit_check(uuid, double precision, double precision, text) set schema private;
alter function public.coverage_public() set schema private;

create function public.set_role(p_role text, p_full_name text default null, p_phone text default null)
returns void language sql security invoker set search_path = '' as $$
  select private.set_role(p_role, p_full_name, p_phone)
$$;

create function public.create_order(
  p_place_name text, p_address text, p_lat double precision, p_lng double precision, p_radius_m int,
  p_stand_hint text, p_message text, p_format_codes text[], p_hours int, p_offer_per_hour numeric,
  p_start_at timestamptz default null, p_is_demo boolean default false
)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.create_order(p_place_name, p_address, p_lat, p_lng, p_radius_m, p_stand_hint, p_message,
                              p_format_codes, p_hours, p_offer_per_hour, p_start_at, p_is_demo)
$$;

create function public.set_availability(
  p_available boolean, p_lat double precision default null, p_lng double precision default null
)
returns void language sql security invoker set search_path = '' as $$
  select private.set_availability(p_available, p_lat, p_lng)
$$;

create function public.nearby_orders(p_lat double precision, p_lng double precision)
returns table (
  order_id uuid, slot_id uuid, distance_m double precision, place_name text, address text,
  lat double precision, lng double precision, radius_m int, stand_hint text, message text,
  start_at timestamptz, hours int, offer_per_hour numeric, payout numeric, open_slots int, formats text,
  print_shop_name text, print_shop_lat double precision, print_shop_lng double precision, is_demo boolean
)
language sql security invoker set search_path = '' as $$
  select * from private.nearby_orders(p_lat, p_lng)
$$;

create function public.accept_slot(p_slot_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.accept_slot(p_slot_id)
$$;

create function public.confirm_pickup(p_slot_id uuid, p_photo_path text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.confirm_pickup(p_slot_id, p_photo_path)
$$;

create function public.confirm_arrival(p_slot_id uuid, p_lat double precision, p_lng double precision, p_photo_path text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.confirm_arrival(p_slot_id, p_lat, p_lng, p_photo_path)
$$;

create function public.submit_check(p_check_id uuid, p_lat double precision, p_lng double precision, p_photo_path text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.submit_check(p_check_id, p_lat, p_lng, p_photo_path)
$$;

create function public.coverage_public()
returns table (lat double precision, lng double precision)
language sql security invoker set search_path = '' as $$
  select * from private.coverage_public()
$$;

-- coverage_public es pública (página /cobertura): anon necesita entrar a private sólo para esa función.
grant usage on schema private to anon;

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
