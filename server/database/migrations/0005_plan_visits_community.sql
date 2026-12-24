CREATE TYPE "app"."activity_feeling" AS ENUM('easy', 'right', 'hard');--> statement-breakpoint
CREATE TYPE "app"."appointment_place" AS ENUM('clinic', 'home', 'phone');--> statement-breakpoint
CREATE TYPE "app"."community_topic" AS ENUM('daily_life', 'speech', 'school', 'services', 'parents');--> statement-breakpoint
CREATE TYPE "app"."goal_end" AS ENUM('reached', 'changed', 'stopped');--> statement-breakpoint
CREATE TABLE "app"."activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"title" text NOT NULL,
	"times_a_week" integer NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "times_a_week" CHECK ("app"."activities"."times_a_week" between 1 and 21)
);
--> statement-breakpoint
CREATE TABLE "app"."activity_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"done_on" date NOT NULL,
	"feeling" "app"."activity_feeling" NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"logged_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"minutes" integer NOT NULL,
	"place" "app"."appointment_place" NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "minutes" CHECK ("app"."appointments"."minutes" between 5 and 240)
);
--> statement-breakpoint
CREATE TABLE "app"."community_flags" (
	"post_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_flags_post_id_account_id_pk" PRIMARY KEY("post_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "app"."community_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"topic" "app"."community_topic" NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text NOT NULL,
	"by_professional" boolean NOT NULL,
	"author_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	"hidden_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" "app"."goal_end"
);
--> statement-breakpoint
CREATE TABLE "app"."moderators" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."visit_notes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."visit_notes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"child_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"body" text NOT NULL,
	"for_family" boolean NOT NULL,
	"written_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "app"."goals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activity_logs" ADD CONSTRAINT "activity_logs_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activity_logs" ADD CONSTRAINT "activity_logs_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "app"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activity_logs" ADD CONSTRAINT "activity_logs_logged_by_accounts_id_fk" FOREIGN KEY ("logged_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_flags" ADD CONSTRAINT "community_flags_post_id_community_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "app"."community_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_flags" ADD CONSTRAINT "community_flags_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_posts" ADD CONSTRAINT "community_posts_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."goals" ADD CONSTRAINT "goals_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."goals" ADD CONSTRAINT "goals_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderators" ADD CONSTRAINT "moderators_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_notes" ADD CONSTRAINT "visit_notes_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_notes" ADD CONSTRAINT "visit_notes_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "app"."appointments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_notes" ADD CONSTRAINT "visit_notes_written_by_accounts_id_fk" FOREIGN KEY ("written_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activities_child_id_index" ON "app"."activities" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "activity_logs_child_id_done_on_index" ON "app"."activity_logs" USING btree ("child_id","done_on");--> statement-breakpoint
CREATE INDEX "appointments_child_id_starts_at_index" ON "app"."appointments" USING btree ("child_id","starts_at");--> statement-breakpoint
CREATE INDEX "appointments_account_id_starts_at_index" ON "app"."appointments" USING btree ("account_id","starts_at");--> statement-breakpoint
CREATE INDEX "community_posts_parent_id_index" ON "app"."community_posts" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "community_posts_author_id_created_at_index" ON "app"."community_posts" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "goals_child_id_index" ON "app"."goals" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "visit_notes_child_id_index" ON "app"."visit_notes" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "visit_notes_appointment_id_index" ON "app"."visit_notes" USING btree ("appointment_id");
--> statement-breakpoint
do $$
declare t text;
begin
    foreach t in array array['goals', 'activities', 'activity_logs', 'appointments', 'visit_notes'] loop
        execute format('create trigger audit after insert or update on app.%I for each row execute function app.audit_write()', t);
    end loop;
    foreach t in array array['goals', 'activities', 'activity_logs', 'appointments', 'visit_notes', 'moderators', 'community_posts', 'community_flags'] loop
        execute format('alter table app.%I enable row level security', t);
        execute format('grant select on app.%I to app_server', t);
        execute format('create policy true_dates on app.%I as restrictive for insert to app_server with check (created_at = now())', t);
    end loop;
end $$;
--> statement-breakpoint
grant insert on app.goals, app.activities, app.activity_logs, app.appointments, app.visit_notes, app.community_posts, app.community_flags to app_server;
--> statement-breakpoint
grant update (ended_at, end_reason) on app.goals to app_server;
--> statement-breakpoint
grant update (ended_at) on app.activities to app_server;
--> statement-breakpoint
grant update (cancelled_at) on app.appointments to app_server;
--> statement-breakpoint

-- ---------- Therapy plan ----------
create policy read on app.goals for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.goals for insert to app_server with check (
    app.is_linked(child_id) and created_by = app.account_id() and ended_at is null and end_reason is null
);
--> statement-breakpoint
create policy end_goal on app.goals for update to app_server
    using (app.is_linked(child_id) and ended_at is null) with check (ended_at is not null and end_reason is not null);
--> statement-breakpoint
create policy read on app.activities for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.activities for insert to app_server with check (
    app.is_linked(child_id) and created_by = app.account_id() and ended_at is null
    and exists (select 1 from app.goals g where g.id = goal_id and g.child_id = activities.child_id and g.ended_at is null)
);
--> statement-breakpoint
create policy end_activity on app.activities for update to app_server
    using (app.is_linked(child_id) and ended_at is null) with check (ended_at is not null);
--> statement-breakpoint
create policy read on app.activity_logs for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
-- A week back, so a family can catch up; a day ahead, because the family's day can start before the server's.
create policy add on app.activity_logs for insert to app_server with check (
    app.can_read_child(child_id) and logged_by = app.account_id() and app.has_consent(child_id, 'care')
    and done_on between current_date - 7 and current_date + 1
    and exists (select 1 from app.activities a where a.id = activity_id and a.child_id = activity_logs.child_id and a.ended_at is null)
);
--> statement-breakpoint

-- ---------- Appointments ----------
create function app.treats(person uuid, child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.can_read_child(child) and exists (
    select 1 from app.care_links l
    where l.child_id = child and l.account_id = person and l.ended_at is null and app.is_practitioner(l.clinic_id, l.account_id)
) $$;
--> statement-breakpoint
create policy read on app.appointments for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.appointments for insert to app_server with check (
    app.treats(account_id, child_id) and created_by = app.account_id() and app.has_consent(child_id, 'care')
    and cancelled_at is null and starts_at > now()
);
--> statement-breakpoint
create policy cancel on app.appointments for update to app_server
    using (app.can_read_child(child_id) and cancelled_at is null and starts_at > now()) with check (cancelled_at is not null);
--> statement-breakpoint
-- The family sees only the notes written for it.
create policy read on app.visit_notes for select to app_server using (app.is_linked(child_id) or (for_family and app.is_guardian(child_id)));
--> statement-breakpoint
create policy add on app.visit_notes for insert to app_server with check (
    app.is_linked(child_id) and written_by = app.account_id()
    and exists (select 1 from app.appointments a where a.id = appointment_id and a.child_id = visit_notes.child_id and a.cancelled_at is null)
);
--> statement-breakpoint

-- ---------- Community ----------
create function app.is_professional() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
    select 1 from app.clinic_members m where m.account_id = app.account_id() and m.role in ('clinician', 'therapist') and m.ended_at is null
) $$;
--> statement-breakpoint
create function app.is_moderator() returns boolean language sql stable security definer set search_path = ''
as $$ select app.has_mfa() and exists (select 1 from app.moderators m where m.account_id = app.account_id() and m.ended_at is null) $$;
--> statement-breakpoint
create function app.is_open_question(post uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (
    select 1 from app.community_posts p where p.id = post and p.parent_id is null and p.approved_at is not null and p.hidden_at is null
) $$;
--> statement-breakpoint
create function app.posts_today() returns integer language sql stable security definer set search_path = ''
as $$ select count(*)::int from app.community_posts p where p.author_id = app.account_id() and p.created_at > now() - interval '1 day' $$;
--> statement-breakpoint
create function app.approve_post(post uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
    if not app.is_moderator() then return false; end if;
    update app.community_posts set approved_at = now() where id = post and hidden_at is null;
    return found;
end $$;
--> statement-breakpoint
-- The writer may take a post back; a moderator may take any post away.
create function app.hide_post(post uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
    update app.community_posts set hidden_at = now()
    where id = post and hidden_at is null and (author_id = app.account_id() or app.is_moderator());
    return found;
end $$;
--> statement-breakpoint
revoke execute on function app.treats(uuid, uuid), app.is_professional(), app.is_moderator(), app.is_open_question(uuid), app.posts_today(), app.approve_post(uuid), app.hide_post(uuid) from public;
--> statement-breakpoint
grant execute on function app.treats(uuid, uuid), app.is_professional(), app.is_moderator(), app.is_open_question(uuid), app.posts_today(), app.approve_post(uuid), app.hide_post(uuid) to app_server;
--> statement-breakpoint
create policy read on app.moderators for select to app_server using (account_id = app.account_id());
--> statement-breakpoint
create policy read on app.community_posts for select to app_server using (
    app.account_id() is not null
    and ((approved_at is not null and hidden_at is null) or author_id = app.account_id() or app.is_moderator())
);
--> statement-breakpoint
create policy add on app.community_posts for insert to app_server with check (
    author_id = app.account_id() and approved_at is null and hidden_at is null and by_professional = app.is_professional()
    and (parent_id is null or app.is_open_question(parent_id)) and app.posts_today() < 20
);
--> statement-breakpoint
create policy read on app.community_flags for select to app_server using (app.is_moderator());
--> statement-breakpoint
create policy add on app.community_flags for insert to app_server with check (
    account_id = app.account_id()
    and exists (select 1 from app.community_posts p where p.id = post_id and p.approved_at is not null and p.hidden_at is null)
);
