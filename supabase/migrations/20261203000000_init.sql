-- Wedding Planner: schema, access rules and server functions.
--
-- Access model
--   * No sign-in. Tables are closed to the anon and authenticated roles.
--   * Viewers call get_public_state(): totals only, never names or phones of
--     contributors or guests.
--   * Operators unlock a device with phone + 4 digit PIN (op_unlock) and get a
--     device token. Every op_* function takes that token, checks it here on the
--     server and stamps the change with the operator.
--   * Admins (role = 'admin') also manage operators, event settings, the
--     activity log and restores.
--   * Every change is written to activity_log by trigger and bumps the single
--     row in revisions, which clients watch over Realtime to refetch.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

create table public.event_settings (
  id            int primary key default 1 check (id = 1),
  family_title  text not null default 'Familia ya Sebastian Kinabo',
  couple_names  text not null default 'Emmanuel & Lisa',
  wedding_date  date,
  venue         text not null default '',
  updated_at    timestamptz not null default now()
);
insert into public.event_settings default values;

create table public.operators (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  phone            text not null unique,
  pin_hash         text not null,
  role             text not null default 'operator' check (role in ('admin', 'operator')),
  active           boolean not null default true,
  failed_attempts  int not null default 0,
  locked_until     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.sessions (
  token_hash    text primary key,
  operator_id   uuid not null references public.operators (id) on delete cascade,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  revoked_at    timestamptz
);
create index on public.sessions (operator_id);

create table public.contributors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  phone       text not null default '',
  side        text not null default 'both' check (side in ('groom', 'bride', 'both')),
  group_name  text not null default '',
  pledged     bigint not null default 0 check (pledged >= 0),
  note        text not null default '',
  created_by  uuid references public.operators (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  contributor_id  uuid not null references public.contributors (id),
  amount          bigint not null check (amount > 0),
  paid_on         date not null,
  method          text not null check (method in ('mpesa', 'tigopesa', 'airtel', 'halopesa', 'cash', 'bank', 'other')),
  reference       text not null default '',
  note            text not null default '',
  recorded_by     uuid references public.operators (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index on public.payments (contributor_id);

create table public.budget_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  planned     bigint not null default 0 check (planned >= 0),
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.budget_categories (id),
  vendor       text not null default '',
  amount       bigint not null check (amount > 0),
  spent_on     date not null,
  method       text not null check (method in ('mpesa', 'tigopesa', 'airtel', 'halopesa', 'cash', 'bank', 'other')),
  note         text not null default '',
  recorded_by  uuid references public.operators (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index on public.expenses (category_id);

create table public.notices (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null default '',
  starts_at   timestamptz,
  place       text not null default '',
  pinned      boolean not null default false,
  created_by  uuid references public.operators (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  phase       text not null default '',
  done        boolean not null default false,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.guests (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  side        text not null default 'both' check (side in ('groom', 'bride', 'both')),
  status      text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.activity_log (
  id             bigserial primary key,
  at             timestamptz not null default now(),
  operator_id    uuid,
  operator_name  text,
  action         text not null,
  entity         text not null,
  entity_id      text,
  before         jsonb,
  after          jsonb
);

create table public.revisions (
  id  int primary key default 1 check (id = 1),
  n   bigint not null default 0,
  at  timestamptz not null default now()
);
insert into public.revisions default values;

-- ---------------------------------------------------------------- access

alter table public.event_settings    enable row level security;
alter table public.operators         enable row level security;
alter table public.sessions          enable row level security;
alter table public.contributors      enable row level security;
alter table public.payments          enable row level security;
alter table public.budget_categories enable row level security;
alter table public.expenses          enable row level security;
alter table public.notices           enable row level security;
alter table public.tasks             enable row level security;
alter table public.guests            enable row level security;
alter table public.activity_log      enable row level security;
alter table public.revisions         enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- The revision counter is the only thing anyone may read directly: it carries
-- no data, it only tells open pages that something changed.
grant select on public.revisions to anon, authenticated;
create policy "revision counter is public" on public.revisions for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.revisions;

-- ---------------------------------------------------------------- triggers

create or replace function public.tg_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'pin_hash' end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'pin_hash' end;
  v_noise text[] := array['updated_at', 'failed_attempts', 'locked_until'];
  v_pin_changed boolean := tg_op = 'UPDATE'
    and (to_jsonb(old) ->> 'pin_hash') is distinct from (to_jsonb(new) ->> 'pin_hash');
  v_action text;
begin
  if tg_op = 'UPDATE' then
    -- Ignore writes that change nothing a person would care about
    -- (for example a failed PIN attempt counter).
    if (v_old - v_noise) = (v_new - v_noise) and not v_pin_changed then
      return new;
    end if;
    if v_old ->> 'deleted_at' is null and v_new ->> 'deleted_at' is not null then
      v_action := 'delete';
    elsif v_old ->> 'deleted_at' is not null and v_new ->> 'deleted_at' is null then
      v_action := 'restore';
    elsif v_pin_changed then
      v_action := 'pin_reset';
    else
      v_action := 'update';
    end if;
  elsif tg_op = 'INSERT' then
    v_action := 'create';
  else
    v_action := 'purge';
  end if;

  insert into public.activity_log (operator_id, operator_name, action, entity, entity_id, before, after)
  values (
    nullif(current_setting('app.operator_id', true), '')::uuid,
    nullif(current_setting('app.operator_name', true), ''),
    v_action, tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id'),
    v_old - v_noise, v_new - v_noise
  );
  update public.revisions set n = n + 1, at = now() where id = 1;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['event_settings', 'operators', 'contributors', 'payments', 'budget_categories',
                           'expenses', 'notices', 'tasks', 'guests'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.tg_touch()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.tg_audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

-- Normalise a phone number to digits with the Tanzanian country code:
-- 0712 345 678, +255 712 345 678 and 712345678 all become 255712345678.
create or replace function public.norm_phone(p text) returns text
language plpgsql immutable as $$
declare v text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if v like '0%' and length(v) = 10 then
    v := '255' || substr(v, 2);
  elsif length(v) = 9 and v !~ '^0' then
    v := '255' || v;
  end if;
  return v;
end $$;

create or replace function public._txt(d jsonb, k text, maxlen int, required boolean) returns text
language plpgsql immutable as $$
declare v text := btrim(coalesce(d ->> k, ''));
begin
  if required and v = '' then
    raise exception 'required:%', k;
  end if;
  if length(v) > maxlen then
    raise exception 'too_long:%', k;
  end if;
  return v;
end $$;

create or replace function public._amt(d jsonb, k text, allow_zero boolean) returns bigint
language plpgsql immutable as $$
declare
  raw text := btrim(coalesce(d ->> k, ''));
  v numeric;
begin
  if raw = '' then
    if allow_zero then return 0; end if;
    raise exception 'required:%', k;
  end if;
  begin
    v := regexp_replace(raw, '[, ]', '', 'g')::numeric;
  exception when others then
    raise exception 'invalid_amount:%', k;
  end;
  if v <> trunc(v) or v < 0 or (v = 0 and not allow_zero) or v > 1e13 then
    raise exception 'invalid_amount:%', k;
  end if;
  return v::bigint;
end $$;

create or replace function public._enum(v text, allowed text[], dflt text) returns text
language plpgsql immutable as $$
begin
  v := coalesce(nullif(btrim(v), ''), dflt);
  if not v = any (allowed) then
    raise exception 'invalid_value:%', v;
  end if;
  return v;
end $$;

create or replace function public._today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Dar_es_Salaam')::date $$;

create or replace function public._date(d jsonb, k text) returns date
language plpgsql stable as $$
begin
  if nullif(btrim(coalesce(d ->> k, '')), '') is null then
    return public._today();
  end if;
  return (d ->> k)::date;
exception when others then
  raise exception 'invalid_date:%', k;
end $$;

-- Resolve a device token to its operator, or fail. Marks who is acting so the
-- audit trigger can stamp the change.
create or replace function public._auth(p_token text, p_admin boolean default false) returns public.operators
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators;
  v_hash text := encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
begin
  select o.* into me
  from public.sessions s join public.operators o on o.id = s.operator_id
  where s.token_hash = v_hash and s.revoked_at is null and o.active;
  if not found then
    raise exception 'not_authorized';
  end if;
  if p_admin and me.role <> 'admin' then
    raise exception 'admin_only';
  end if;
  update public.sessions set last_seen_at = now() where token_hash = v_hash;
  perform set_config('app.operator_id', me.id::text, true);
  perform set_config('app.operator_name', me.name, true);
  return me;
end $$;

-- ---------------------------------------------------------------- reads

create or replace function public._public_state() returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (
    select c.id, c.pledged,
           coalesce((select sum(p.amount) from public.payments p
                     where p.contributor_id = c.id and p.deleted_at is null), 0) as received
    from public.contributors c
    where c.deleted_at is null
  ),
  cat as (
    select b.id, b.name, b.planned, b.sort,
           coalesce((select sum(e.amount) from public.expenses e
                     where e.category_id = b.id and e.deleted_at is null), 0) as spent
    from public.budget_categories b
    where b.deleted_at is null
  )
  select jsonb_build_object(
    'settings', (select jsonb_build_object('family_title', family_title, 'couple_names', couple_names,
                                           'wedding_date', wedding_date, 'venue', venue)
                 from public.event_settings where id = 1),
    'totals', (select jsonb_build_object(
                 'pledged',      coalesce(sum(pledged), 0),
                 'received',     coalesce(sum(received), 0),
                 'outstanding',  coalesce(sum(greatest(pledged - received, 0)), 0),
                 'contributors', count(*),
                 'paid_full',    count(*) filter (where pledged > 0 and received >= pledged),
                 'partly',       count(*) filter (where pledged > 0 and received > 0 and received < pledged),
                 'not_paid',     count(*) filter (where pledged > 0 and received = 0),
                 'no_pledge',    count(*) filter (where pledged = 0 and received > 0))
               from c),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'planned', planned,
                                                                'spent', spent, 'sort', sort)
                                             order by sort, name) from cat), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'phase', phase,
                                                           'done', done, 'sort', sort)
                                        order by sort, created_at)
                       from public.tasks where deleted_at is null), '[]'::jsonb),
    'guest_counts', (select jsonb_build_object(
                       'total',     count(*),
                       'confirmed', count(*) filter (where status = 'confirmed'),
                       'pending',   count(*) filter (where status = 'pending'),
                       'declined',  count(*) filter (where status = 'declined'))
                     from public.guests where deleted_at is null),
    'notices', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body,
                                                             'starts_at', starts_at, 'place', place,
                                                             'pinned', pinned, 'created_at', created_at)
                                          order by pinned desc, starts_at nulls last, created_at desc)
                         from public.notices
                         where deleted_at is null
                           and (starts_at is null
                                or (starts_at at time zone 'Africa/Dar_es_Salaam')::date >= public._today())),
                        '[]'::jsonb),
    'revision', (select n from public.revisions where id = 1)
  )
$$;

-- What anyone with the link sees.
create or replace function public.get_public_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select public._public_state()
$$;

-- What an unlocked operator sees: the public state plus the full records.
create or replace function public.get_operator_state(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me public.operators := public._auth(p_token);
begin
  return public._public_state() || jsonb_build_object(
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'role', me.role, 'phone', me.phone),
    'contributors', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'phone', c.phone, 'side', c.side, 'group_name', c.group_name,
        'pledged', c.pledged, 'note', c.note, 'created_at', c.created_at) order by c.name)
      from public.contributors c where c.deleted_at is null), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'contributor_id', p.contributor_id, 'amount', p.amount, 'paid_on', p.paid_on,
        'method', p.method, 'reference', p.reference, 'note', p.note, 'recorded_by', p.recorded_by,
        'created_at', p.created_at) order by p.paid_on desc, p.created_at desc)
      from public.payments p join public.contributors c on c.id = p.contributor_id
      where p.deleted_at is null and c.deleted_at is null), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'category_id', e.category_id, 'vendor', e.vendor, 'amount', e.amount,
        'spent_on', e.spent_on, 'method', e.method, 'note', e.note, 'recorded_by', e.recorded_by,
        'created_at', e.created_at) order by e.spent_on desc, e.created_at desc)
      from public.expenses e join public.budget_categories b on b.id = e.category_id
      where e.deleted_at is null and b.deleted_at is null), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'side', g.side, 'status', g.status) order by g.created_at)
      from public.guests g where g.deleted_at is null), '[]'::jsonb),
    -- Names for "recorded by" filters. Phones and roles only for admins.
    'operators', coalesce((select jsonb_agg(
        case when me.role = 'admin'
             then jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'role', o.role,
                                     'active', o.active, 'locked', coalesce(o.locked_until > now(), false))
             else jsonb_build_object('id', o.id, 'name', o.name)
        end order by o.name)
      from public.operators o), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- unlock / lock

-- Returns {token, operator} or {error}. Errors are returned, not raised, so the
-- failed attempt counter is kept.
create or replace function public.op_unlock(p_phone text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  o public.operators;
  v_token text;
begin
  select * into o from public.operators where phone = public.norm_phone(p_phone) and active;
  if not found then
    perform pg_sleep(0.4);
    return jsonb_build_object('error', 'bad_credentials');
  end if;

  if o.locked_until is not null and o.locked_until > now() then
    return jsonb_build_object('error', 'locked', 'until', o.locked_until);
  end if;
  if o.locked_until is not null then
    update public.operators set failed_attempts = 0, locked_until = null where id = o.id;
    o.failed_attempts := 0;
  end if;

  if o.pin_hash <> crypt(coalesce(p_pin, ''), o.pin_hash) then
    update public.operators
       set failed_attempts = o.failed_attempts + 1,
           locked_until = case when o.failed_attempts + 1 >= 5 then now() + interval '15 minutes' end
     where id = o.id;
    perform pg_sleep(0.4);
    if o.failed_attempts + 1 >= 5 then
      return jsonb_build_object('error', 'locked', 'until', now() + interval '15 minutes');
    end if;
    return jsonb_build_object('error', 'bad_credentials', 'left', 5 - (o.failed_attempts + 1));
  end if;

  update public.operators set failed_attempts = 0, locked_until = null where id = o.id and failed_attempts > 0;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.sessions (token_hash, operator_id) values (encode(digest(v_token, 'sha256'), 'hex'), o.id);
  return jsonb_build_object('token', v_token,
                            'operator', jsonb_build_object('id', o.id, 'name', o.name, 'role', o.role));
end $$;

create or replace function public.op_lock(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  update public.sessions set revoked_at = now()
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and revoked_at is null
$$;

-- ---------------------------------------------------------------- writes

-- Create (no id) or update (with id) one record. Updates merge onto the stored
-- row, so a caller may send only the fields that change.
create or replace function public.op_save(p_token text, p_entity text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token);
  v_id uuid := nullif(p_data ->> 'id', '')::uuid;
  v_old jsonb;
  d jsonb := p_data;
  v_row jsonb;
  v_methods text[] := array['mpesa', 'tigopesa', 'airtel', 'halopesa', 'cash', 'bank', 'other'];
  v_sides text[] := array['groom', 'bride', 'both'];
  v_table text;
begin
  v_table := case p_entity
    when 'contributor' then 'contributors' when 'payment' then 'payments'
    when 'category' then 'budget_categories' when 'expense' then 'expenses'
    when 'notice' then 'notices' when 'task' then 'tasks' when 'guest' then 'guests' end;
  if v_table is null then
    raise exception 'invalid_value:%', p_entity;
  end if;

  if v_id is not null then
    execute format('select to_jsonb(t) from public.%I t where id = $1 and deleted_at is null', v_table)
      into v_old using v_id;
    if v_old is null then
      raise exception 'not_found';
    end if;
    d := v_old || p_data;
  else
    v_id := gen_random_uuid();
  end if;

  case p_entity
  when 'contributor' then
    insert into public.contributors as t (id, name, phone, side, group_name, pledged, note, created_by)
    values (v_id, public._txt(d, 'name', 120, true), public.norm_phone(d ->> 'phone'),
            public._enum(d ->> 'side', v_sides, 'both'), public._txt(d, 'group_name', 60, false),
            public._amt(d, 'pledged', true), public._txt(d, 'note', 500, false), me.id)
    on conflict (id) do update set name = excluded.name, phone = excluded.phone, side = excluded.side,
      group_name = excluded.group_name, pledged = excluded.pledged, note = excluded.note
    returning to_jsonb(t) into v_row;

  when 'payment' then
    if not exists (select 1 from public.contributors
                   where id = (d ->> 'contributor_id')::uuid and deleted_at is null) then
      raise exception 'not_found';
    end if;
    insert into public.payments as t (id, contributor_id, amount, paid_on, method, reference, note, recorded_by)
    values (v_id, (d ->> 'contributor_id')::uuid, public._amt(d, 'amount', false), public._date(d, 'paid_on'),
            public._enum(d ->> 'method', v_methods, 'cash'), public._txt(d, 'reference', 80, false),
            public._txt(d, 'note', 300, false), me.id)
    on conflict (id) do update set contributor_id = excluded.contributor_id, amount = excluded.amount,
      paid_on = excluded.paid_on, method = excluded.method, reference = excluded.reference, note = excluded.note
    returning to_jsonb(t) into v_row;

  when 'category' then
    insert into public.budget_categories as t (id, name, planned, sort)
    values (v_id, public._txt(d, 'name', 60, true), public._amt(d, 'planned', true),
            coalesce((d ->> 'sort')::int,
                     (select coalesce(max(sort), 0) + 1 from public.budget_categories)))
    on conflict (id) do update set name = excluded.name, planned = excluded.planned, sort = excluded.sort
    returning to_jsonb(t) into v_row;

  when 'expense' then
    if not exists (select 1 from public.budget_categories
                   where id = (d ->> 'category_id')::uuid and deleted_at is null) then
      raise exception 'not_found';
    end if;
    insert into public.expenses as t (id, category_id, vendor, amount, spent_on, method, note, recorded_by)
    values (v_id, (d ->> 'category_id')::uuid, public._txt(d, 'vendor', 120, false), public._amt(d, 'amount', false),
            public._date(d, 'spent_on'), public._enum(d ->> 'method', v_methods, 'cash'),
            public._txt(d, 'note', 300, false), me.id)
    on conflict (id) do update set category_id = excluded.category_id, vendor = excluded.vendor,
      amount = excluded.amount, spent_on = excluded.spent_on, method = excluded.method, note = excluded.note
    returning to_jsonb(t) into v_row;

  when 'notice' then
    insert into public.notices as t (id, title, body, starts_at, place, pinned, created_by)
    values (v_id, public._txt(d, 'title', 120, true), public._txt(d, 'body', 280, false),
            nullif(d ->> 'starts_at', '')::timestamptz, public._txt(d, 'place', 120, false),
            coalesce((d ->> 'pinned')::boolean, false), me.id)
    on conflict (id) do update set title = excluded.title, body = excluded.body, starts_at = excluded.starts_at,
      place = excluded.place, pinned = excluded.pinned
    returning to_jsonb(t) into v_row;

  when 'task' then
    insert into public.tasks as t (id, label, phase, done, sort)
    values (v_id, public._txt(d, 'label', 160, true), public._txt(d, 'phase', 60, false),
            coalesce((d ->> 'done')::boolean, false),
            coalesce((d ->> 'sort')::int, (select coalesce(max(sort), 0) + 1 from public.tasks)))
    on conflict (id) do update set label = excluded.label, phase = excluded.phase, done = excluded.done,
      sort = excluded.sort
    returning to_jsonb(t) into v_row;

  when 'guest' then
    insert into public.guests as t (id, name, side, status)
    values (v_id, public._txt(d, 'name', 120, true), public._enum(d ->> 'side', v_sides, 'both'),
            public._enum(d ->> 'status', array['pending', 'confirmed', 'declined'], 'pending'))
    on conflict (id) do update set name = excluded.name, side = excluded.side, status = excluded.status
    returning to_jsonb(t) into v_row;
  end case;

  return v_row;
end $$;

create or replace function public._entity_table(p_entity text) returns text
language sql immutable as $$
  select case p_entity
    when 'contributor' then 'contributors' when 'payment' then 'payments'
    when 'category' then 'budget_categories' when 'expense' then 'expenses'
    when 'notice' then 'notices' when 'task' then 'tasks' when 'guest' then 'guests' end
$$;

-- Soft delete: the record leaves every list and total, and stays restorable.
create or replace function public.op_delete(p_token text, p_entity text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token);
  v_table text := public._entity_table(p_entity);
  v_count int;
begin
  if v_table is null then
    raise exception 'invalid_value:%', p_entity;
  end if;
  if p_entity = 'category' and exists (select 1 from public.expenses
                                       where category_id = p_id and deleted_at is null) then
    raise exception 'category_has_expenses';
  end if;
  execute format('update public.%I set deleted_at = now() where id = $1 and deleted_at is null', v_table) using p_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'not_found';
  end if;
end $$;

-- ---------------------------------------------------------------- admin

create or replace function public.op_restore(p_token text, p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  v_count int;
begin
  if not p_table = any (array['contributors', 'payments', 'budget_categories', 'expenses', 'notices', 'tasks', 'guests']) then
    raise exception 'invalid_value:%', p_table;
  end if;
  execute format('update public.%I set deleted_at = null where id = $1 and deleted_at is not null', p_table) using p_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'not_deleted';
  end if;
end $$;

create or replace function public.op_activity(p_token text, p_before bigint default null, p_limit int default 60)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me public.operators := public._auth(p_token, true);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'operator_name', a.operator_name,
                                        'action', a.action, 'entity', a.entity, 'entity_id', a.entity_id,
                                        'before', a.before, 'after', a.after) order by a.id desc)
    from (select * from public.activity_log
          where p_before is null or id < p_before
          order by id desc limit least(greatest(p_limit, 1), 200)) a
  ), '[]'::jsonb);
end $$;

create or replace function public.op_save_settings(p_token text, p_data jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  d jsonb := (select to_jsonb(s) from public.event_settings s where id = 1) || p_data;
begin
  update public.event_settings
     set family_title = public._txt(d, 'family_title', 80, true),
         couple_names = public._txt(d, 'couple_names', 80, true),
         wedding_date = nullif(d ->> 'wedding_date', '')::date,
         venue        = public._txt(d, 'venue', 120, false)
   where id = 1;
end $$;

-- Add or change an operator. A PIN is required for a new operator; giving a
-- PIN to an existing one resets it and signs out all their devices.
create or replace function public.op_save_operator(p_token text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  v_id uuid := nullif(p_data ->> 'id', '')::uuid;
  v_old jsonb;
  d jsonb := p_data;
  v_pin text := nullif(btrim(coalesce(p_data ->> 'pin', '')), '');
  v_phone text;
  v_role text;
  v_active boolean;
  v_row public.operators;
begin
  if v_pin is not null and v_pin !~ '^\d{4}$' then
    raise exception 'invalid_pin';
  end if;
  if v_id is not null then
    select to_jsonb(o) into v_old from public.operators o where id = v_id;
    if v_old is null then
      raise exception 'not_found';
    end if;
    d := v_old || p_data;
  elsif v_pin is null then
    raise exception 'required:pin';
  end if;

  v_phone := public.norm_phone(d ->> 'phone');
  if length(v_phone) < 9 then
    raise exception 'invalid_phone';
  end if;
  v_role := public._enum(d ->> 'role', array['admin', 'operator'], 'operator');
  v_active := coalesce((d ->> 'active')::boolean, true);

  -- Never leave the event without an active admin.
  if v_id is not null and (v_role <> 'admin' or not v_active)
     and (v_old ->> 'role') = 'admin' and (v_old ->> 'active')::boolean
     and not exists (select 1 from public.operators where role = 'admin' and active and id <> v_id) then
    raise exception 'last_admin';
  end if;

  if exists (select 1 from public.operators where phone = v_phone and id is distinct from v_id) then
    raise exception 'phone_taken';
  end if;

  if v_id is null then
    insert into public.operators (name, phone, pin_hash, role, active)
    values (public._txt(d, 'name', 80, true), v_phone, crypt(v_pin, gen_salt('bf')), v_role, v_active)
    returning * into v_row;
  else
    update public.operators
       set name = public._txt(d, 'name', 80, true), phone = v_phone, role = v_role, active = v_active,
           pin_hash = case when v_pin is not null then crypt(v_pin, gen_salt('bf')) else pin_hash end,
           failed_attempts = case when v_pin is not null then 0 else failed_attempts end,
           locked_until = case when v_pin is not null then null else locked_until end
     where id = v_id
     returning * into v_row;
    if v_pin is not null or not v_active then
      update public.sessions set revoked_at = now() where operator_id = v_id and revoked_at is null;
    end if;
  end if;

  return jsonb_build_object('id', v_row.id, 'name', v_row.name, 'phone', v_row.phone,
                            'role', v_row.role, 'active', v_row.active);
end $$;

-- One-time setup of the first admin. Only callable with the service role key
-- (scripts/seed-admin.mjs), never from the browser.
create or replace function public.seed_admin(p_name text, p_phone text, p_pin text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if coalesce(p_pin, '') !~ '^\d{4}$' then
    raise exception 'invalid_pin';
  end if;
  if length(public.norm_phone(p_phone)) < 9 then
    raise exception 'invalid_phone';
  end if;
  perform set_config('app.operator_name', 'setup script', true);
  insert into public.operators (name, phone, pin_hash, role, active)
  values (btrim(p_name), public.norm_phone(p_phone), crypt(p_pin, gen_salt('bf')), 'admin', true)
  on conflict (phone) do update set name = excluded.name, pin_hash = excluded.pin_hash, role = 'admin',
    active = true, failed_attempts = 0, locked_until = null
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- grants

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.get_public_state()                       to anon, authenticated;
grant execute on function public.get_operator_state(text)                 to anon, authenticated;
grant execute on function public.op_unlock(text, text)                    to anon, authenticated;
grant execute on function public.op_lock(text)                            to anon, authenticated;
grant execute on function public.op_save(text, text, jsonb)               to anon, authenticated;
grant execute on function public.op_delete(text, text, uuid)              to anon, authenticated;
grant execute on function public.op_restore(text, text, uuid)             to anon, authenticated;
grant execute on function public.op_activity(text, bigint, int)           to anon, authenticated;
grant execute on function public.op_save_settings(text, jsonb)            to anon, authenticated;
grant execute on function public.op_save_operator(text, jsonb)            to anon, authenticated;
grant execute on function public.seed_admin(text, text, text)             to service_role;

-- ---------------------------------------------------------------- starting content (from the design)

insert into public.budget_categories (name, sort)
select name, ord from unnest(array['Venue', 'Catering', 'Decor', 'Photo and video', 'Attire',
                                   'MC and music', 'Invitations', 'Transport']) with ordinality as x(name, ord);

insert into public.tasks (label, phase, done, sort)
select label, phase, done, ord from (values
  ('Agree on the overall budget', 'Getting started', false, 1),
  ('Set the wedding date', 'Getting started', false, 2),
  ('Schedule the first committee meeting', 'Getting started', true, 3),
  ('Draft the guest list', 'Getting started', false, 4),
  ('Book the ceremony and reception venue', 'Bookings', false, 5),
  ('Book the caterer', 'Bookings', false, 6),
  ('Book the photographer and videographer', 'Bookings', false, 7),
  ('Choose the decorator', 'Bookings', false, 8),
  ('Book the MC and music', 'Bookings', false, 9),
  ('Print and send the invitation cards', 'Final stretch', false, 10),
  ('Attire fittings', 'Final stretch', false, 11),
  ('Confirm every vendor', 'Final stretch', false, 12),
  ('Final guest headcount', 'Final stretch', false, 13),
  ('Plan the send-off', 'Final stretch', false, 14)
) as x(label, phase, done, ord);

-- Seeding is not an operator action: start the activity log empty.
truncate public.activity_log;
update public.revisions set n = 0;
