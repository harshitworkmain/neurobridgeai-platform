ALTER TABLE "app"."assessments" ADD COLUMN "parts" jsonb;--> statement-breakpoint
ALTER TABLE "app"."speech_targets" ADD COLUMN "screening" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "one_screening_list" ON "app"."speech_targets" USING btree ("child_id","language") WHERE "app"."speech_targets"."screening" and "app"."speech_targets"."ended_at" is null;--> statement-breakpoint
-- ---------- Written by hand ----------
-- A family can open one list itself: the pictures its child names in the screening. Every other list still comes from a linked professional.
drop policy add on app.speech_targets;
--> statement-breakpoint
create policy add on app.speech_targets for insert to app_server with check (
    created_by = app.account_id() and ended_at is null and (
        app.is_linked(child_id)
        or (screening and stage = 'assess' and kind = 'word' and app.is_guardian(child_id) and app.has_consent(child_id, 'care') and app.has_consent(child_id, 'voice'))
    )
);
