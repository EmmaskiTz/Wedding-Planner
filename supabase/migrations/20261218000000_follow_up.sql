-- Who follows up a pledge for collection (for example Emma, Suzy, Samantha or
-- Mama). A pledge can have more than one person, so it is a list of names.
-- Operators only: viewers still see totals only.

alter table public.contributors add column follow_up text[] not null default '{}';

-- A list of short names from a JSON array (or one string split on commas and
-- slashes). Blanks and repeats go; at most 4 names of at most 40 characters.
create or replace function public._names(d jsonb, k text) returns text[]
language plpgsql immutable as $$
declare
  v jsonb := d -> k;
  raw text[];
  out text[] := '{}';
  n text;
begin
  if v is null or v = 'null'::jsonb then
    return '{}';
  elsif jsonb_typeof(v) = 'array' then
    select coalesce(array_agg(x), '{}') into raw from jsonb_array_elements_text(v) x;
  elsif jsonb_typeof(v) = 'string' then
    raw := regexp_split_to_array(v #>> '{}', '\s*[,/]\s*');
  else
    raise exception 'invalid:%', k;
  end if;
  foreach n in array raw loop
    n := regexp_replace(btrim(n), '\s+', ' ', 'g');
    continue when n = '';
    if length(n) > 40 then
      raise exception 'too_long:%', k;
    end if;
    if not exists (select 1 from unnest(out) o where lower(o) = lower(n)) then
      out := out || n;
    end if;
  end loop;
  if cardinality(out) > 4 then
    raise exception 'invalid:%', k;
  end if;
  return out;
end $$;

revoke execute on function public._names(jsonb, text) from public, anon, authenticated;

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
        'last_reminded_at', c.last_reminded_at, 'follow_up', to_jsonb(c.follow_up)) order by c.name)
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
    insert into public.contributors as t (id, name, phone, side, group_name, pledged, note, follow_up, created_by)
    values (v_id, public._txt(d, 'name', 120, true), public.norm_phone(d ->> 'phone'),
            public._enum(d ->> 'side', v_sides, 'both'), public._txt(d, 'group_name', 60, false),
            public._amt(d, 'pledged', true), public._txt(d, 'note', 500, false),
            public._names(d, 'follow_up'), me.id)
    on conflict (id) do update set name = excluded.name, phone = excluded.phone, side = excluded.side,
      group_name = excluded.group_name, pledged = excluded.pledged, note = excluded.note,
      follow_up = excluded.follow_up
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
