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
-- phase 2: guests carry a party size, card sent, phone and group; viewers get counts only
select public.op_save((select tok from t), 'guest', '{"name":"Family Mrema","side":"groom","party_size":3,"card_sent":true,"phone":"0754 111 222","group_name":"Family","status":"confirmed"}')->>'party_size' = '3' as party_saved;
select (public.get_public_state()->'guest_counts'->>'people')::int = 4 as people_counted;
select (public.get_public_state()->'guest_counts'->>'people_confirmed')::int = 3 as people_confirmed;
select (public.get_public_state()->'guest_counts'->>'cards_sent')::int = 1 as cards_counted;
select (public.get_public_state() ? 'guests') = false as guests_private;
select (select g->>'phone' from jsonb_array_elements(public.get_operator_state((select tok from t))->'guests') g where g->>'name' = 'Family Mrema') = '255754111222' as guest_phone;
do $$ begin perform public.op_save((select tok from t), 'guest', '{"name":"Nobody","party_size":0}'); raise exception 'party 0 accepted'; exception when raise_exception then if sqlerrm <> 'invalid:party_size' then raise; end if; end $$;
-- a toggle keeps the new guest fields
select (select public.op_save((select tok from t), 'guest', jsonb_build_object('id', g->>'id', 'status', 'pending'))->>'party_size'
        from jsonb_array_elements(public.get_operator_state((select tok from t))->'guests') g where g->>'name' = 'Family Mrema') = '3' as party_kept;
-- reminders are stamped
select public.op_mark_reminded((select tok from t), (select (row->>'id')::uuid from c));
select (select x->>'last_reminded_at' from jsonb_array_elements(public.get_operator_state((select tok from t))->'contributors') x
        where x->>'id' = (select row->>'id' from c)) is not null as reminded;
do $$ begin perform public.op_mark_reminded('bad-token', gen_random_uuid()); raise exception 'remind without token'; exception when raise_exception then if sqlerrm <> 'not_authorized' then raise; end if; end $$;
-- budget rules: a share of the lines without a rule
select public.op_save((select tok from t), 'category', '{"name":"Base A","planned":"1,000,000"}') is not null as base_line;
create temp table cont as select public.op_save((select tok from t), 'category', '{"name":"Contingency","rule_pct":10}') as row;
select (select (x->>'planned')::bigint from jsonb_array_elements(public.get_public_state()->'categories') x where x->>'name' = 'Contingency') = 100000 as rule_applied;
select (select x->>'rule_pct' from jsonb_array_elements(public.get_public_state()->'categories') x where x->>'name' = 'Contingency') = '10.00' as rule_shown;
do $$ begin perform public.op_save((select tok from t), 'category', '{"name":"Greedy","rule_pct":60}'); raise exception 'rule 60 accepted'; exception when raise_exception then if sqlerrm <> 'invalid:rule_pct' then raise; end if; end $$;
-- moving spending from one line to another
create temp table first_cat as select (public.get_public_state()->'categories'->0->>'id')::uuid as id;
select public.op_move_expenses((select tok from t), (select id from first_cat), (select (row->>'id')::uuid from cont)) = 1 as moved;
select (select (x->>'spent')::bigint from jsonb_array_elements(public.get_public_state()->'categories') x where x->>'name' = 'Contingency') = 100000 as moved_spent;
do $$ begin perform public.op_move_expenses((select tok from t), (select id from first_cat), (select id from first_cat)); raise exception 'move to self'; exception when raise_exception then if sqlerrm <> 'invalid:category_id' then raise; end if; end $$;
select public.op_save((select tok from t), 'category', jsonb_build_object('id', (select row->>'id' from cont), 'rule_pct', null))->>'rule_pct' is null as rule_cleared;
-- tasks link a budget line and carry a note; a deleted line unlinks quietly
create temp table base_id as select (x->>'id')::uuid as id from jsonb_array_elements(public.get_public_state()->'categories') x where x->>'name' = 'Base A';
create temp table tk as select public.op_save((select tok from t), 'task', jsonb_build_object('label', 'Book the caterer', 'category_id', (select id from base_id), 'note', 'Not booked yet')) as row;
select (select x->>'note' from jsonb_array_elements(public.get_public_state()->'tasks') x where x->>'id' = (select row->>'id' from tk)) = 'Not booked yet' as task_note_public;
select public.op_delete((select tok from t), 'category', (select id from base_id));
select public.op_save((select tok from t), 'task', jsonb_build_object('id', (select row->>'id' from tk), 'done', true))->>'category_id' is null as unlinked_on_toggle;
-- settings: currency, warning switch and the reminder message (operators only)
select public.op_save_settings((select tok from t), '{"currency":"USD","warn_unbudgeted":false,"reminder_template":"Habari {jina}, salio {salio}"}');
select public.get_public_state()->'settings'->>'currency' = 'USD' as currency_saved;
select public.get_public_state()->'settings'->'warn_unbudgeted' = 'false'::jsonb as warn_saved;
select public.get_operator_state((select tok from t))->>'reminder_template' = 'Habari {jina}, salio {salio}' as template_saved;
select (public.get_public_state() ? 'reminder_template') = false as template_private;
select public.get_public_state()->'settings'->>'wedding_date' = '2027-02-06' as settings_kept;
do $$ begin perform public.op_save_settings((select tok from t), '{"currency":"EUR"}'); raise exception 'EUR accepted'; exception when raise_exception then if sqlerrm <> 'invalid_value:EUR' then raise; end if; end $$;
-- monogram: small images only, fetched on its own, kept out of the activity log
select public.op_set_monogram((select tok from t), 'data:image/png;base64,iVBORw0KGgo=');
select (public.get_public_state()->'settings'->>'monogram_v')::int = 1 as monogram_v;
select public.get_monogram() = 'data:image/png;base64,iVBORw0KGgo=' as monogram_public;
select not exists (select 1 from jsonb_array_elements(public.op_activity((select tok from t))) a where a->'after' ? 'monogram') as monogram_not_logged;
do $$ begin perform public.op_set_monogram((select tok from t), 'data:image/svg+xml;base64,PHN2Zz4='); raise exception 'svg accepted'; exception when raise_exception then if sqlerrm <> 'invalid:monogram' then raise; end if; end $$;
select public.op_set_monogram((select tok from t), '');
select (public.get_public_state()->'settings'->>'monogram_v')::int = 0 as monogram_cleared;
select public.get_monogram() is null as monogram_gone;
-- operators
select public.op_save_operator((select tok from t), '{"name":"Op One","phone":"0655 123 456","pin":"4321"}')->>'phone' as op_phone;
do $$ begin perform public.op_save_operator((select tok from t), jsonb_build_object('id', (public.get_operator_state((select tok from t))->'me'->>'id'), 'role', 'operator')); raise exception 'demoted last admin'; exception when raise_exception then if sqlerrm <> 'last_admin' then raise; end if; end $$;
create temp table t2 as select public.op_unlock('0655123456', '4321') ->> 'token' as tok;
do $$ begin perform public.op_set_monogram((select tok from t2), ''); raise exception 'operator set monogram'; exception when raise_exception then if sqlerrm <> 'admin_only' then raise; end if; end $$;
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
-- follow-up people: a list, tidied, kept on partial updates, cleared with [], operators only
create temp table fu as select public.op_save((select tok from t), 'contributor', '{"name":"Follow Me","pledged":100000,"follow_up":[" Emma ","Samantha","emma",""]}') as row;
select (row->'follow_up') = '["Emma", "Samantha"]'::jsonb as follow_up_tidied from fu;
select public.op_save((select tok from t), 'contributor', jsonb_build_object('id', (select row->>'id' from fu), 'pledged', 150000)) -> 'follow_up' = '["Emma", "Samantha"]'::jsonb as follow_up_kept;
select public.op_save((select tok from t), 'contributor', jsonb_build_object('id', (select row->>'id' from fu), 'follow_up', 'Suzy / Mama')) -> 'follow_up' = '["Suzy", "Mama"]'::jsonb as follow_up_from_text;
select (select c->'follow_up' from jsonb_array_elements(public.get_operator_state((select tok from t))->'contributors') c where c->>'id' = (select row->>'id' from fu)) = '["Suzy", "Mama"]'::jsonb as follow_up_in_state;
select public.op_save((select tok from t), 'contributor', jsonb_build_object('id', (select row->>'id' from fu), 'follow_up', '[]'::jsonb)) -> 'follow_up' = '[]'::jsonb as follow_up_cleared;
select public.op_save((select tok from t), 'contributor', '{"name":"No Follow"}') -> 'follow_up' = '[]'::jsonb as follow_up_default;
do $$ begin perform public.op_save((select tok from t), 'contributor', '{"name":"Too Many","follow_up":["A","B","C","D","E"]}'); raise exception 'five follow-ups accepted'; exception when raise_exception then if sqlerrm <> 'invalid:follow_up' then raise; end if; end $$;
do $$ begin perform public.op_save((select tok from t), 'contributor', jsonb_build_object('name', 'Long', 'follow_up', jsonb_build_array(repeat('x', 41)))); raise exception 'long follow-up accepted'; exception when raise_exception then if sqlerrm <> 'too_long:follow_up' then raise; end if; end $$;
do $$ begin perform public.op_save((select tok from t), 'contributor', '{"name":"Odd","follow_up":5}'); raise exception 'number follow-up accepted'; exception when raise_exception then if sqlerrm <> 'invalid:follow_up' then raise; end if; end $$;
select (public.get_public_state()::text not like '%follow_up%') as follow_up_private;
rollback;
