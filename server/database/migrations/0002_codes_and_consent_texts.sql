ALTER TABLE "app"."accounts" ADD COLUMN "requires_second_step" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."accounts" ADD COLUMN "code" text DEFAULT upper(left(replace(gen_random_uuid()::text, '-', ''), 10)) NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."accounts" ADD CONSTRAINT "accounts_code_unique" UNIQUE("code");
--> statement-breakpoint
-- Someone who was told a code can find the person it belongs to. There is no list to browse.
create function app.find_practitioner(their_code text)
returns table (account_id uuid, name text, clinic_id uuid, clinic_name text, role app.clinic_role, registration_number text)
language sql stable security definer set search_path = '' as $$
    select a.id, a.display_name, c.id, c.name, m.role, m.registration_number
    from app.accounts a join app.clinic_members m on m.account_id = a.id join app.clinics c on c.id = m.clinic_id
    where app.account_id() is not null and a.code = upper(trim(their_code)) and app.is_practitioner(m.clinic_id, a.id)
      and m.role in ('clinician', 'therapist') and m.ended_at is null
$$;
--> statement-breakpoint
create function app.account_for_code(their_code text) returns uuid
language sql stable security definer set search_path = '' as $$
    select a.id from app.accounts a
    where app.account_id() is not null and a.code = upper(trim(their_code)) and a.disabled_at is null
$$;
--> statement-breakpoint
revoke execute on function app.find_practitioner(text), app.account_for_code(text) from public;
--> statement-breakpoint
grant execute on function app.find_practitioner(text), app.account_for_code(text) to app_server;
--> statement-breakpoint
-- A guardian may add another guardian. Nobody can remove one here: that can be a custody question.
grant insert on app.guardians to app_server;
--> statement-breakpoint
create policy add on app.guardians for insert to app_server with check (app.is_guardian(child_id));
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body) values
('care', 1, 'en', 'DRAFT, not yet reviewed by a lawyer.
Neurobridge will store the details and answers you enter about your child, so that you can follow their progress and share them with professionals you choose.
Nobody else sees them. Every time someone opens your child''s record, it is written in a list that you can read.
This is not a medical service and does not give a diagnosis.
You can withdraw at any time. The professionals you added then lose access at once, and no new answers can be saved.'),
('camera', 1, 'en', 'DRAFT, not yet reviewed by a lawyer.
During an activity the camera can measure where your child''s face is pointing. The video stays on your device and is never sent or saved. Only the measurements are saved.
You can say no and still use everything else. You can withdraw at any time, and no new measurements will be saved.'),
('voice', 1, 'en', 'DRAFT, not yet reviewed by a lawyer.
Speech activities can record your child''s voice, so that the therapist you chose can listen to it. Each recording is deleted after 180 days, and you can delete it sooner.
You can say no and still use everything else. You can withdraw at any time, and no new recordings will be saved and the therapist can no longer listen to the old ones.'),
('research', 1, 'en', 'DRAFT, not yet reviewed by a lawyer.
Your child''s results, without their name, may be used to study and improve tools like this one.
This is your choice and does not change the care your child gets. You can withdraw at any time, and later studies will leave your child out.');
--> statement-breakpoint
grant update (requires_second_step) on app.accounts to app_server;
--> statement-breakpoint
create or replace function app.account_id() returns uuid language sql stable security definer set search_path = ''
as $$ select id from app.accounts where id = app.claimed_account_id() and disabled_at is null
      and (app.has_mfa() or not requires_second_step) $$;
