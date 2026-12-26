CREATE TYPE "app"."model_head" AS ENUM('speech', 'movement', 'touch', 'story', 'attention', 'dyslexia');--> statement-breakpoint
CREATE TYPE "app"."model_state" AS ENUM('done', 'waiting', 'no_answer');--> statement-breakpoint
CREATE TABLE "app"."model_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"child_id" uuid NOT NULL,
	"head" "app"."model_head" NOT NULL,
	"source_id" uuid NOT NULL,
	"model" text NOT NULL,
	"model_id" text NOT NULL,
	"state" "app"."model_state" NOT NULL,
	"output" jsonb NOT NULL,
	"happened_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "model_notes_head_sourceId_unique" UNIQUE("head","source_id")
);
--> statement-breakpoint
CREATE TABLE "app"."story_texts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"session_id" uuid,
	"recording_id" uuid,
	"language" text NOT NULL,
	"body" text NOT NULL,
	"typed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "one_source" CHECK (num_nonnulls("app"."story_texts"."session_id", "app"."story_texts"."recording_id") <= 1),
	CONSTRAINT "story_length" CHECK (char_length("app"."story_texts"."body") between 1 and 6000)
);
--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD COLUMN "level_model" text;--> statement-breakpoint
ALTER TABLE "app"."model_notes" ADD CONSTRAINT "model_notes_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."story_texts" ADD CONSTRAINT "story_texts_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."story_texts" ADD CONSTRAINT "story_texts_session_id_game_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "app"."game_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."story_texts" ADD CONSTRAINT "story_texts_recording_id_speech_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "app"."speech_recordings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."story_texts" ADD CONSTRAINT "story_texts_typed_by_accounts_id_fk" FOREIGN KEY ("typed_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "model_notes_child_id_head_happened_at_index" ON "app"."model_notes" USING btree ("child_id","head","happened_at");--> statement-breakpoint
CREATE INDEX "story_texts_child_id_created_at_index" ON "app"."story_texts" USING btree ("child_id","created_at");--> statement-breakpoint
-- ---------- Everything below is written by hand ----------
-- A level proposed by a model is still a level choice, so the rule's level and the probability must be there too
alter table app.game_sessions add constraint level_model_choice check (level_model is null or (rule_level is not null and char_length(level_model) <= 80));
--> statement-breakpoint
create trigger audit after insert or update on app.story_texts for each row execute function app.audit_write();
--> statement-breakpoint
alter table app.story_texts enable row level security;
--> statement-breakpoint
grant select, insert on app.story_texts to app_server;
--> statement-breakpoint
create policy true_dates on app.story_texts as restrictive for insert to app_server with check (created_at = now());
--> statement-breakpoint
create policy read on app.story_texts for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
-- A story is typed from one of this child's own Story Time rounds or story recordings, or from a visit
create policy add on app.story_texts for insert to app_server with check (
    app.can_read_child(child_id) and typed_by = app.account_id() and app.has_consent(child_id, 'care')
    and (session_id is null or exists (
        select 1 from app.game_sessions g where g.id = session_id and g.child_id = story_texts.child_id and g.game_key = 'story'))
    and (recording_id is null or (app.can_hear(child_id) and exists (
        select 1 from app.speech_recordings r where r.id = recording_id and r.child_id = story_texts.child_id and r.deleted_at is null)))
);
--> statement-breakpoint
-- Model notes: the signed-in server may only read them, and only for a linked professional. The background job writes them
-- as the owner. Notes about a voice or about body points need the family's consent to those as well.
alter table app.model_notes enable row level security;
--> statement-breakpoint
grant select on app.model_notes to app_server;
--> statement-breakpoint
create policy read on app.model_notes for select to app_server using (
    app.is_linked(child_id)
    and (head <> 'speech' or app.has_consent(child_id, 'voice'))
    and (head <> 'movement' or app.has_consent(child_id, 'camera'))
);
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body)
select purpose, 5, locale, case locale
    when 'en' then replace(body, 'Who can see it:', 'Computer models read game rounds and typed stories and write notes for the professionals you chose. A note is a hint for a person to check. It is never a diagnosis, and only those professionals see it.
Who can see it:')
    else replace(body, 'कौन देख सकता है:', 'कंप्यूटर मॉडल खेल और टाइप की गई कहानियाँ पढ़कर आपके चुने हुए विशेषज्ञों के लिए टिप्पणियाँ लिखते हैं। टिप्पणी सिर्फ़ एक संकेत है जिसे कोई इंसान जाँचता है। यह कभी निदान नहीं होती, और इसे सिर्फ़ वही विशेषज्ञ देखते हैं।
कौन देख सकता है:')
    end
from app.consent_documents where purpose = 'care' and version = 4;
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body)
select purpose, 3, locale, case locale
    when 'en' then replace(body, 'The sound is deleted after 180 days', 'A computer model may listen to a recording and point the therapist to the sounds to listen to first. It never tells your child anything.
The sound is deleted after 180 days')
    else replace(body, 'आवाज़ 180 दिन बाद हटा दी जाती है', 'एक कंप्यूटर मॉडल रिकॉर्डिंग सुनकर थेरेपिस्ट को बता सकता है कि पहले किन ध्वनियों पर ध्यान दें। वह बच्चे से कभी कुछ नहीं कहता।
आवाज़ 180 दिन बाद हटा दी जाती है')
    end
from app.consent_documents where purpose = 'voice' and version = 2;
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body) values
('camera', 3, 'en', 'DRAFT, not yet reviewed by a lawyer.
The Move Along game can use the camera to follow your child''s body while they copy a move. The video stays on your device and is never sent or saved. Only the places of 13 body points, such as shoulders, elbows and knees, are saved, a few times each second.
Why: so that a computer model can tell the professionals you chose which move it saw. It does not judge how well the move was done.
The Face Mirror game does not need this permission, because it saves nothing from the camera.
You can say no and still use everything else, and Move Along then works without the camera. You can withdraw at any time, and no new measurements will be saved.'),
('camera', 3, 'hi', 'मसौदा, अभी किसी वकील ने इसकी जाँच नहीं की है।
“साथ-साथ हिलो” खेल में कैमरा बच्चे के शरीर की हरकत देख सकता है, जब वह कोई हरकत दोहराता है। वीडियो आपके डिवाइस पर ही रहता है, न भेजा जाता है, न सहेजा जाता है। सिर्फ़ शरीर के 13 बिंदुओं, जैसे कंधे, कोहनी और घुटने, की जगह हर सेकंड कुछ बार सहेजी जाती है।
क्यों: ताकि एक कंप्यूटर मॉडल आपके चुने हुए विशेषज्ञों को बता सके कि उसने कौन सी हरकत देखी। वह यह नहीं आँकता कि हरकत कितनी अच्छी थी।
“चेहरे का आईना” खेल को इस अनुमति की ज़रूरत नहीं है, क्योंकि वह कैमरे से कुछ नहीं सहेजता।
आप मना करके भी बाकी सब कुछ इस्तेमाल कर सकते हैं, और तब “साथ-साथ हिलो” बिना कैमरे के चलता है। आप कभी भी अनुमति वापस ले सकते हैं, और तब नए माप नहीं सहेजे जाएँगे।');
