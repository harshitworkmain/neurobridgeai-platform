CREATE TYPE "app"."id_document" AS ENUM('aadhaar', 'passport', 'voter_id', 'driving_licence', 'other');--> statement-breakpoint
CREATE TYPE "app"."review_verdict" AS ENUM('agree', 'disagree', 'cannot_tell');--> statement-breakpoint
ALTER TYPE "app"."appointment_place" ADD VALUE 'video';--> statement-breakpoint
CREATE TABLE "app"."guardian_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"guardian_id" uuid NOT NULL,
	"clinic_id" uuid NOT NULL,
	"document" "app"."id_document" NOT NULL,
	"checked_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."result_reviews" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."result_reviews_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"child_id" uuid NOT NULL,
	"result_id" uuid NOT NULL,
	"verdict" "app"."review_verdict" NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"reviewed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."visit_reminders" (
	"appointment_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visit_reminders_appointment_id_account_id_pk" PRIMARY KEY("appointment_id","account_id")
);
--> statement-breakpoint
ALTER TABLE "app"."accounts" ADD COLUMN "email_reminders" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."guardian_checks" ADD CONSTRAINT "guardian_checks_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."guardian_checks" ADD CONSTRAINT "guardian_checks_guardian_id_accounts_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."guardian_checks" ADD CONSTRAINT "guardian_checks_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."guardian_checks" ADD CONSTRAINT "guardian_checks_checked_by_accounts_id_fk" FOREIGN KEY ("checked_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."result_reviews" ADD CONSTRAINT "result_reviews_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."result_reviews" ADD CONSTRAINT "result_reviews_result_id_assessment_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "app"."assessment_results"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."result_reviews" ADD CONSTRAINT "result_reviews_reviewed_by_accounts_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_reminders" ADD CONSTRAINT "visit_reminders_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "app"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_reminders" ADD CONSTRAINT "visit_reminders_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guardian_checks_child_id_index" ON "app"."guardian_checks" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "result_reviews_child_id_index" ON "app"."result_reviews" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "result_reviews_result_id_id_index" ON "app"."result_reviews" USING btree ("result_id","id");--> statement-breakpoint
do $$
declare t text;
begin
    foreach t in array array['result_reviews', 'guardian_checks'] loop
        execute format('create trigger audit after insert or update on app.%I for each row execute function app.audit_write()', t);
        execute format('grant select, insert on app.%I to app_server', t);
        execute format('create policy true_dates on app.%I as restrictive for insert to app_server with check (created_at = now())', t);
        execute format('create policy read on app.%I for select to app_server using (app.can_read_child(child_id))', t);
    end loop;
end $$;
--> statement-breakpoint
alter table app.result_reviews enable row level security;
--> statement-breakpoint
alter table app.guardian_checks enable row level security;
--> statement-breakpoint
-- No rule and no grant: only the background jobs, which do not use the role app_server, reach this table
alter table app.visit_reminders enable row level security;
--> statement-breakpoint
grant update (email_reminders) on app.accounts to app_server;
--> statement-breakpoint
create policy add on app.result_reviews for insert to app_server with check (
    app.is_linked(child_id) and reviewed_by = app.account_id()
    and exists (select 1 from app.assessment_results r where r.id = result_id and r.child_id = result_reviews.child_id)
);
--> statement-breakpoint
-- Nobody confirms their own identity, and the clinic named must be the one the checker works for with this family.
create policy add on app.guardian_checks for insert to app_server with check (
    app.is_linked(child_id) and checked_by = app.account_id() and guardian_id <> app.account_id()
    and exists (select 1 from app.guardians g where g.child_id = guardian_checks.child_id and g.account_id = guardian_id and g.ended_at is null)
    and exists (
        select 1 from app.care_links l where l.child_id = guardian_checks.child_id and l.clinic_id = guardian_checks.clinic_id
            and l.account_id = app.account_id() and l.ended_at is null and app.is_practitioner(l.clinic_id, l.account_id)
    )
);
