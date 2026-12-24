CREATE TYPE "app"."game_end" AS ENUM('finished', 'stopped', 'idle', 'closed');--> statement-breakpoint
CREATE TYPE "app"."game_mode" AS ENUM('play', 'measure');--> statement-breakpoint
CREATE TABLE "app"."game_events" (
	"session_id" uuid NOT NULL,
	"n" integer NOT NULL,
	"child_id" uuid NOT NULL,
	"t" integer NOT NULL,
	"type" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "game_events_session_id_n_pk" PRIMARY KEY("session_id","n")
);
--> statement-breakpoint
CREATE TABLE "app"."game_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"game_key" text NOT NULL,
	"game_version" integer NOT NULL,
	"mode" "app"."game_mode" NOT NULL,
	"level" integer NOT NULL,
	"level_reason" text NOT NULL,
	"seed" integer NOT NULL,
	"started_at" text NOT NULL,
	"end_reason" "app"."game_end" NOT NULL,
	"helped" boolean,
	"device" jsonb NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."game_events" ADD CONSTRAINT "game_events_session_id_game_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "app"."game_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."game_events" ADD CONSTRAINT "game_events_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD CONSTRAINT "game_sessions_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD CONSTRAINT "game_sessions_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_sessions_child_id_created_at_index" ON "app"."game_sessions" USING btree ("child_id","created_at");
--> statement-breakpoint
create trigger audit after insert or update on app.game_sessions for each row execute function app.audit_write();
--> statement-breakpoint
alter table app.game_sessions enable row level security;
--> statement-breakpoint
alter table app.game_events enable row level security;
--> statement-breakpoint
grant select, insert on app.game_sessions, app.game_events to app_server;
--> statement-breakpoint
create policy true_dates on app.game_sessions as restrictive for insert to app_server with check (created_at = now());
--> statement-breakpoint
create policy read on app.game_sessions for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.game_sessions for insert to app_server with check (
    app.can_read_child(child_id) and recorded_by = app.account_id() and app.has_consent(child_id, 'care')
);
--> statement-breakpoint
create policy read on app.game_events for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
-- Only together with their round: created_at equals now() only inside the transaction that made it.
create policy add on app.game_events for insert to app_server with check (exists (
    select 1 from app.game_sessions g
    where g.id = session_id and g.child_id = game_events.child_id and g.recorded_by = app.account_id() and g.created_at = now()
));
