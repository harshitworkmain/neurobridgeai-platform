CREATE SCHEMA "app";
--> statement-breakpoint
CREATE TYPE "app"."clinic_role" AS ENUM('clinician', 'therapist', 'clinic_admin');--> statement-breakpoint
CREATE TYPE "app"."consent_purpose" AS ENUM('care', 'research', 'camera', 'voice');--> statement-breakpoint
CREATE TYPE "app"."pack_status" AS ENUM('draft', 'active', 'retired');--> statement-breakpoint
CREATE TABLE "app"."accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."assessment_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assessment_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"scorer" text NOT NULL,
	"scorer_version" text NOT NULL,
	"advice" text NOT NULL,
	"concern_share" real,
	"detail" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_results_assessmentId_scorer_scorerVersion_unique" UNIQUE("assessment_id","scorer","scorer_version")
);
--> statement-breakpoint
CREATE TABLE "app"."assessments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"pack_key" text NOT NULL,
	"instrument" text NOT NULL,
	"instrument_version" text NOT NULL,
	"answers" jsonb NOT NULL,
	"camera" jsonb,
	"app_version" text NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"child_id" uuid
);
--> statement-breakpoint
CREATE TABLE "app"."care_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"clinic_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"granted_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."child_identities" (
	"child_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."child_packs" (
	"child_id" uuid NOT NULL,
	"pack_key" text NOT NULL,
	"added_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "child_packs_child_id_pack_key_pk" PRIMARY KEY("child_id","pack_key")
);
--> statement-breakpoint
CREATE TABLE "app"."children" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"birth_month" date NOT NULL,
	"home_languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "birth_month_is_first_day" CHECK (extract(day from "app"."children"."birth_month") = 1)
);
--> statement-breakpoint
CREATE TABLE "app"."clinic_members" (
	"clinic_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"role" "app"."clinic_role" NOT NULL,
	"registration_number" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "clinic_members_clinic_id_account_id_role_pk" PRIMARY KEY("clinic_id","account_id","role")
);
--> statement-breakpoint
CREATE TABLE "app"."clinics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."condition_packs" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"status" "app"."pack_status" DEFAULT 'draft' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."consent_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purpose" "app"."consent_purpose" NOT NULL,
	"version" integer NOT NULL,
	"locale" text NOT NULL,
	"body" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_documents_purpose_version_locale_unique" UNIQUE("purpose","version","locale")
);
--> statement-breakpoint
CREATE TABLE "app"."consents" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."consents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"child_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"purpose" "app"."consent_purpose" NOT NULL,
	"granted" boolean NOT NULL,
	"given_by" uuid NOT NULL,
	"given_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."diagnoses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"code_system" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"diagnosed_on" date,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."guardians" (
	"child_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"relationship" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "guardians_child_id_account_id_pk" PRIMARY KEY("child_id","account_id")
);
--> statement-breakpoint
ALTER TABLE "app"."assessment_results" ADD CONSTRAINT "assessment_results_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "app"."assessments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."assessment_results" ADD CONSTRAINT "assessment_results_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."assessments" ADD CONSTRAINT "assessments_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."assessments" ADD CONSTRAINT "assessments_pack_key_condition_packs_key_fk" FOREIGN KEY ("pack_key") REFERENCES "app"."condition_packs"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."assessments" ADD CONSTRAINT "assessments_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."care_links" ADD CONSTRAINT "care_links_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."care_links" ADD CONSTRAINT "care_links_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."care_links" ADD CONSTRAINT "care_links_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."care_links" ADD CONSTRAINT "care_links_granted_by_accounts_id_fk" FOREIGN KEY ("granted_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."child_identities" ADD CONSTRAINT "child_identities_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."child_packs" ADD CONSTRAINT "child_packs_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."child_packs" ADD CONSTRAINT "child_packs_pack_key_condition_packs_key_fk" FOREIGN KEY ("pack_key") REFERENCES "app"."condition_packs"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."child_packs" ADD CONSTRAINT "child_packs_added_by_accounts_id_fk" FOREIGN KEY ("added_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_members" ADD CONSTRAINT "clinic_members_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_members" ADD CONSTRAINT "clinic_members_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consents" ADD CONSTRAINT "consents_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consents" ADD CONSTRAINT "consents_document_id_consent_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "app"."consent_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consents" ADD CONSTRAINT "consents_given_by_accounts_id_fk" FOREIGN KEY ("given_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."diagnoses" ADD CONSTRAINT "diagnoses_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."diagnoses" ADD CONSTRAINT "diagnoses_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."guardians" ADD CONSTRAINT "guardians_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."guardians" ADD CONSTRAINT "guardians_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assessment_results_child_id_index" ON "app"."assessment_results" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "assessments_child_id_created_at_index" ON "app"."assessments" USING btree ("child_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_child_id_at_index" ON "app"."audit_log" USING btree ("child_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_link" ON "app"."care_links" USING btree ("child_id","clinic_id","account_id") WHERE "app"."care_links"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "care_links_account_id_index" ON "app"."care_links" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "clinic_members_account_id_index" ON "app"."clinic_members" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "consents_child_id_purpose_id_index" ON "app"."consents" USING btree ("child_id","purpose","id");--> statement-breakpoint
CREATE INDEX "diagnoses_child_id_index" ON "app"."diagnoses" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "guardians_account_id_index" ON "app"."guardians" USING btree ("account_id");