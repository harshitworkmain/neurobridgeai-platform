-- Who may see and change what. The server switches to the role app_server and states who is
-- asking (app.account_id) and how they signed in (app.aal) at the start of every transaction.
-- Nothing is allowed unless a rule below allows it.
create role app_server nologin noinherit;
--> statement-breakpoint
grant app_server to current_user;
--> statement-breakpoint
alter default privileges in schema app revoke execute on functions from public;
--> statement-breakpoint

-- ---------- Questions the rules ask ----------
-- "security definer" lets these look at tables the asker cannot read. Each answers only yes or no.

create function app.claimed_account_id() returns uuid language sql stable set search_path = ''
as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;
--> statement-breakpoint
create function app.account_id() returns uuid language sql stable security definer set search_path = ''
as $$ select id from app.accounts where id = app.claimed_account_id() and disabled_at is null $$;
--> statement-breakpoint
create function app.has_mfa() returns boolean language sql stable set search_path = ''
as $$ select coalesce(current_setting('app.aal', true), '') = 'aal2' $$;
--> statement-breakpoint
create function app.is_guardian(child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
    select 1 from app.guardians g
    where g.child_id = child and g.account_id = app.account_id() and g.ended_at is null
) $$;
--> statement-breakpoint
-- The latest answer counts, so a withdrawal takes effect at once.
create function app.has_consent(child uuid, wanted app.consent_purpose) returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((
    select c.granted from app.consents c
    where c.child_id = child and c.purpose = wanted order by c.id desc limit 1
), false) $$;
--> statement-breakpoint
create function app.is_practitioner(clinic uuid, person uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
    select 1 from app.clinic_members m join app.accounts a on a.id = m.account_id
    where m.clinic_id = clinic and m.account_id = person and m.role in ('clinician', 'therapist')
      and m.ended_at is null and a.disabled_at is null
) $$;
--> statement-breakpoint
-- A professional needs all of: two-step sign-in, an open link from a guardian, a current
-- clinic role, and the family's current consent to care.
create function app.is_linked(child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.has_mfa() and app.has_consent(child, 'care') and exists (
    select 1 from app.care_links l
    where l.child_id = child and l.account_id = app.account_id() and l.ended_at is null
      and app.is_practitioner(l.clinic_id, l.account_id)
) $$;
--> statement-breakpoint
create function app.can_read_child(child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_guardian(child) or app.is_linked(child) $$;
--> statement-breakpoint
create function app.is_clinic_admin(clinic uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.has_mfa() and exists (
    select 1 from app.clinic_members m
    where m.clinic_id = clinic and m.account_id = app.account_id() and m.role = 'clinic_admin' and m.ended_at is null
) $$;
--> statement-breakpoint
-- Names are visible only between a family and the professionals it chose, and to clinic admins for their staff.
create function app.knows_account(person uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
    select 1 from app.care_links l where l.account_id = person and l.ended_at is null and app.is_guardian(l.child_id)
) or exists (
    select 1 from app.guardians g where g.account_id = person and g.ended_at is null and app.can_read_child(g.child_id)
) or exists (
    select 1 from app.clinic_members m where m.account_id = person and app.is_clinic_admin(m.clinic_id)
) $$;
--> statement-breakpoint

-- ---------- Adding a child ----------
-- One step, so a child can never exist without a guardian.
create function app.create_child(child_name text, born date, languages text[], relationship text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := app.account_id();
    new_id uuid;
begin
    if me is null then
        raise exception 'sign-in required' using errcode = 'insufficient_privilege';
    end if;
    insert into app.children (birth_month, home_languages)
        values (date_trunc('month', born)::date, languages) returning id into new_id;
    insert into app.child_identities (child_id, name) values (new_id, child_name);
    insert into app.guardians (child_id, account_id, relationship) values (new_id, me, relationship);
    return new_id;
end $$;
--> statement-breakpoint

-- ---------- Audit ----------
create function app.audit_write() returns trigger language plpgsql security definer set search_path = '' as $$
declare
    r jsonb := to_jsonb(new);
begin
    insert into app.audit_log (actor_id, action, entity, entity_id, child_id) values (
        app.claimed_account_id(), lower(tg_op), tg_table_name, r ->> 'id',
        (case when tg_table_name = 'children' then r ->> 'id' else r ->> 'child_id' end)::uuid
    );
    return null;
end $$;
--> statement-breakpoint
do $$
declare t text;
begin
    foreach t in array array['children', 'child_identities', 'guardians', 'care_links', 'consents', 'child_packs',
                             'diagnoses', 'assessments', 'assessment_results', 'clinic_members'] loop
        execute format('create trigger audit after insert or update on app.%I for each row execute function app.audit_write()', t);
    end loop;
    for t in select tablename from pg_tables where schemaname = 'app' loop
        execute format('alter table app.%I enable row level security', t);
    end loop;
end $$;
--> statement-breakpoint

-- ---------- What the server role may attempt at all ----------
-- No delete anywhere. Updates are limited to named columns.
-- Inserts may name every column, so a rule below stops back-dated or already-ended rows.
grant usage on schema app to app_server;
--> statement-breakpoint
revoke execute on all functions in schema app from public;
--> statement-breakpoint
grant execute on all functions in schema app to app_server;
--> statement-breakpoint
revoke execute on function app.audit_write() from app_server;
--> statement-breakpoint
grant select on all tables in schema app to app_server;
--> statement-breakpoint
grant insert, update (display_name, locale) on app.accounts to app_server;
--> statement-breakpoint
grant insert, update (ended_at) on app.clinic_members to app_server;
--> statement-breakpoint
grant update (birth_month, home_languages, archived_at) on app.children to app_server;
--> statement-breakpoint
grant update (name, updated_at) on app.child_identities to app_server;
--> statement-breakpoint
grant insert, update (ended_at) on app.care_links to app_server;
--> statement-breakpoint
grant insert on app.consents to app_server;
--> statement-breakpoint
grant insert, update (ended_at) on app.child_packs to app_server;
--> statement-breakpoint
grant insert on app.diagnoses to app_server;
--> statement-breakpoint
grant insert on app.assessments to app_server;
--> statement-breakpoint
grant insert on app.assessment_results to app_server;
--> statement-breakpoint
grant insert on app.audit_log to app_server;
--> statement-breakpoint

-- ---------- Rules per table ----------
-- "restrictive" means this must hold as well as the rule that allows the insert.
do $$
declare t record;
begin
    for t in
        select table_name, string_agg(
            case when column_name in ('ended_at', 'disabled_at', 'archived_at') then format('%I is null', column_name)
                 else format('%I = now()', column_name) end, ' and ') as rule
        from information_schema.columns
        where table_schema = 'app' and data_type = 'timestamp with time zone'
        group by table_name
    loop
        execute format('create policy true_dates on app.%I as restrictive for insert to app_server with check (%s)', t.table_name, t.rule);
    end loop;
end $$;
--> statement-breakpoint
create policy read on app.accounts for select to app_server using (id = app.claimed_account_id() or app.knows_account(id));
--> statement-breakpoint
create policy sign_up on app.accounts for insert to app_server with check (id = app.claimed_account_id());
--> statement-breakpoint
create policy change_own on app.accounts for update to app_server using (id = app.account_id());
--> statement-breakpoint

create policy read on app.clinics for select to app_server using (app.account_id() is not null);
--> statement-breakpoint
create policy read on app.clinic_members for select to app_server using (account_id = app.account_id() or app.is_clinic_admin(clinic_id));
--> statement-breakpoint
create policy add_staff on app.clinic_members for insert to app_server with check (app.is_clinic_admin(clinic_id) and role <> 'clinic_admin');
--> statement-breakpoint
create policy end_staff on app.clinic_members for update to app_server
    using (app.is_clinic_admin(clinic_id) and role <> 'clinic_admin' and ended_at is null) with check (ended_at is not null);
--> statement-breakpoint

create policy read on app.children for select to app_server using (app.can_read_child(id));
--> statement-breakpoint
create policy change on app.children for update to app_server using (app.is_guardian(id));
--> statement-breakpoint
create policy read on app.child_identities for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy change on app.child_identities for update to app_server using (app.is_guardian(child_id));
--> statement-breakpoint
create policy read on app.guardians for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint

create policy read on app.care_links for select to app_server using (app.is_guardian(child_id) or account_id = app.account_id());
--> statement-breakpoint
create policy give_access on app.care_links for insert to app_server
    with check (app.is_guardian(child_id) and granted_by = app.account_id() and app.is_practitioner(clinic_id, account_id));
--> statement-breakpoint
-- Either side may end a link. An ended link cannot be opened again: the guardian makes a new one.
create policy end_access on app.care_links for update to app_server
    using (ended_at is null and (app.is_guardian(child_id) or account_id = app.account_id())) with check (ended_at is not null);
--> statement-breakpoint

create policy read on app.consent_documents for select to app_server using (true);
--> statement-breakpoint
create policy read on app.consents for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy decide on app.consents for insert to app_server with check (
    app.is_guardian(child_id) and given_by = app.account_id()
    and exists (select 1 from app.consent_documents d where d.id = document_id and d.purpose = consents.purpose)
);
--> statement-breakpoint

create policy read on app.condition_packs for select to app_server using (true);
--> statement-breakpoint
create policy read on app.child_packs for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.child_packs for insert to app_server with check (
    app.can_read_child(child_id) and added_by = app.account_id()
    and exists (select 1 from app.condition_packs p where p.key = pack_key and p.status = 'active')
);
--> statement-breakpoint
create policy change on app.child_packs for update to app_server using (app.can_read_child(child_id));
--> statement-breakpoint

create policy read on app.diagnoses for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.diagnoses for insert to app_server with check (app.is_linked(child_id) and recorded_by = app.account_id());
--> statement-breakpoint

create policy read on app.assessments for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.assessments for insert to app_server with check (
    app.can_read_child(child_id) and recorded_by = app.account_id() and app.has_consent(child_id, 'care')
    and (camera is null or app.has_consent(child_id, 'camera'))
);
--> statement-breakpoint
create policy read on app.assessment_results for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.assessment_results for insert to app_server with check (
    app.can_read_child(child_id)
    and exists (select 1 from app.assessments a where a.id = assessment_id and a.child_id = assessment_results.child_id)
);
--> statement-breakpoint

-- Families can see who opened their child's record.
create policy read on app.audit_log for select to app_server using (child_id is not null and app.is_guardian(child_id));
--> statement-breakpoint
create policy add on app.audit_log for insert to app_server with check (actor_id = app.claimed_account_id());
--> statement-breakpoint

insert into app.condition_packs (key, name, status) values
    ('autism', 'Autism', 'active'),
    ('speech', 'Speech and language', 'active'),
    ('attention', 'Attention (ADHD)', 'draft'),
    ('learning', 'Learning', 'draft'),
    ('movement', 'Movement', 'draft');
