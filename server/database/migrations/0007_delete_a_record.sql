ALTER TABLE "app"."children" ADD COLUMN "delete_requested_at" timestamp with time zone;
--> statement-breakpoint
grant update (delete_requested_at) on app.children to app_server;
--> statement-breakpoint
-- The wait cannot be shortened by writing an older date
create policy true_delete_date on app.children as restrictive for update to app_server
    with check (delete_requested_at is null or delete_requested_at = now());
--> statement-breakpoint
-- While a record waits to be deleted, consent counts as withdrawn: professionals lose access and nothing new is saved.
create or replace function app.has_consent(child uuid, wanted app.consent_purpose) returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((
    select c.granted from app.consents c join app.children k on k.id = c.child_id
    where c.child_id = child and c.purpose = wanted and k.delete_requested_at is null order by c.id desc limit 1
), false) $$;
--> statement-breakpoint
insert into app.consent_documents (purpose, version, locale, body)
select purpose, 3, locale, case locale
    when 'en' then replace(body, 'What was already saved is kept until it is deleted. There is no button for that yet.',
        'What was already saved stays until you delete it. You can delete the whole record on this page. It is removed for good after 14 days, and until then any parent or guardian on the record can stop it. We keep only the list of who opened or changed the record, without the child''s name.')
    else replace(body, 'जो पहले सहेजा जा चुका है, वह हटाए जाने तक रहेगा। इसके लिए अभी कोई बटन नहीं है।',
        'जो पहले सहेजा जा चुका है, वह तब तक रहेगा जब तक आप उसे हटाते नहीं। आप इसी पेज पर पूरा रिकॉर्ड हटा सकते हैं। वह 14 दिन बाद हमेशा के लिए हट जाता है, और तब तक रिकॉर्ड से जुड़ा कोई भी माता-पिता या अभिभावक इसे रोक सकता है। हम सिर्फ़ यह सूची रखते हैं कि रिकॉर्ड किसने खोला या बदला, बच्चे के नाम के बिना।')
    end
from app.consent_documents where purpose = 'care' and version = 2;
