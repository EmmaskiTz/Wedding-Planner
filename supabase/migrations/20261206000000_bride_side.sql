-- Contributions are collected on the groom's side. The bride's side is
-- offered on the contributor form only when an admin turns it on in
-- Settings. Guests always keep all three sides.
alter table public.event_settings add column bride_side boolean not null default false;
alter table public.contributors alter column side set default 'groom';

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

create or replace function public.op_save_settings(p_token text, p_data jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token, true);
  d jsonb := (select to_jsonb(s) from public.event_settings s where id = 1) || p_data;
  v_wedding date;
  v_deadline date;
  v_bride boolean;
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
  begin
    v_bride := coalesce((d ->> 'bride_side')::boolean, false);
  exception when others then
    raise exception 'invalid:bride_side';
  end;
  update public.event_settings
     set family_title  = public._txt(d, 'family_title', 80, true),
         couple_names  = public._txt(d, 'couple_names', 80, true),
         wedding_date  = v_wedding,
         deadline_date = v_deadline,
         venue         = public._txt(d, 'venue', 120, false),
         bride_side    = v_bride
   where id = 1;
end $$;
