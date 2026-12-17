-- Server-owned subscription state.
--
-- RevenueCat posts every store event to the revenuecat-webhook function, which
-- hands it to apply_store_event(). The function is the only writer: it records
-- the raw event once (RevenueCat retries reuse the event id), then moves the
-- user's entitlement forward, never backward, so late or out-of-order
-- deliveries cannot undo a newer state.
--
-- The app reads its own row to gate server features. The client SDK stays the
-- source for the paywall UI; this table is the source for anything the server
-- must enforce.

create table public.store_events (
  id text primary key,
  type text not null,
  app_user_id text not null,
  user_id uuid references auth.users (id) on delete set null,
  environment text not null check (environment in ('SANDBOX', 'PRODUCTION')),
  event_timestamp_ms bigint not null,
  outcome text not null default 'pending',
  payload jsonb not null,
  received_at timestamptz not null default now()
);

create index store_events_user_idx on public.store_events (user_id, event_timestamp_ms desc);

create table public.entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  entitlement_id text not null,
  status text not null check (status in ('trial', 'active', 'cancelled', 'grace', 'expired', 'refunded')),
  product_id text not null,
  period_type text not null,
  store text,
  environment text not null,
  will_renew boolean not null,
  expires_at timestamptz,
  last_event_id text not null references public.store_events (id),
  last_event_ms bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, entitlement_id)
);

alter table public.store_events enable row level security;
alter table public.entitlements enable row level security;

-- No policies on store_events: only the service role (which bypasses RLS) touches it.
revoke all on public.store_events from anon, authenticated;

create policy "Users read their own entitlements"
  on public.entitlements for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete, truncate on public.entitlements from anon, authenticated;

-- Maps a RevenueCat app user id to a Supabase user. The app logs in to
-- RevenueCat with the Supabase user id; anonymous purchases made before login
-- arrive with the real id in `aliases`.
create function public.resolve_store_user (p_event jsonb)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from (
    select p_event ->> 'app_user_id' as candidate, 0 as rank
    union all
    select value, 1 from jsonb_array_elements_text(coalesce(p_event -> 'aliases', '[]'::jsonb))
  ) c
  join auth.users u
    on c.candidate ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   and u.id = c.candidate::uuid
  order by c.rank
  limit 1
$$;

-- The status an event leaves an entitlement in, or null when the event does
-- not change entitlement state on its own.
create function public.status_for_store_event (p_event jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_event ->> 'type'
    when 'INITIAL_PURCHASE' then case when p_event ->> 'period_type' = 'TRIAL' then 'trial' else 'active' end
    when 'RENEWAL' then case when p_event ->> 'period_type' = 'TRIAL' then 'trial' else 'active' end
    when 'UNCANCELLATION' then case when p_event ->> 'period_type' = 'TRIAL' then 'trial' else 'active' end
    when 'NON_RENEWING_PURCHASE' then 'active'
    when 'SUBSCRIPTION_EXTENDED' then case when p_event ->> 'period_type' = 'TRIAL' then 'trial' else 'active' end
    when 'TEMPORARY_ENTITLEMENT_GRANT' then 'active'
    when 'REFUND_REVERSED' then 'active'
    -- A refund arrives as a cancellation issued by customer support.
    when 'CANCELLATION' then case when p_event ->> 'cancel_reason' = 'CUSTOMER_SUPPORT' then 'refunded' else 'cancelled' end
    -- Pausing (Google Play) takes effect at the end of the paid period.
    when 'SUBSCRIPTION_PAUSED' then 'cancelled'
    -- With a grace period the store keeps access open past the failed charge.
    when 'BILLING_ISSUE' then case
      when (p_event ->> 'expiration_at_ms')::bigint > (p_event ->> 'event_timestamp_ms')::bigint then 'grace'
      else 'expired'
    end
    when 'EXPIRATION' then 'expired'
    else null
  end
$$;

create function public.apply_store_event (p_event jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := p_event ->> 'id';
  v_ms bigint := (p_event ->> 'event_timestamp_ms')::bigint;
  v_user uuid;
  v_status text;
  v_outcome text;
  v_entitlement text;
  v_changed int := 0;
  v_rows int;
begin
  if v_id is null or v_ms is null or p_event ->> 'type' is null or p_event ->> 'app_user_id' is null then
    raise exception 'store event is missing id, type, app_user_id or event_timestamp_ms' using errcode = '22023';
  end if;

  v_user := public.resolve_store_user(p_event);

  insert into public.store_events (id, type, app_user_id, user_id, environment, event_timestamp_ms, payload)
  values (v_id, p_event ->> 'type', p_event ->> 'app_user_id', v_user, coalesce(p_event ->> 'environment', 'PRODUCTION'), v_ms, p_event)
  on conflict (id) do nothing;

  if not found then
    return 'duplicate';
  end if;

  v_status := public.status_for_store_event(p_event);

  if v_status is null then
    v_outcome := 'ignored';
  elsif v_user is null then
    v_outcome := 'unlinked';
  elsif jsonb_typeof(p_event -> 'entitlement_ids') is distinct from 'array'
     or jsonb_array_length(p_event -> 'entitlement_ids') = 0 then
    v_outcome := 'ignored';
  else
    for v_entitlement in select jsonb_array_elements_text(p_event -> 'entitlement_ids') loop
      insert into public.entitlements as e (
        user_id, entitlement_id, status, product_id, period_type, store, environment,
        will_renew, expires_at, last_event_id, last_event_ms
      )
      values (
        v_user,
        v_entitlement,
        v_status,
        p_event ->> 'product_id',
        coalesce(p_event ->> 'period_type', 'NORMAL'),
        p_event ->> 'store',
        coalesce(p_event ->> 'environment', 'PRODUCTION'),
        v_status in ('trial', 'active', 'grace') and p_event ->> 'type' <> 'NON_RENEWING_PURCHASE',
        to_timestamp((p_event ->> 'expiration_at_ms')::bigint / 1000.0),
        v_id,
        v_ms
      )
      on conflict (user_id, entitlement_id) do update
        set status = excluded.status,
            product_id = excluded.product_id,
            period_type = excluded.period_type,
            store = excluded.store,
            environment = excluded.environment,
            will_renew = excluded.will_renew,
            expires_at = excluded.expires_at,
            last_event_id = excluded.last_event_id,
            last_event_ms = excluded.last_event_ms,
            updated_at = now()
        -- Never let an older event overwrite a newer one.
        where e.last_event_ms <= excluded.last_event_ms;
      get diagnostics v_rows = row_count;
      v_changed := v_changed + v_rows;
    end loop;
    v_outcome := case when v_changed > 0 then 'applied' else 'stale' end;
  end if;

  update public.store_events set outcome = v_outcome where id = v_id;
  return v_outcome;
end;
$$;

revoke execute on function public.apply_store_event (jsonb) from public, anon, authenticated;
revoke execute on function public.resolve_store_user (jsonb) from public, anon, authenticated;
grant execute on function public.apply_store_event (jsonb) to service_role;

-- What the app and other functions call to gate a feature.
create function public.has_entitlement (p_entitlement text default 'pro')
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.entitlements
    where user_id = (select auth.uid())
      and entitlement_id = p_entitlement
      and status in ('trial', 'active', 'cancelled', 'grace')
      and (expires_at is null or expires_at > now())
  )
$$;
