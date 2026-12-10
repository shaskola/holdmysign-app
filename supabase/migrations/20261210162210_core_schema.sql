-- HoldMySign: esquema base, RLS y datos semilla.
-- Nombres tomados de src/lib/contract.ts (DB.tables).

create extension if not exists postgis with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------- Tablas ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text check (role in ('client', 'holder')),
  full_name text check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 30),
  created_at timestamptz not null default now()
);

create table public.print_shops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  lat double precision not null,
  lng double precision not null,
  location extensions.geography(Point, 4326) not null
);

create table public.sign_formats (
  code text primary key,
  name text not null,
  size text not null,
  people_min int not null,
  people_max int not null,
  price numeric(10, 2) not null,
  print_hours int not null,
  sort int not null
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  is_demo boolean not null default false,
  place_name text not null check (char_length(place_name) <= 120),
  address text check (char_length(address) <= 200),
  lat double precision not null,
  lng double precision not null,
  location extensions.geography(Point, 4326) not null,
  radius_m int not null check (radius_m in (20, 50, 100)),
  stand_hint text check (char_length(stand_hint) <= 120),
  message text not null check (char_length(message) between 1 and 40),
  start_at timestamptz not null,
  hours int not null check (hours between 1 and 4),
  offer_per_hour numeric(10, 2) not null check (offer_per_hour between 5 and 30),
  people int not null,
  print_total numeric(10, 2) not null,
  labor_total numeric(10, 2) not null,
  subtotal numeric(10, 2) not null,
  commission numeric(10, 2) not null,
  total numeric(10, 2) not null,
  refunded numeric(10, 2) not null default 0,
  print_shop_id uuid references public.print_shops(id),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);

create table public.order_signs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  format_code text not null references public.sign_formats(code),
  position int not null
);

create table public.order_slots (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_sign_id uuid not null references public.order_signs(id) on delete cascade,
  holder_id uuid references public.profiles(id),
  status text not null default 'open'
    check (status in ('open', 'accepted', 'picked_up', 'on_site', 'done', 'failed')),
  accepted_at timestamptz,
  picked_up_at timestamptz,
  on_site_at timestamptz,
  finished_at timestamptz,
  pickup_photo_path text,
  arrival_photo_path text,
  arrival_distance_m double precision,
  missed_checks int not null default 0,
  penalty_pct numeric(4, 2) not null default 0,
  payout numeric(10, 2),
  refund numeric(10, 2) not null default 0,
  next_check_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.slot_checks (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.order_slots(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  holder_id uuid not null references public.profiles(id),
  status text not null default 'pending' check (status in ('pending', 'passed', 'missed')),
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  submitted_at timestamptz,
  photo_path text,
  distance_m double precision,
  pushed_at timestamptz
);

create table public.holder_status (
  holder_id uuid primary key references public.profiles(id) on delete cascade,
  available boolean not null default false,
  notifications_enabled boolean not null default false,
  approx_lat double precision,
  approx_lng double precision,
  approx_location extensions.geography(Point, 4326),
  updated_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  endpoint text not null check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

-- ---------- Índices ----------
create index print_shops_location_idx on public.print_shops using gist (location);
create index orders_client_idx on public.orders (client_id);
create index orders_print_shop_idx on public.orders (print_shop_id);
create index orders_location_idx on public.orders using gist (location);
create index order_signs_order_idx on public.order_signs (order_id);
create index order_signs_format_idx on public.order_signs (format_code);
create index order_slots_order_idx on public.order_slots (order_id);
create index order_slots_sign_idx on public.order_slots (order_sign_id);
create index order_slots_holder_idx on public.order_slots (holder_id);
create unique index order_slots_one_per_holder on public.order_slots (order_id, holder_id) where holder_id is not null;
create index slot_checks_slot_idx on public.slot_checks (slot_id);
create index slot_checks_order_idx on public.slot_checks (order_id);
create index slot_checks_holder_idx on public.slot_checks (holder_id);
create index slot_checks_pending_idx on public.slot_checks (due_at) where status = 'pending';

-- ---------- Ayudas (esquema privado, no expuesto por la API) ----------
create function private.point(p_lat double precision, p_lng double precision)
returns extensions.geography language sql immutable set search_path = '' as $$
  select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
$$;

create function private.is_order_client(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = p_order_id and o.client_id = (select auth.uid()))
$$;

create function private.is_order_holder(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.order_slots s where s.order_id = p_order_id and s.holder_id = (select auth.uid()))
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_order_client(uuid), private.is_order_holder(uuid) to authenticated;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.print_shops enable row level security;
alter table public.sign_formats enable row level security;
alter table public.orders enable row level security;
alter table public.order_signs enable row level security;
alter table public.order_slots enable row level security;
alter table public.slot_checks enable row level security;
alter table public.holder_status enable row level security;
alter table public.push_subscriptions enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy print_shops_read on public.print_shops for select to anon, authenticated using (true);
create policy sign_formats_read on public.sign_formats for select to anon, authenticated using (true);

create policy orders_select on public.orders for select to authenticated
  using (client_id = (select auth.uid()) or private.is_order_holder(id));

create policy order_signs_select on public.order_signs for select to authenticated
  using (private.is_order_client(order_id) or private.is_order_holder(order_id));

create policy order_slots_select on public.order_slots for select to authenticated
  using (holder_id = (select auth.uid()) or private.is_order_client(order_id));

create policy slot_checks_select on public.slot_checks for select to authenticated
  using (holder_id = (select auth.uid()) or private.is_order_client(order_id));

create policy holder_status_select_own on public.holder_status for select to authenticated
  using (holder_id = (select auth.uid()));

create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_insert_own on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy push_subscriptions_update_own on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Permisos: sólo lectura; todo cambio de estado va por RPC.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant select on public.sign_formats, public.print_shops to anon;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert, update, delete on public.push_subscriptions to authenticated;

-- ---------- Alta de usuario: crea el perfil ----------
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
begin
  if v_role is not null and v_role not in ('client', 'holder') then
    v_role := null;
  end if;
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    v_role,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
    left(new.raw_user_meta_data ->> 'phone', 30)
  );
  if v_role = 'holder' then
    insert into public.holder_status (holder_id) values (new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Notificaciones activas = el cartelero tiene al menos una suscripción push.
create function private.sync_notifications()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := coalesce(new.user_id, old.user_id);
begin
  update public.holder_status h
     set notifications_enabled = exists (select 1 from public.push_subscriptions p where p.user_id = v_user),
         updated_at = now()
   where h.holder_id = v_user;
  return null;
end $$;

create trigger push_subscriptions_sync after insert or delete on public.push_subscriptions
  for each row execute function private.sync_notifications();

revoke all on function private.handle_new_user(), private.sync_notifications() from public, anon, authenticated;

-- ---------- Semilla (contract.ts: FORMATS y PLACES) ----------
insert into public.sign_formats (code, name, size, people_min, people_max, price, print_hours, sort) values
  ('hand',   'Cartel de mano',   '42 × 60 cm',   1, 1,  8,  1, 1),
  ('handle', 'Cartel con mango', '60 × 90 cm',   1, 1, 15,  2, 2),
  ('large',  'Cartel grande',    '100 × 150 cm', 2, 2, 30,  4, 3),
  ('banner', 'Banner largo',     '300 × 80 cm',  2, 2, 40, 24, 4),
  ('giant',  'Pancarta gigante', '500 × 100 cm', 3, 4, 70, 48, 5);

insert into public.print_shops (name, lat, lng, location) values
  ('Imprenta Aliada Centro', -0.9473, -80.7225, private.point(-0.9473, -80.7225)),
  ('Imprenta Aliada Umiña',  -0.956,  -80.742,  private.point(-0.956, -80.742));
