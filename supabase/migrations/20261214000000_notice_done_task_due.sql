-- Notices can be marked done, and checklist tasks get an optional due date.
--
-- * A notice stays on the home page until someone marks it done, even after
--   its date (it then shows as overdue). Done notices move to a folded list.
-- * Tasks may carry a due date; pending ones count the days to it.
-- * done_at records when a notice or task was marked done, for "recently
--   completed" lists. It is cleared when the mark is taken off.

alter table public.notices add column done boolean not null default false;
alter table public.notices add column done_at timestamptz;
alter table public.tasks add column due_date date;
alter table public.tasks add column done_at timestamptz;

-- Notices whose date had already passed were hidden until now. Keep them out of
-- the way by filing them as done, rather than bringing them back as overdue.
update public.notices
   set done = true, done_at = coalesce(starts_at, now())
 where deleted_at is null
   and starts_at is not null
   and (starts_at at time zone 'Africa/Dar_es_Salaam')::date < public._today();

-- Tasks already ticked count as completed when they were last changed.
update public.tasks set done_at = updated_at where done and done_at is null;

-- An optional date: empty means none (unlike _date, which defaults to today).
create or replace function public._date_opt(d jsonb, k text) returns date
language plpgsql immutable as $$
begin
  if nullif(btrim(coalesce(d ->> k, '')), '') is null then
    return null;
  end if;
  return (d ->> k)::date;
exception when others then
  raise exception 'invalid_date:%', k;
end $$;
revoke execute on function public._date_opt(jsonb, text) from public, anon, authenticated;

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
                                           'wedding_date', wedding_date, 'deadline_date', deadline_date,
                                           'venue', venue, 'bride_side', bride_side)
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
                                                           'done', done, 'sort', sort,
                                                           'due_date', due_date, 'done_at', done_at)
                                        order by sort, created_at)
                       from public.tasks where deleted_at is null), '[]'::jsonb),
    'guest_counts', (select jsonb_build_object(
                       'total',     count(*),
                       'confirmed', count(*) filter (where status = 'confirmed'),
                       'pending',   count(*) filter (where status = 'pending'),
                       'declined',  count(*) filter (where status = 'declined'))
                     from public.guests where deleted_at is null),
    -- Every notice not yet done (overdue ones included), and the done ones for
    -- the folded list.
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
    insert into public.tasks as t (id, label, phase, done, sort, due_date, done_at)
    values (v_id, public._txt(d, 'label', 160, true), public._txt(d, 'phase', 60, false),
            coalesce((d ->> 'done')::boolean, false),
            coalesce((d ->> 'sort')::int, (select coalesce(max(sort), 0) + 1 from public.tasks)),
            public._date_opt(d, 'due_date'),
            case when coalesce((d ->> 'done')::boolean, false) then now() end)
    on conflict (id) do update set label = excluded.label, phase = excluded.phase, done = excluded.done,
      sort = excluded.sort, due_date = excluded.due_date,
      done_at = case when excluded.done then coalesce(t.done_at, now()) end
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
