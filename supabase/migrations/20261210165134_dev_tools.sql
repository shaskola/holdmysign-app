-- HoldMySign: herramientas de prueba para la cuenta del dueño (contract.ts: DEV_DB).
-- El correo de la cuenta dev NO va en este repo público: se lee del Vault (secreto 'dev_user_email').

create table private.dev_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on private.dev_users from public, anon, authenticated;

create function private.dev_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(trim(decrypted_secret)) from vault.decrypted_secrets where name = 'dev_user_email' limit 1
$$;

insert into private.dev_users (user_id)
select u.id from auth.users u where lower(u.email) = private.dev_email()
on conflict do nothing;

-- Si la cuenta se registra después, entra sola.
create function private.add_dev_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if lower(new.email) = private.dev_email() then
    insert into private.dev_users (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created_dev after insert on auth.users
  for each row execute function private.add_dev_user();

-- ---------- Ayudas ----------
create function private.require_dev()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from private.dev_users d where d.user_id = v_uid) then raise exception 'NOT_DEV'; end if;
  return v_uid;
end $$;

create function private.require_dev_order(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_dev();
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.client_id <> v_uid then raise exception 'NOT_YOUR_ORDER'; end if;
  return o;
end $$;

create function private.require_dev_slot(p_slot_id uuid)
returns public.order_slots language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots;
begin
  select * into s from public.order_slots where id = p_slot_id for update;
  if not found then raise exception 'NOT_YOUR_ORDER'; end if;
  perform private.require_dev_order(s.order_id);
  return s;
end $$;

revoke all on function private.dev_email(), private.add_dev_user(), private.require_dev(),
  private.require_dev_order(uuid), private.require_dev_slot(uuid) from public, anon, authenticated;

-- ---------- RPC ----------
create function private.dev_is_dev()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.dev_users d where d.user_id = (select auth.uid()))
$$;

create function private.dev_trigger_check(p_slot_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots := private.require_dev_slot(p_slot_id);
  v_demo boolean;
  v_check uuid;
begin
  if s.status <> 'on_site' then raise exception 'INVALID_STEP'; end if;
  select id into v_check from public.slot_checks where slot_id = s.id and status = 'pending';
  if v_check is not null then
    return jsonb_build_object('ok', true, 'check_id', v_check, 'created', false);
  end if;

  select is_demo into v_demo from public.orders where id = s.order_id;
  insert into public.slot_checks (slot_id, order_id, holder_id, due_at)
  values (s.id, s.order_id, s.holder_id,
          now() + case when v_demo then interval '60 seconds' else interval '5 minutes' end)
  returning id into v_check;
  update public.order_slots set next_check_at = now() + private.next_check_interval(v_demo) where id = s.id;

  perform net.http_post(
    url := 'https://xaehhxthjldwssqxzbqs.supabase.co/functions/v1/send-push',
    body := jsonb_build_object('check_id', v_check),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return jsonb_build_object('ok', true, 'check_id', v_check, 'created', true);
end $$;

create function private.dev_expire_check(p_slot_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.order_slots := private.require_dev_slot(p_slot_id);
  v_check uuid;
begin
  update public.slot_checks set due_at = now() - interval '1 second'
   where slot_id = s.id and status = 'pending'
  returning id into v_check;
  if v_check is null then raise exception 'NO_PENDING_CHECK'; end if;
  perform public.process_checks(); -- lo marca perdido y penaliza ya, sin esperar al cron
  return jsonb_build_object('ok', true, 'check_id', v_check);
end $$;

create function private.dev_advance_order(p_order_id uuid, p_minutes int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := private.require_dev_order(p_order_id);
  v_shift interval;
begin
  if p_minutes is null or p_minutes not between 1 and 240 then raise exception 'INVALID_MINUTES'; end if;
  v_shift := make_interval(mins => p_minutes);
  update public.orders set start_at = start_at - v_shift where id = o.id;
  update public.order_slots
     set next_check_at = next_check_at - v_shift, on_site_at = on_site_at - v_shift
   where order_id = o.id and status in ('accepted', 'picked_up', 'on_site');
  update public.slot_checks set due_at = due_at - v_shift where order_id = o.id and status = 'pending';
  return jsonb_build_object('ok', true, 'start_at', o.start_at - v_shift);
end $$;

create function private.dev_set_demo(p_order_id uuid, p_demo boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := private.require_dev_order(p_order_id);
begin
  if p_demo is null then raise exception 'INVALID_DEMO'; end if;
  update public.orders set is_demo = p_demo where id = o.id;
  if p_demo then
    update public.order_slots set next_check_at = least(next_check_at, now() + interval '60 seconds')
     where order_id = o.id and status = 'on_site';
  end if;
  return jsonb_build_object('ok', true, 'is_demo', p_demo);
end $$;

create function private.dev_skip_print(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := private.require_dev_order(p_order_id);
begin
  update public.orders set start_at = least(start_at, now()) where id = o.id;
  update public.order_slots
     set next_check_at = least(next_check_at, now() + private.next_check_interval(o.is_demo))
   where order_id = o.id and status = 'on_site';
  return jsonb_build_object('ok', true, 'start_at', least(o.start_at, now()));
end $$;

revoke all on function private.dev_is_dev(), private.dev_trigger_check(uuid), private.dev_expire_check(uuid),
  private.dev_advance_order(uuid, int), private.dev_set_demo(uuid, boolean), private.dev_skip_print(uuid)
  from public, anon;
grant execute on function private.dev_is_dev(), private.dev_trigger_check(uuid), private.dev_expire_check(uuid),
  private.dev_advance_order(uuid, int), private.dev_set_demo(uuid, boolean), private.dev_skip_print(uuid)
  to authenticated;

-- ---------- Envoltorios públicos (SECURITY INVOKER) ----------
create function public.dev_is_dev()
returns boolean language sql security invoker set search_path = '' as $$ select private.dev_is_dev() $$;

create function public.dev_trigger_check(p_slot_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.dev_trigger_check(p_slot_id) $$;

create function public.dev_expire_check(p_slot_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.dev_expire_check(p_slot_id) $$;

create function public.dev_advance_order(p_order_id uuid, p_minutes int)
returns jsonb language sql security invoker set search_path = '' as $$ select private.dev_advance_order(p_order_id, p_minutes) $$;

create function public.dev_set_demo(p_order_id uuid, p_demo boolean)
returns jsonb language sql security invoker set search_path = '' as $$ select private.dev_set_demo(p_order_id, p_demo) $$;

create function public.dev_skip_print(p_order_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.dev_skip_print(p_order_id) $$;

revoke all on function public.dev_is_dev(), public.dev_trigger_check(uuid), public.dev_expire_check(uuid),
  public.dev_advance_order(uuid, int), public.dev_set_demo(uuid, boolean), public.dev_skip_print(uuid)
  from public, anon;
grant execute on function public.dev_is_dev(), public.dev_trigger_check(uuid), public.dev_expire_check(uuid),
  public.dev_advance_order(uuid, int), public.dev_set_demo(uuid, boolean), public.dev_skip_print(uuid)
  to authenticated;
