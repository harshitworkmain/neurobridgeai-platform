ALTER TYPE "app"."model_head" ADD VALUE 'looking';--> statement-breakpoint
-- ---------- Everything below is written by hand ----------
-- Notes about where the child looked need the family's consent to the camera, as notes about body points do.
-- Compared as text, because a new value of a type cannot be used in the transaction that adds it.
drop policy read on app.model_notes;
--> statement-breakpoint
create policy read on app.model_notes for select to app_server using (
    app.is_linked(child_id)
    and (head::text <> 'speech' or app.has_consent(child_id, 'voice'))
    and (head::text not in ('movement', 'looking') or app.has_consent(child_id, 'camera'))
);
--> statement-breakpoint
-- The server keeps looks only for a family that agreed to version 4 or later (EYES_TEXT in server/api/routes.ts)
insert into app.consent_documents (purpose, version, locale, body) values
('camera', 4, 'en', 'DRAFT, not yet reviewed by a lawyer.
Some games can use the camera, and only when a grown-up switches it on. The video stays on your device and is never sent or saved.
The Move Along game follows your child''s body while they copy a move. Only the places of 13 body points, such as shoulders, elbows and knees, are saved, a few times each second.
On a computer, Star Catcher, Letter Detective and Look Where? can follow where your child looks. Your child first touches nine dots. Only one place on the screen is saved each second, or that the face was turned away.
Why: so that the professionals you chose can see which move a computer model saw, and how long your child looked at the game. The models do not judge how well a move was done or how well your child pays attention.
The Face Mirror game does not need this permission, because it saves nothing from the camera.
You can say no and still use everything else, and these games then work without the camera. You can withdraw at any time, and no new measurements will be saved.'),
('camera', 4, 'hi', 'मसौदा, अभी किसी वकील ने इसकी जाँच नहीं की है।
कुछ खेल कैमरे का इस्तेमाल कर सकते हैं, और सिर्फ़ तब जब कोई बड़ा उसे चालू करे। वीडियो आपके डिवाइस पर ही रहता है, न भेजा जाता है, न सहेजा जाता है।
“साथ-साथ हिलो” खेल बच्चे के शरीर की हरकत देखता है, जब वह कोई हरकत दोहराता है। सिर्फ़ शरीर के 13 बिंदुओं, जैसे कंधे, कोहनी और घुटने, की जगह हर सेकंड कुछ बार सहेजी जाती है।
कंप्यूटर पर “तारा पकड़ो”, “अक्षर जासूस” और “कहाँ देख रहा है?” यह देख सकते हैं कि बच्चा कहाँ देखता है। बच्चा पहले नौ बिंदु छूता है। हर सेकंड स्क्रीन पर सिर्फ़ एक जगह सहेजी जाती है, या यह कि चेहरा मुड़ा हुआ था।
क्यों: ताकि आपके चुने हुए विशेषज्ञ देख सकें कि कंप्यूटर मॉडल ने कौन सी हरकत देखी, और बच्चे ने कितनी देर खेल की ओर देखा। मॉडल यह नहीं आँकते कि हरकत कितनी अच्छी थी या बच्चा कितना ध्यान देता है।
“चेहरे का आईना” खेल को इस अनुमति की ज़रूरत नहीं है, क्योंकि वह कैमरे से कुछ नहीं सहेजता।
आप मना करके भी बाकी सब कुछ इस्तेमाल कर सकते हैं, और तब ये खेल बिना कैमरे के चलते हैं। आप कभी भी अनुमति वापस ले सकते हैं, और तब नए माप नहीं सहेजे जाएँगे।');
