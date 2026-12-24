CREATE TYPE "app"."hearing_test" AS ENUM('normal', 'problem', 'not_done', 'unsure');--> statement-breakpoint
CREATE TYPE "app"."speech_kind" AS ENUM('word', 'sentence', 'story');--> statement-breakpoint
CREATE TYPE "app"."speech_mark" AS ENUM('right', 'close', 'not_yet', 'unclear');--> statement-breakpoint
CREATE TYPE "app"."speech_stage" AS ENUM('assess', 'practise');--> statement-breakpoint
CREATE TABLE "app"."speech_histories" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."speech_histories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"child_id" uuid NOT NULL,
	"hearing" "app"."hearing_test" NOT NULL,
	"concerns" text NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."speech_marks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."speech_marks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"recording_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"mark" "app"."speech_mark" NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"marked_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."speech_recordings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"item" text NOT NULL,
	"mime_type" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"helped" boolean NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"keep_until" date DEFAULT (now() + interval '180 days')::date NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."speech_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"title" text NOT NULL,
	"stage" "app"."speech_stage" NOT NULL,
	"kind" "app"."speech_kind" NOT NULL,
	"language" text NOT NULL,
	"items" text[] NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app"."speech_histories" ADD CONSTRAINT "speech_histories_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_histories" ADD CONSTRAINT "speech_histories_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_marks" ADD CONSTRAINT "speech_marks_recording_id_speech_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "app"."speech_recordings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_marks" ADD CONSTRAINT "speech_marks_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_marks" ADD CONSTRAINT "speech_marks_marked_by_accounts_id_fk" FOREIGN KEY ("marked_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_recordings" ADD CONSTRAINT "speech_recordings_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_recordings" ADD CONSTRAINT "speech_recordings_target_id_speech_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "app"."speech_targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_recordings" ADD CONSTRAINT "speech_recordings_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_targets" ADD CONSTRAINT "speech_targets_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."speech_targets" ADD CONSTRAINT "speech_targets_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "speech_histories_child_id_index" ON "app"."speech_histories" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "speech_marks_recording_id_id_index" ON "app"."speech_marks" USING btree ("recording_id","id");--> statement-breakpoint
CREATE INDEX "speech_marks_child_id_index" ON "app"."speech_marks" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "speech_recordings_child_id_created_at_index" ON "app"."speech_recordings" USING btree ("child_id","created_at");--> statement-breakpoint
CREATE INDEX "speech_targets_child_id_index" ON "app"."speech_targets" USING btree ("child_id");
--> statement-breakpoint
do $$
declare t text;
begin
    foreach t in array array['speech_histories', 'speech_targets', 'speech_recordings', 'speech_marks'] loop
        execute format('create trigger audit after insert or update on app.%I for each row execute function app.audit_write()', t);
        execute format('alter table app.%I enable row level security', t);
        execute format('grant select, insert on app.%I to app_server', t);
        execute format('create policy true_dates on app.%I as restrictive for insert to app_server with check (created_at = now())', t);
    end loop;
end $$;
--> statement-breakpoint
grant update (ended_at) on app.speech_targets to app_server;
--> statement-breakpoint
grant update (deleted_at) on app.speech_recordings to app_server;
--> statement-breakpoint
-- A professional hears recordings only while the family agrees to them.
create function app.can_hear(child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_guardian(child) or (app.is_linked(child) and app.has_consent(child, 'voice')) $$;
--> statement-breakpoint
revoke execute on function app.can_hear(uuid) from public;
--> statement-breakpoint
grant execute on function app.can_hear(uuid) to app_server;
--> statement-breakpoint

create policy read on app.speech_histories for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.speech_histories for insert to app_server with check (
    app.can_read_child(child_id) and recorded_by = app.account_id() and app.has_consent(child_id, 'care')
);
--> statement-breakpoint
create policy read on app.speech_targets for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.speech_targets for insert to app_server with check (
    app.is_linked(child_id) and created_by = app.account_id() and ended_at is null
);
--> statement-breakpoint
create policy end_target on app.speech_targets for update to app_server
    using (app.is_linked(child_id) and ended_at is null) with check (ended_at is not null);
--> statement-breakpoint
create policy read on app.speech_recordings for select to app_server using (app.can_hear(child_id));
--> statement-breakpoint
create policy add on app.speech_recordings for insert to app_server with check (
    app.can_hear(child_id) and recorded_by = app.account_id() and app.has_consent(child_id, 'voice') and app.has_consent(child_id, 'care')
    and deleted_at is null and keep_until = (now() + interval '180 days')::date
    and exists (
        select 1 from app.speech_targets t
        where t.id = target_id and t.child_id = speech_recordings.child_id and t.ended_at is null and item = any (t.items)
    )
);
--> statement-breakpoint
create policy delete_sound on app.speech_recordings for update to app_server
    using (app.is_guardian(child_id) and deleted_at is null) with check (deleted_at is not null);
--> statement-breakpoint
create policy read on app.speech_marks for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.speech_marks for insert to app_server with check (
    app.is_linked(child_id) and marked_by = app.account_id() and app.has_consent(child_id, 'voice')
    and exists (
        select 1 from app.speech_recordings r
        where r.id = recording_id and r.child_id = speech_marks.child_id and r.deleted_at is null
    )
);
