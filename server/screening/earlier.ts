/**
 * The ten yes or no questions the app asked until 28 December 2026. Nobody answers them any more: they are here so that earlier
 * results can still be read. The Hindi is a draft.
 */
import type { Instrument, Question } from '../../src/portal/screening.ts';

const ask = (id: string, idea: Question['idea'], en: string, hi: string): Question => ({ id, domain: null, idea, concernIf: 'no', text: { en, hi } });
export const earlier: Instrument = {
    key: 'demo-10', version: '2', questions: [
        ask('q1', 'together', 'Does your child look at you when you call their name?',
            'नाम पुकारने पर क्या आपका बच्चा आपकी ओर देखता है?'),
        ask('q2', 'sharing', 'Does your child point to show you something interesting (not to ask for it)?',
            'क्या आपका बच्चा आपको कोई दिलचस्प चीज़ दिखाने के लिए उँगली से इशारा करता है (माँगने के लिए नहीं)?'),
        ask('q3', 'pretend', 'Does your child engage in pretend play (e.g., feeding a doll)?',
            'क्या आपका बच्चा कल्पना वाले खेल खेलता है (जैसे गुड़िया को खाना खिलाना)?'),
        ask('q4', 'sharing', 'Does your child follow where you look when you point at something?',
            'जब आप किसी चीज़ की ओर इशारा करते हैं, तो क्या आपका बच्चा उस ओर देखता है?'),
        ask('q5', 'together', 'Does your child make eye contact with you during interaction?',
            'बातचीत या खेल के समय क्या आपका बच्चा आपसे नज़र मिलाता है?'),
        ask('q6', 'together', 'Does your child imitate your actions (e.g., clapping, waving)?',
            'क्या आपका बच्चा आपकी नकल करता है (जैसे ताली बजाना, हाथ हिलाना)?'),
        ask('q7', 'together', 'Does your child come to you for comfort when they are hurt or upset?',
            'चोट लगने या परेशान होने पर क्या आपका बच्चा दिलासे के लिए आपके पास आता है?'),
        ask('q8', 'together', 'Does your child show interest in other children?',
            'क्या आपका बच्चा दूसरे बच्चों में रुचि दिखाता है?'),
        ask('q9', 'sharing', 'Does your child bring objects to you to share interest (not just for help)?',
            'क्या आपका बच्चा आपको दिखाने के लिए चीज़ें लाता है (केवल मदद के लिए नहीं)?'),
        ask('q10', 'telling', 'Does your child use gestures (e.g., waving bye, shaking head) to communicate?',
            'क्या आपका बच्चा इशारों से बात करता है (जैसे बाय-बाय करना, सिर हिलाना)?')
    ]
};
