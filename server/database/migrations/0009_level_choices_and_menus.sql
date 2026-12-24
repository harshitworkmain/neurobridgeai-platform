CREATE TABLE "app"."game_menus" (
	"id" uuid PRIMARY KEY NOT NULL,
	"child_id" uuid NOT NULL,
	"shown" text[] NOT NULL,
	"moved" text[] NOT NULL,
	"calm" boolean NOT NULL,
	"opened_at" text NOT NULL,
	"chosen" text,
	"chosen_mode" "app"."game_mode",
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD COLUMN "rule_level" integer;--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD COLUMN "level_by_chance" boolean;--> statement-breakpoint
ALTER TABLE "app"."game_sessions" ADD COLUMN "level_probability" double precision;--> statement-breakpoint
ALTER TABLE "app"."game_menus" ADD CONSTRAINT "game_menus_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "app"."children"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."game_menus" ADD CONSTRAINT "game_menus_recorded_by_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_menus_child_id_created_at_index" ON "app"."game_menus" USING btree ("child_id","created_at");--> statement-breakpoint
-- Either the whole choice is known or none of it
alter table app.game_sessions add constraint level_choice check (
    num_nulls(rule_level, level_by_chance, level_probability) in (0, 3) and rule_level between 1 and 5 and level_probability > 0 and level_probability <= 1
);
--> statement-breakpoint
alter table app.game_menus add constraint one_choice check ((chosen is null) = (chosen_mode is null));
--> statement-breakpoint
alter table app.game_menus enable row level security;
--> statement-breakpoint
grant select, insert, update (chosen, chosen_mode) on app.game_menus to app_server;
--> statement-breakpoint
create policy true_dates on app.game_menus as restrictive for insert to app_server with check (created_at = now());
--> statement-breakpoint
create policy read on app.game_menus for select to app_server using (app.can_read_child(child_id));
--> statement-breakpoint
create policy add on app.game_menus for insert to app_server with check (
    app.can_read_child(child_id) and recorded_by = app.account_id() and app.has_consent(child_id, 'care')
);
--> statement-breakpoint
-- The choice is added once, by the person who opened the page, within a day
create policy choose on app.game_menus for update to app_server
    using (app.can_read_child(child_id) and recorded_by = app.account_id() and chosen is null and created_at > now() - interval '1 day')
    with check (app.has_consent(child_id, 'care') and chosen is not null);
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body)
select purpose, 4, locale, case locale
    when 'en' then replace(replace(body, 'your answers, game rounds, therapy plan,', 'your answers, game rounds, which games the app showed and which one was chosen, therapy plan,'),
        'Who can see it:', 'Now and then a game picks a level one step easier or harder by chance. This and the list of games shown help us learn which games and levels suit children.
Who can see it:')
    else replace(replace(body, 'आपके जवाब, खेल, थेरेपी योजना,', 'आपके जवाब, खेल, ऐप ने कौन से खेल दिखाए और कौन सा चुना गया, थेरेपी योजना,'),
        'कौन देख सकता है:', 'कभी-कभी खेल संयोग से एक कदम आसान या कठिन स्तर चुनता है। इससे और दिखाए गए खेलों की सूची से हम सीखते हैं कि बच्चों के लिए कौन से खेल और स्तर ठीक हैं।
कौन देख सकता है:')
    end
from app.consent_documents where purpose = 'care' and version = 3;
