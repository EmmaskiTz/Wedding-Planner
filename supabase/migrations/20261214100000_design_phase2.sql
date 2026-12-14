-- Phase 2 of the night sky design: the data the design shows that the app did
-- not keep yet.
--
-- * Guests: phone, group, party size (everyone on one card) and card sent.
-- * Pledges: when the contributor was last reminded on WhatsApp.
-- * Checklist: a task may name the budget line it pays for, and carry a short
--   note that the Budget page shows under that line.
-- * Budget rules: a line may be planned as a share of the other lines
--   (for example Contingency at 10%), and expenses on a line with no budget
--   can be moved to another line in one go.
-- * Settings: the currency label, the warning for spending with no budget
--   line, the pledge reminder message, and a custom monogram seal.

-- ---------------------------------------------------------------- columns

alter table public.guests add column phone text not null default '';
alter table public.guests add column group_name text not null default '';
alter table public.guests add column party_size int not null default 1 check (party_size between 1 and 50);
alter table public.guests add column card_sent boolean not null default false;

alter table public.contributors add column last_reminded_at timestamptz;

alter table public.tasks add column category_id uuid references public.budget_categories (id) on delete set null;
alter table public.tasks add column note text not null default '';

-- Null means a fixed amount (planned). A share is of the lines without a rule.
alter table public.budget_categories add column rule_pct numeric(5, 2)
  check (rule_pct is null or (rule_pct > 0 and rule_pct <= 50));

alter table public.event_settings add column currency text not null default 'TZS' check (currency in ('TZS', 'USD'));
alter table public.event_settings add column warn_unbudgeted boolean not null default true;
-- Empty means the built-in message.
alter table public.event_settings add column reminder_template text not null default '';
-- A small picture as a data URL; null means the E and L seal that ships with the app.
alter table public.event_settings add column monogram text;
-- Goes up on every change, so phones fetch the picture only when it changed.
alter table public.event_settings add column monogram_v int not null default 0;

-- ---------------------------------------------------------------- audit

-- Same as before, but the monogram picture stays out of the activity log
-- (monogram_v still records that it changed).
create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'pin_hash' - 'monogram' end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'pin_hash' - 'monogram' end;
  v_noise text[] := array['updated_at', 'failed_attempts', 'locked_until'];
  v_pin_changed boolean := tg_op = 'UPDATE'
    and (to_jsonb(old) ->> 'pin_hash') is distinct from (to_jsonb(new) ->> 'pin_hash');
  v_action text;
begin
  if tg_op = 'UPDATE' then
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

-- ---------------------------------------------------------------- helpers

create or replace function public._bool(d jsonb, k text, dflt boolean) returns boolean
language plpgsql immutable as $$
begin
  if nullif(btrim(coalesce(d ->> k, '')), '') is null then
    return dflt;
  end if;
  return (d ->> k)::boolean;
exception when others then
  raise exception 'invalid:%', k;
end $$;

create or replace function public._int(d jsonb, k text, lo int, hi int, dflt int) returns int
language plpgsql immutable as $$
declare v int;
begin
  if nullif(btrim(coalesce(d ->> k, '')), '') is null then
    return dflt;
  end if;
  begin
    v := (d ->> k)::int;
  exception when others then
    raise exception 'invalid:%', k;
  end;
  if v < lo or v > hi then
    raise exception 'invalid:%', k;
  end if;
  return v;
end $$;

-- A budget rule share: empty means none, otherwise above 0 and at most 50.
create or replace function public._rule_pct(d jsonb, k text) returns numeric
language plpgsql immutable as $$
declare v numeric;
begin
  if nullif(btrim(coalesce(d ->> k, '')), '') is null then
    return null;
  end if;
  begin
    v := round(replace(d ->> k, ',', '.')::numeric, 2);
  exception when others then
    raise exception 'invalid:%', k;
  end;
  if v <= 0 or v > 50 then
    raise exception 'invalid:%', k;
  end if;
  return v;
end $$;

revoke execute on function public._bool(jsonb, text, boolean) from public, anon, authenticated;
revoke execute on function public._int(jsonb, text, int, int, int) from public, anon, authenticated;
revoke execute on function public._rule_pct(jsonb, text) from public, anon, authenticated;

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
  base as (
    select coalesce(sum(planned), 0) as fixed
    from public.budget_categories
    where deleted_at is null and rule_pct is null
  ),
  cat as (
    select b.id, b.name, b.sort, b.rule_pct,
           case when b.rule_pct is null then b.planned
                else round((select fixed from base) * b.rule_pct / 100)::bigint end as planned,
           coalesce((select sum(e.amount) from public.expenses e
                     where e.category_id = b.id and e.deleted_at is null), 0) as spent
    from public.budget_categories b
    where b.deleted_at is null
  )
  select jsonb_build_object(
    'settings', (select jsonb_build_object('family_title', family_title, 'couple_names', couple_names,
                                           'wedding_date', wedding_date, 'deadline_date', deadline_date,
                                           'venue', venue, 'bride_side', bride_side,
                                           'currency', currency, 'warn_unbudgeted', warn_unbudgeted,
                                           'monogram_v', case when monogram is null then 0 else monogram_v end)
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
                                                                'spent', spent, 'sort', sort, 'rule_pct', rule_pct)
                                             order by sort, name) from cat), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'phase', phase,
                                                           'done', done, 'sort', sort,
                                                           'due_date', due_date, 'done_at', done_at,
                                                           'category_id', category_id, 'note', note)
                                        order by sort, created_at)
                       from public.tasks where deleted_at is null), '[]'::jsonb),
    -- Invitations (rows) and people (party sizes added up).
    'guest_counts', (select jsonb_build_object(
                       'total',            count(*),
                       'confirmed',        count(*) filter (where status = 'confirmed'),
                       'pending',          count(*) filter (where status = 'pending'),
                       'declined',         count(*) filter (where status = 'declined'),
                       'people',           coalesce(sum(party_size), 0),
                       'people_confirmed', coalesce(sum(party_size) filter (where status = 'confirmed'), 0),
                       'people_pending',   coalesce(sum(party_size) filter (where status = 'pending'), 0),
                       'people_declined',  coalesce(sum(party_size) filter (where status = 'declined'), 0),
                       'cards_sent',       count(*) filter (where card_sent))
                     from public.guests where deleted_at is null),
    'notices', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body,
                                                             'starts_at', starts_at, 'place', place,
                                                             'pinned', pinned, 'created_at', created_at,
                                                             'done', done, 'done_at', done_at)
                                          order by done, pinned desc, starts_at nulls last, created_at desc)
                         from public.notices
                         where deleted_at is null),
                        '[]'::jsonb),
    'revision', (select n from public.revisions where id = 1)
  )
$$;

create or replace function public.get_operator_state(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me public.operators := public._auth(p_token);
begin
  return public._public_state() || jsonb_build_object(
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'role', me.role, 'phone', me.phone),
    'reminder_template', (select reminder_template from public.event_settings where id = 1),
    'contributors', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'phone', c.phone, 'side', c.side, 'group_name', c.group_name,
        'pledged', c.pledged, 'note', c.note, 'created_at', c.created_at,
        'last_reminded_at', c.last_reminded_at) order by c.name)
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
        'id', g.id, 'name', g.name, 'side', g.side, 'status', g.status, 'phone', g.phone,
        'group_name', g.group_name, 'party_size', g.party_size, 'card_sent', g.card_sent) order by g.created_at)
      from public.guests g where g.deleted_at is null), '[]'::jsonb),
    'operators', coalesce((select jsonb_agg(
        case when me.role = 'admin'
             then jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'role', o.role,
                                     'active', o.active, 'locked', coalesce(o.locked_until > now(), false))
             else jsonb_build_object('id', o.id, 'name', o.name)
        end order by o.name)
      from public.operators o), '[]'::jsonb)
  );
end $$;

-- The custom seal, fetched apart from the state so it is not sent on every refresh.
create or replace function public.get_monogram() returns text
language sql stable security definer set search_path = public as $$
  select monogram from public.event_settings where id = 1
$$;

-- ---------------------------------------------------------------- writes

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
  v_cat uuid;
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
    insert into public.budget_categories as t (id, name, planned, sort, rule_pct)
    values (v_id, public._txt(d, 'name', 60, true), public._amt(d, 'planned', true),
            coalesce((d ->> 'sort')::int,
                     (select coalesce(max(sort), 0) + 1 from public.budget_categories)),
            public._rule_pct(d, 'rule_pct'))
    on conflict (id) do update set name = excluded.name, planned = excluded.planned, sort = excluded.sort,
      rule_pct = excluded.rule_pct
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
    insert into public.notices as t (id, title, body, starts_at, place, pinned, done, done_at, created_by)
    values (v_id, public._txt(d, 'title', 120, true), public._txt(d, 'body', 280, false),
            nullif(d ->> 'starts_at', '')::timestamptz, public._txt(d, 'place', 120, false),
            coalesce((d ->> 'pinned')::boolean, false), coalesce((d ->> 'done')::boolean, false),
            case when coalesce((d ->> 'done')::boolean, false) then now() end, me.id)
    on conflict (id) do update set title = excluded.title, body = excluded.body, starts_at = excluded.starts_at,
      place = excluded.place, pinned = excluded.pinned, done = excluded.done,
      done_at = case when excluded.done then coalesce(t.done_at, now()) end
    returning to_jsonb(t) into v_row;

  when 'task' then
    -- A budget line that is gone (or never was) leaves the task unlinked
    -- rather than failing, so ticking an old task still works.
    begin
      v_cat := nullif(d ->> 'category_id', '')::uuid;
    exception when others then
      raise exception 'invalid:category_id';
    end;
    if v_cat is not null and not exists (select 1 from public.budget_categories
                                         where id = v_cat and deleted_at is null) then
      v_cat := null;
    end if;
    insert into public.tasks as t (id, label, phase, done, sort, due_date, done_at, category_id, note)
    values (v_id, public._txt(d, 'label', 160, true), public._txt(d, 'phase', 60, false),
            coalesce((d ->> 'done')::boolean, false),
            coalesce((d ->> 'sort')::int, (select coalesce(max(sort), 0) + 1 from public.tasks)),
            public._date_opt(d, 'due_date'),
            case when coalesce((d ->> 'done')::boolean, false) then now() end,
            v_cat, public._txt(d, 'note', 160, false))
    on conflict (id) do update set label = excluded.label, phase = excluded.phase, done = excluded.done,
      sort = excluded.sort, due_date = excluded.due_date,
      done_at = case when excluded.done then coalesce(t.done_at, now()) end,
      category_id = excluded.category_id, note = excluded.note
    returning to_jsonb(t) into v_row;

  when 'guest' then
    insert into public.guests as t (id, name, side, status, phone, group_name, party_size, card_sent)
    values (v_id, public._txt(d, 'name', 120, true), public._enum(d ->> 'side', v_sides, 'both'),
            public._enum(d ->> 'status', array['pending', 'confirmed', 'declined'], 'pending'),
            public.norm_phone(d ->> 'phone'), public._txt(d, 'group_name', 60, false),
            public._int(d, 'party_size', 1, 50, 1), public._bool(d, 'card_sent', false))
    on conflict (id) do update set name = excluded.name, side = excluded.side, status = excluded.status,
      phone = excluded.phone, group_name = excluded.group_name, party_size = excluded.party_size,
      card_sent = excluded.card_sent
    returning to_jsonb(t) into v_row;
  end case;

  return v_row;
end $$;

-- Stamp a contributor as reminded now (the WhatsApp message was opened).
create or replace function public.op_mark_reminded(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare me public.operators := public._auth(p_token);
begin
  update public.contributors set last_reminded_at = now() where id = p_id and deleted_at is null;
  if not found then
    raise exception 'not_found';
  end if;
end $$;

-- Move every expense on one budget line to another (for example spending
-- with no budget line into Contingency). Returns how many moved.
create or replace function public.op_move_expenses(p_token text, p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token);
  v_count int;
begin
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'invalid:category_id';
  end if;
  if (select count(*) from public.budget_categories where id in (p_from, p_to) and deleted_at is null) <> 2 then
    raise exception 'not_found';
  end if;
  update public.expenses set category_id = p_to where category_id = p_from and deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.op_save_settings(p_token text, p_data jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  d jsonb := (select to_jsonb(s) - 'monogram' from public.event_settings s where id = 1) || p_data;
  v_wedding date;
  v_deadline date;
begin
  begin
    v_wedding := nullif(btrim(coalesce(d ->> 'wedding_date', '')), '')::date;
  exception when others then
    raise exception 'invalid_date:wedding_date';
  end;
  begin
    v_deadline := nullif(btrim(coalesce(d ->> 'deadline_date', '')), '')::date;
  exception when others then
    raise exception 'invalid_date:deadline_date';
  end;
  if v_deadline is not null and v_wedding is not null and v_deadline > v_wedding then
    raise exception 'deadline_after_wedding';
  end if;
  update public.event_settings
     set family_title      = public._txt(d, 'family_title', 80, true),
         couple_names      = public._txt(d, 'couple_names', 80, true),
         wedding_date      = v_wedding,
         deadline_date     = v_deadline,
         venue             = public._txt(d, 'venue', 120, false),
         bride_side        = public._bool(d, 'bride_side', false),
         currency          = public._enum(d ->> 'currency', array['TZS', 'USD'], 'TZS'),
         warn_unbudgeted   = public._bool(d, 'warn_unbudgeted', true),
         reminder_template = public._txt(d, 'reminder_template', 1000, false)
   where id = 1;
end $$;

-- Set the monogram seal (a PNG, JPEG or WebP data URL, kept small by the
-- app), or clear it to go back to the E and L seal.
create or replace function public.op_set_monogram(p_token text, p_image text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  v text := nullif(btrim(coalesce(p_image, '')), '');
begin
  if v is not null and (length(v) > 200000
                        or v !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$') then
    raise exception 'invalid:monogram';
  end if;
  update public.event_settings set monogram = v, monogram_v = monogram_v + 1 where id = 1;
end $$;

-- ---------------------------------------------------------------- grants

revoke all on function public.get_monogram() from public, anon, authenticated;
revoke all on function public.op_mark_reminded(text, uuid) from public, anon, authenticated;
revoke all on function public.op_move_expenses(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.op_set_monogram(text, text) from public, anon, authenticated;
grant execute on function public.get_monogram() to anon, authenticated;
grant execute on function public.op_mark_reminded(text, uuid) to anon, authenticated;
grant execute on function public.op_move_expenses(text, uuid, uuid) to anon, authenticated;
grant execute on function public.op_set_monogram(text, text) to anon, authenticated;
