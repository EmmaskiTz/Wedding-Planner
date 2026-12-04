\set ON_ERROR_STOP 1
begin;
select public.seed_admin('Test Admin', '0712 345 678', '1234') is not null as seeded;
set role anon;
-- viewers cannot read tables
do $$ begin perform 1 from public.contributors; raise exception 'anon read contributors!'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.seed_admin('x','0711111111','1111'); raise exception 'anon seeded!'; exception when insufficient_privilege then null; end $$;
select public.op_unlock('+255712345678', '9999') ->> 'error' as wrong_pin;
create temp table t as select public.op_unlock('0712345678', '1234') ->> 'token' as tok;
select length(tok) = 64 as token_ok from t;
-- writes
create temp table c as select public.op_save((select tok from t), 'contributor', '{"name":"Uncle Joseph","pledged":"500,000","phone":"0754 000 111","side":"groom","group_name":"Family"}') as row;
select row->>'phone' as phone, row->>'pledged' as pledged from c;
select public.op_save((select tok from t), 'payment', jsonb_build_object('contributor_id', (select row->>'id' from c), 'amount', 200000, 'method', 'mpesa', 'paid_on', '2026-12-01'))->>'amount' as paid;
select public.op_save((select tok from t), 'contributor', '{"name":"Gift Only"}') ->> 'pledged' as zero_pledge;
select public.op_save((select tok from t), 'payment', jsonb_build_object('contributor_id', (select (public.get_operator_state(tok)->'contributors'->0->>'id') from t), 'amount', 50000, 'method', 'cash'))->>'method' as m;
select public.op_save((select tok from t), 'expense', jsonb_build_object('category_id', (public.get_public_state()->'categories'->0->>'id'), 'amount', 100000, 'vendor', 'Hall', 'method', 'bank'))->>'vendor' as vendor;
select public.op_save((select tok from t), 'notice', '{"title":"Kikao","starts_at":"2026-12-13T15:00:00+03:00","place":"Hekima Garden"}')->>'title' as notice;
select public.op_save((select tok from t), 'task', jsonb_build_object('id', public.get_public_state()->'tasks'->0->>'id', 'done', true))->>'done' as task_done;
select public.op_save((select tok from t), 'guest', '{"name":"Aunt Neema","side":"bride"}')->>'status' as guest;
-- partial update keeps other fields
select public.op_save((select tok from t), 'contributor', jsonb_build_object('id', (select row->>'id' from c), 'pledged', 600000)) ->> 'name' as kept_name;
-- validation
do $$ begin perform public.op_save((select tok from t), 'payment', jsonb_build_object('contributor_id', (select row->>'id' from c), 'amount', 0)); raise exception 'zero accepted'; exception when raise_exception then if sqlerrm not like 'invalid_amount%' then raise; end if; end $$;
do $$ begin perform public.op_save('bogus', 'guest', '{"name":"x"}'); raise exception 'bogus token accepted'; exception when raise_exception then if sqlerrm <> 'not_authorized' then raise; end if; end $$;
-- public state: totals only
select public.get_public_state() -> 'totals' as totals;
select public.get_public_state() -> 'guest_counts' as guests;
select jsonb_array_length(public.get_public_state() -> 'notices') as notices;
select (public.get_public_state() ? 'contributors') as leaks_contributors;
select public.get_public_state() -> 'categories' -> 0 as cat0;
-- delete / restore / activity
select public.op_delete((select tok from t), 'contributor', (select (row->>'id')::uuid from c));
select public.get_public_state() -> 'totals' ->> 'pledged' as pledged_after_delete;
select public.op_restore((select tok from t), 'contributors', (select (row->>'id')::uuid from c));
select public.get_public_state() -> 'totals' ->> 'pledged' as pledged_after_restore;
select jsonb_array_length(public.op_activity((select tok from t))) as log_entries;
select string_agg(distinct (a->>'action'), ',') as actions from jsonb_array_elements(public.op_activity((select tok from t))) a;
-- event deadline: saved and shown publicly, refused when after the wedding or not a date
select public.op_save_settings((select tok from t), '{"wedding_date":"2027-02-06","deadline_date":"2027-01-30"}');
select public.get_public_state()->'settings'->>'deadline_date' = '2027-01-30' as deadline_saved;
do $$ begin perform public.op_save_settings((select tok from t), '{"deadline_date":"2027-02-07"}'); raise exception 'late deadline accepted'; exception when raise_exception then if sqlerrm <> 'deadline_after_wedding' then raise; end if; end $$;
do $$ begin perform public.op_save_settings((select tok from t), '{"deadline_date":"soon"}'); raise exception 'bad deadline accepted'; exception when raise_exception then if sqlerrm <> 'invalid_date:deadline_date' then raise; end if; end $$;
select public.op_save_settings((select tok from t), '{"deadline_date":""}');
select public.get_public_state()->'settings'->'deadline_date' = 'null'::jsonb as deadline_cleared;
-- bride's side on contributors: off by default, an admin can turn it on and keeps other settings
select public.get_public_state()->'settings'->'bride_side' = 'false'::jsonb as bride_off_by_default;
select public.op_save_settings((select tok from t), '{"bride_side":true}');
select public.get_public_state()->'settings'->'bride_side' = 'true'::jsonb as bride_on;
select public.get_public_state()->'settings'->>'wedding_date' = '2027-02-06' as bride_kept_date;
select public.op_save_settings((select tok from t), '{"bride_side":false}');
-- rename a phase: every task in it moves, the old name is gone, a blank name is refused
create temp table ph as select count(*) as n from jsonb_array_elements(public.get_public_state()->'tasks') x where x->>'phase' = 'Bookings';
do $$ begin if (select n from ph) = 0 then raise exception 'no Bookings tasks to rename'; end if; end $$;
select public.op_rename_phase((select tok from t), 'Bookings', '  Vendors ') = (select n from ph) as renamed_all;
do $$ begin
  if exists (select 1 from jsonb_array_elements(public.get_public_state()->'tasks') x where x->>'phase' = 'Bookings') then raise exception 'old phase left'; end if;
  if (select count(*) from jsonb_array_elements(public.get_public_state()->'tasks') x where x->>'phase' = 'Vendors') <> (select n from ph) then raise exception 'rename lost tasks'; end if;
end $$;
do $$ begin perform public.op_rename_phase((select tok from t), 'Vendors', '   '); raise exception 'blank phase accepted'; exception when raise_exception then if sqlerrm <> 'required:phase' then raise; end if; end $$;
do $$ begin perform public.op_rename_phase('bad-token', 'Vendors', 'X'); raise exception 'rename without token'; exception when raise_exception then if sqlerrm <> 'not_authorized' then raise; end if; end $$;
select count(*) > 0 as rename_logged from jsonb_array_elements(public.op_activity((select tok from t))) a where a->>'entity' = 'tasks' and a->'after'->>'phase' = 'Vendors';
-- operators
select public.op_save_operator((select tok from t), '{"name":"Op One","phone":"0655 123 456","pin":"4321"}')->>'phone' as op_phone;
do $$ begin perform public.op_save_operator((select tok from t), jsonb_build_object('id', (public.get_operator_state((select tok from t))->'me'->>'id'), 'role', 'operator')); raise exception 'demoted last admin'; exception when raise_exception then if sqlerrm <> 'last_admin' then raise; end if; end $$;
create temp table t2 as select public.op_unlock('0655123456', '4321') ->> 'token' as tok;
do $$ begin perform public.op_activity((select tok from t2)); raise exception 'operator read log'; exception when raise_exception then if sqlerrm <> 'admin_only' then raise; end if; end $$;
select public.get_operator_state((select tok from t2)) -> 'operators' -> 0 as op_view_of_operators;
-- lockout after 5 wrong
select public.op_unlock('0655123456', '0000') ->> 'left' as left1;
select public.op_unlock('0655123456', '0000'), public.op_unlock('0655123456', '0000'), public.op_unlock('0655123456', '0000');
select public.op_unlock('0655123456', '0000') ->> 'error' as fifth;
select public.op_unlock('0655123456', '4321') ->> 'error' as right_pin_while_locked;
select public.op_lock((select tok from t2));
do $$ begin perform public.get_operator_state((select tok from t2)); raise exception 'locked token works'; exception when raise_exception then if sqlerrm <> 'not_authorized' then raise; end if; end $$;
select n > 0 as revision_bumped from public.revisions;
rollback;
