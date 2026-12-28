/**
 * The statements a parent agrees or disagrees with, one set for each age, in five areas of behaviour and thinking.
 *
 * Written for this project. What they ask about comes from the signs that these organisations publish for parents; no sentence is
 * copied from them or from a published questionnaire, and none of them has seen or approved this:
 * CDC (autism, ADHD, milestones by age), ASHA (speech and language), Reading Rockets (dyslexia), NHS (developmental coordination disorder).
 * The links and the terms of use are in docs/screening.md.
 *
 * NOT a tested screening tool. The Hindi is a DRAFT. A clinician and a Hindi expert must review every line.
 */
import type { Domain, Instrument, Question, SetKey } from '../../src/portal/screening.ts';

type Line = [idea: Question['idea'], concernIf: 'agree' | 'disagree', en: string, hi: string];
const LOST: Line = [null, 'agree', 'My child has lost words or skills they used to have.', 'मेरा बच्चा ऐसे शब्द या काम भूल गया है जो उसे पहले आते थे।'];
const STUCK: Line = ['telling', 'agree', 'My child often gets stuck when talking, and repeats or stretches the first sound of a word.', 'मेरा बच्चा बोलते समय अक्सर अटकता है और शब्द की पहली आवाज़ दोहराता या खींचता है।'];
const UPSET: Line = [null, 'agree', 'Small changes in the day, or everyday sounds, lights or clothes, upset my child a lot.', 'दिन में छोटे बदलाव, या रोज़ की आवाज़ें, रोशनी या कपड़े मेरे बच्चे को बहुत परेशान करते हैं।'];
const CLUMSY: Line = ['moving', 'agree', 'My child trips, bumps into things or drops things much more than other children of this age.', 'मेरा बच्चा इस उम्र के दूसरे बच्चों से कहीं ज़्यादा लड़खड़ाता, टकराता या चीज़ें गिराता है।'];

const sets: Record<SetKey, Record<Domain, Line[]>> = {
    // From 2 to just under 4 years
    'screen-2': {
        social: [
            ['together', 'disagree', 'My child looks at me or answers when I call their name.', 'नाम पुकारने पर मेरा बच्चा मेरी ओर देखता है या जवाब देता है।'],
            ['sharing', 'disagree', 'My child points at things, or brings them to me, just to show me.', 'मेरा बच्चा मुझे सिर्फ़ दिखाने के लिए चीज़ों की ओर इशारा करता है या उन्हें मेरे पास लाता है।'],
            ['together', 'disagree', 'My child notices when someone is hurt or upset.', 'किसी को चोट लगे या कोई दुखी हो, तो मेरे बच्चे का ध्यान उस पर जाता है।'],
            ['together', 'disagree', 'My child likes to watch other children or to play near them.', 'मेरे बच्चे को दूसरे बच्चों को देखना या उनके पास खेलना अच्छा लगता है।'],
            ['pretend', 'agree', 'My child does the same thing again and again, such as lining up toys, spinning or flapping the hands.', 'मेरा बच्चा एक ही चीज़ बार-बार करता है, जैसे खिलौनों की लाइन बनाना, गोल घूमना या हाथ फड़फड़ाना।'],
            UPSET
        ],
        speech: [
            ['telling', 'disagree', 'My child puts two or more words together, such as “more milk”.', 'मेरा बच्चा दो या ज़्यादा शब्द जोड़कर बोलता है, जैसे “और दूध”।'],
            ['telling', 'disagree', 'My child asks for things with words, signs or gestures, not only by crying or pulling me.', 'मेरा बच्चा चीज़ें शब्दों या इशारों से माँगता है, सिर्फ़ रोकर या मुझे खींचकर नहीं।'],
            ['telling', 'disagree', 'People outside the family understand much of what my child says.', 'परिवार के बाहर के लोग मेरे बच्चे की काफ़ी बातें समझ लेते हैं।'],
            ['telling', 'disagree', 'My child understands a simple request without being shown, such as “bring your shoes”.', 'मेरा बच्चा बिना दिखाए आसान बात समझता है, जैसे “अपने जूते लाओ”।'],
            STUCK
        ],
        attention: [
            ['focus', 'disagree', 'My child stays with a toy they like for a few minutes.', 'मेरा बच्चा अपने पसंद के खिलौने के साथ कुछ मिनट तक खेलता रहता है।'],
            ['focus', 'disagree', 'My child sits with me to look at a short book.', 'मेरा बच्चा मेरे साथ बैठकर छोटी किताब देखता है।'],
            ['focus', 'agree', 'My child is on the move nearly all the time, much more than other children of this age.', 'मेरा बच्चा लगभग हर समय भागता-दौड़ता रहता है, इस उम्र के दूसरे बच्चों से कहीं ज़्यादा।'],
            ['focus', 'agree', 'My child runs off or climbs into danger even after I stop them.', 'मेरे रोकने के बाद भी मेरा बच्चा भाग जाता है या ख़तरे वाली जगह पर चढ़ जाता है।'],
            ['focus', 'agree', 'Waiting, even for a moment, is much harder for my child than for other children of this age.', 'थोड़ी देर रुकना भी मेरे बच्चे के लिए इस उम्र के दूसरे बच्चों से कहीं ज़्यादा मुश्किल है।']
        ],
        learning: [
            ['learning', 'disagree', 'My child points to pictures or parts of the body when I name them.', 'मेरे नाम लेने पर मेरा बच्चा तस्वीरों या शरीर के अंगों की ओर इशारा करता है।'],
            ['learning', 'disagree', 'My child finds out how simple things work, such as switches, lids or buttons on a toy.', 'मेरा बच्चा समझ लेता है कि आसान चीज़ें कैसे चलती हैं, जैसे स्विच, ढक्कन या खिलौने के बटन।'],
            ['pretend', 'disagree', 'My child uses two toys together, such as putting toy food on a plate.', 'मेरा बच्चा दो खिलौनों से एक साथ खेलता है, जैसे खिलौने का खाना प्लेट में रखना।'],
            ['learning', 'disagree', 'My child learns something new after seeing it a few times.', 'मेरा बच्चा कोई नई चीज़ कुछ बार देखकर सीख लेता है।']
        ],
        movement: [
            ['moving', 'disagree', 'My child runs, and kicks a ball.', 'मेरा बच्चा दौड़ता है और गेंद को पैर से मारता है।'],
            ['moving', 'disagree', 'My child eats with a spoon or with the fingers without much help.', 'मेरा बच्चा ज़्यादा मदद के बिना चम्मच या हाथ से खाता है।'],
            ['moving', 'disagree', 'My child stacks blocks, or puts small things into a cup.', 'मेरा बच्चा ब्लॉक एक के ऊपर एक रखता है या छोटी चीज़ें कप में डालता है।'],
            CLUMSY
        ],
        lost: [LOST]
    },
    // From 4 to just under 6 years
    'screen-4': {
        social: [
            ['together', 'disagree', 'My child looks at me when we talk or play.', 'बात करते या खेलते समय मेरा बच्चा मेरी ओर देखता है।'],
            ['sharing', 'disagree', 'My child shows me things they like, or tells me about them.', 'मेरा बच्चा मुझे अपनी पसंद की चीज़ें दिखाता है या उनके बारे में बताता है।'],
            ['pretend', 'disagree', 'My child plays at being someone else, such as a teacher or an animal.', 'मेरा बच्चा कोई और बनने का खेल खेलता है, जैसे टीचर या कोई जानवर।'],
            ['together', 'disagree', 'My child joins in when other children play.', 'जब दूसरे बच्चे खेलते हैं, तो मेरा बच्चा भी साथ खेलता है।'],
            ['pretend', 'agree', 'My child plays in exactly the same way each time, or repeats movements such as rocking or flapping the hands.', 'मेरा बच्चा हर बार बिल्कुल एक ही तरह से खेलता है, या झूलने या हाथ फड़फड़ाने जैसी हरकतें दोहराता है।'],
            UPSET
        ],
        speech: [
            ['telling', 'disagree', 'My child speaks in sentences of four or more words.', 'मेरा बच्चा चार या ज़्यादा शब्दों के वाक्य बोलता है।'],
            ['telling', 'disagree', 'My child answers simple questions, such as “What did you do today?”', 'मेरा बच्चा आसान सवालों के जवाब देता है, जैसे “आज तुमने क्या किया?”'],
            ['telling', 'disagree', 'People outside the family understand most of what my child says.', 'परिवार के बाहर के लोग मेरे बच्चे की ज़्यादातर बातें समझ लेते हैं।'],
            ['telling', 'disagree', 'My child can tell me about something that happened, one thing after the other.', 'मेरा बच्चा बता सकता है कि क्या हुआ था, एक के बाद एक बात।'],
            STUCK
        ],
        attention: [
            ['focus', 'disagree', 'My child stays with a story or a craft for five to ten minutes.', 'मेरा बच्चा पाँच से दस मिनट तक कहानी या हाथ के काम में लगा रहता है।'],
            ['focus', 'disagree', 'My child waits for their turn in a game most of the time.', 'खेल में मेरा बच्चा ज़्यादातर अपनी बारी का इंतज़ार करता है।'],
            ['focus', 'agree', 'My child is on the move nearly all the time, much more than other children of this age.', 'मेरा बच्चा लगभग हर समय भागता-दौड़ता रहता है, इस उम्र के दूसरे बच्चों से कहीं ज़्यादा।'],
            ['focus', 'agree', 'My child is so easily distracted that they rarely finish what they begin.', 'मेरे बच्चे का ध्यान इतनी जल्दी भटकता है कि वह शुरू किया काम कम ही पूरा करता है।'],
            ['focus', 'agree', 'My child interrupts others or grabs things far more than other children of this age.', 'मेरा बच्चा इस उम्र के दूसरे बच्चों से कहीं ज़्यादा बीच में टोकता है या चीज़ें छीनता है।']
        ],
        learning: [
            ['learning', 'disagree', 'My child names some colours and counts a few things.', 'मेरा बच्चा कुछ रंगों के नाम बताता है और कुछ चीज़ें गिन लेता है।'],
            ['learning', 'disagree', 'My child knows what comes next in a story they have heard often.', 'कई बार सुनी हुई कहानी में मेरा बच्चा जानता है कि आगे क्या होगा।'],
            ['learning', 'disagree', 'My child enjoys rhymes and notices when two words sound alike.', 'मेरे बच्चे को तुकबंदी अच्छी लगती है और वह पहचानता है कि दो शब्द सुनने में एक जैसे हैं।'],
            ['learning', 'disagree', 'My child remembers and does two things I ask for together, such as “wash your hands and come to eat”.', 'मेरा बच्चा एक साथ कही दो बातें याद रखकर करता है, जैसे “हाथ धो लो और खाने आ जाओ”।']
        ],
        movement: [
            ['moving', 'disagree', 'My child catches a large ball most of the time.', 'मेरा बच्चा ज़्यादातर बड़ी गेंद पकड़ लेता है।'],
            ['moving', 'disagree', 'My child draws a simple person, with a head and some other parts.', 'मेरा बच्चा एक आसान सा इंसान बनाता है, जिसमें सिर और कुछ और अंग हों।'],
            ['moving', 'disagree', 'My child undoes buttons, or pours a drink, without much help.', 'मेरा बच्चा ज़्यादा मदद के बिना बटन खोलता है या गिलास में पानी डालता है।'],
            CLUMSY
        ],
        lost: [LOST]
    },
    // From 6 to 12 years
    'screen-6': {
        social: [
            ['together', 'disagree', 'My child listens as well as talks in a conversation.', 'बातचीत में मेरा बच्चा बोलता भी है और सुनता भी है।'],
            ['sharing', 'disagree', 'My child tells me about things they enjoyed or that matter to them.', 'मेरा बच्चा मुझे उन चीज़ों के बारे में बताता है जो उसे अच्छी लगीं या जो उसके लिए ज़रूरी हैं।'],
            ['together', 'disagree', 'My child can tell from a face or a voice how someone feels.', 'मेरा बच्चा चेहरे या आवाज़ से समझ लेता है कि कोई कैसा महसूस कर रहा है।'],
            ['together', 'disagree', 'My child has at least one friend they like to spend time with.', 'मेरे बच्चे का कम से कम एक दोस्त है जिसके साथ उसे समय बिताना अच्छा लगता है।'],
            ['pretend', 'agree', 'One interest or routine is so strong that it gets in the way of other things.', 'मेरे बच्चे की कोई एक रुचि या आदत इतनी पक्की है कि उससे बाकी कामों में रुकावट आती है।'],
            UPSET
        ],
        speech: [
            ['telling', 'disagree', 'When my child tells what happened, someone who was not there can follow it.', 'मेरा बच्चा जब बताता है कि क्या हुआ, तो जो वहाँ नहीं था वह भी समझ जाता है।'],
            ['telling', 'disagree', 'My child understands spoken instructions with several steps.', 'मेरा बच्चा बोलकर दिए गए कई कदमों वाले निर्देश समझता है।'],
            ['telling', 'disagree', 'People outside the family understand nearly everything my child says.', 'परिवार के बाहर के लोग मेरे बच्चे की लगभग हर बात समझ लेते हैं।'],
            ['telling', 'agree', 'My child often cannot find the word they want to say.', 'मेरे बच्चे को अक्सर वह शब्द नहीं मिलता जो वह बोलना चाहता है।'],
            STUCK
        ],
        attention: [
            ['focus', 'agree', 'My child often leaves homework or small jobs half done.', 'मेरा बच्चा अक्सर होमवर्क या छोटे काम अधूरे छोड़ देता है।'],
            ['focus', 'agree', 'My child is easily distracted, even from things they want to do.', 'मेरे बच्चे का ध्यान आसानी से भटक जाता है, उन कामों से भी जो वह करना चाहता है।'],
            ['focus', 'agree', 'My child often loses or forgets things they need, such as books or a water bottle.', 'मेरा बच्चा अक्सर ज़रूरी चीज़ें खो देता या भूल जाता है, जैसे किताबें या पानी की बोतल।'],
            ['focus', 'disagree', 'My child can stay seated when it is expected, such as in class or at a meal.', 'जहाँ बैठे रहना हो, जैसे क्लास में या खाते समय, वहाँ मेरा बच्चा बैठा रह सकता है।'],
            ['focus', 'disagree', 'My child waits for their turn and lets others finish speaking.', 'मेरा बच्चा अपनी बारी का इंतज़ार करता है और दूसरों को बात पूरी करने देता है।']
        ],
        learning: [
            ['learning', 'disagree', 'My child reads about as well as others in their class.', 'मेरा बच्चा लगभग उतना ही अच्छा पढ़ता है जितना उसकी क्लास के दूसरे बच्चे।'],
            ['learning', 'disagree', 'My child spells and writes words about as well as others in their class.', 'मेरा बच्चा शब्द लगभग उतने ही सही लिखता है जितने उसकी क्लास के दूसरे बच्चे।'],
            ['learning', 'disagree', 'My child works with numbers about as well as others in their class.', 'मेरा बच्चा गिनती और हिसाब लगभग उतना ही अच्छा करता है जितना उसकी क्लास के दूसरे बच्चे।'],
            ['learning', 'agree', 'My child needs far more time for reading or homework than others in their class.', 'मेरे बच्चे को पढ़ने या होमवर्क में अपनी क्लास के दूसरे बच्चों से कहीं ज़्यादा समय लगता है।']
        ],
        movement: [
            ['moving', 'disagree', 'My child runs, jumps and catches a ball about as well as others of this age.', 'मेरा बच्चा इस उम्र के दूसरे बच्चों जितना ही अच्छा दौड़ता, कूदता और गेंद पकड़ता है।'],
            ['moving', 'disagree', 'My child dresses without help, including buttons or laces.', 'मेरा बच्चा बिना मदद के कपड़े पहनता है, बटन या फ़ीते के साथ भी।'],
            ['moving', 'agree', 'Writing, drawing or cutting with scissors is very hard for my child.', 'लिखना, चित्र बनाना या कैंची से काटना मेरे बच्चे के लिए बहुत मुश्किल है।'],
            CLUMSY
        ],
        lost: [LOST]
    }
};

export const statements = Object.fromEntries(Object.entries(sets).map(([key, areas]) => [key, {
    key, version: '1', questions: Object.entries(areas).flatMap(([domain, lines]) =>
        lines.map(([idea, concernIf, en, hi], i) => ({ id: `${domain}${i + 1}`, domain: domain as Domain, idea, concernIf, text: { en, hi } })))
}])) as Record<SetKey, Instrument>;
