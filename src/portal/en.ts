export const en = {
    app: {
        name: 'Neurobridge', loading: 'Loading…', skip: 'Skip to content', signOut: 'Sign out', account: 'Account', home: 'Home', back: 'Back',
        save: 'Save', cancel: 'Cancel', testNotice: 'Test version. Use made-up details only, never a real child’s.',
        notConfigured: 'Signing in is not set up on this server yet.', demo: 'See the public demo', notFound: 'We could not find that page.', retry: 'Try again',
        language: 'Language'
    },
    error: {
        general: 'Something went wrong. Please try again.', offline: 'We could not reach the server. Check your internet and try again.',
        denied: 'You are not allowed to do this.', missing: 'We could not find that. Check it and try again.', exists: 'This has already been added.',
        invalid: 'Please check what you entered.', busy: 'Too many tries. Wait a minute, then try again.'
    },
    signIn: {
        title: 'Sign in', email: 'Email', password: 'Password', submit: 'Sign in', toSignUp: 'Create an account', toSignIn: 'I already have an account',
        signUpTitle: 'Create an account', signUpSubmit: 'Create account', passwordHint: 'At least 12 characters. A few random words work well.',
        wrong: 'That email and password do not match.', unconfirmed: 'Open the link we sent to your email first.', weak: 'Please choose a longer or less common password.',
        checkEmail: 'Check your email', checkEmailText: 'We sent a link to {{email}}. Open it on this device to finish.',
        forgot: 'I forgot my password', forgotTitle: 'Reset your password', forgotSubmit: 'Send me a link',
        forgotSent: 'If there is an account for {{email}}, a link is on its way.', newTitle: 'Choose a new password', newSubmit: 'Save password'
    },
    setUp: { title: 'Welcome', text: 'What should we call you? Professionals you choose will see this name.', name: 'Your name', submit: 'Continue' },
    mfa: {
        title: 'Two-step sign-in', enterText: 'Open your authenticator app and type the 6-digit code.', code: '6-digit code', submit: 'Confirm',
        wrong: 'That code did not work. Wait for a new one and try again.', setUp: 'Set up two-step sign-in',
        scan: 'Scan this picture with an authenticator app, such as Google Authenticator or Aegis. Then type the code it shows.',
        manual: 'Cannot scan? Type this key into the app:', on: 'Two-step sign-in is on.', off: 'Two-step sign-in is off. Turn it on to protect your account better.',
        required: 'People who work at a clinic must use two-step sign-in before they can see any record.'
    },
    home: {
        greeting: 'Hello, {{name}}', children: 'My children', none: 'Add your child to begin.', add: 'Add a child', patients: 'Patients',
        noPatients: 'No family has given you access yet. Tell them your code: {{code}}.', born: 'Born {{month}}'
    },
    addChild: {
        title: 'Add a child', name: 'Child’s first name', birthDate: 'Date of birth', birthHint: 'We keep only the month and year.', relationship: 'I am the child’s',
        languages: 'Languages spoken at home', submit: 'Add child',
        relationships: { mother: 'Mother', father: 'Father', grandparent: 'Grandparent', guardian: 'Guardian', other: 'Other' },
        languageNames: { hi: 'Hindi', en: 'English', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi', ur: 'Urdu', or: 'Odia' }
    },
    child: {
        nextStep: 'Next step', needsConsent: 'Decide what Neurobridge may store about {{name}}.', toConsent: 'Review permissions',
        needsCheckIn: 'Answer 10 short questions about {{name}}.', toCheckIn: 'Start the questions', allDone: 'You answered the questions this month. Nothing else to do right now.', again: 'Answer again',
        waitingConsent: 'The family has not given permission to store answers.',
        results: 'Past answers', noResults: 'No answers yet.', about: 'About', languages: 'Home languages', guardians: 'Family', areas: 'Areas followed', addArea: 'Follow {{area}}',
        noAreas: 'None chosen yet.', diagnoses: 'Diagnoses', noDiagnoses: 'None recorded. Only a professional can add one.',
        diagnosis: 'Diagnosis', diagnosedOn: 'Date (if known)', addDiagnosis: 'Record a diagnosis',
        areaNames: { autism: 'Autism', speech: 'Speech and language', attention: 'Attention', learning: 'Learning', movement: 'Movement' }
    },
    advice: {
        urgent: 'Please see a clinician', monitor: 'Talk to a clinician', routine: 'No concerns in these answers', incomplete: 'Not enough answers',
        urgentText: 'Several answers describe things worth checking. Show them to a doctor or a developmental specialist soon. This is not a diagnosis.',
        monitorText: 'At least one answer describes something worth asking about at your next visit. This is not a diagnosis.',
        routineText: 'These answers did not raise a concern today. If something worries you, talk to a doctor anyway.',
        incompleteText: 'Some questions were not answered, so there is no result.'
    },
    checkIn: {
        title: 'Questions about {{name}}', notValidated: 'These are practice questions, not a tested screening tool. Do not use them for a medical decision.',
        progress: 'Question {{n}} of {{total}}', yes: 'Yes', no: 'No', skip: 'Skip', finish: 'See the result', reviewTitle: 'Check your answers', skipped: 'Skipped', change: 'Change',
        done: 'Saved', toChild: 'Back to {{name}}'
    },
    sharing: {
        title: 'Permissions and sharing', permissions: 'Permissions', allowed: 'You said yes on {{date}}', refused: 'You said no on {{date}}', undecided: 'Not decided yet', read: 'Read the details',
        yes: 'Yes, I agree', no: 'No', withdraw: 'Withdraw', englishOnly: '',
        purposes: { care: 'Store my child’s details and answers', camera: 'Measure with the camera', voice: 'Record my child’s voice', research: 'Use results for research' },
        team: 'Professionals with access', noTeam: 'Nobody has access.', addTitle: 'Give a professional access', addText: 'Ask them for their Neurobridge code.', code: 'Code', find: 'Find',
        notFound: 'No professional has this code. Check it with them.', confirm: 'Give {{name}} access', registration: 'Registration number: {{number}} (not checked by Neurobridge yet)',
        noRegistration: 'No registration number given', end: 'End access', endFor: 'End access for {{name}}', careNeeded: 'They will see nothing until you agree to “{{purpose}}”.',
        family: 'Add another parent or guardian', familyText: 'They will see and change everything you can. You cannot undo this yourself.', familyRelationship: 'They are the child’s', familySubmit: 'Add guardian'
    },
    log: {
        title: 'Who opened or changed this record', note: 'Your own visits are left out.', none: 'Nothing yet.', someone: 'Someone', read: 'opened', insert: 'added', update: 'changed',
        entities: {
            'child profile': 'the profile', consents: 'permissions', 'care team': 'the care team', assessments: 'answers', assessment_results: 'a result', children: 'the child', child_identities: 'the name',
            'speech therapy': 'speech therapy', 'a voice recording': 'a voice recording', speech_histories: 'the speech background', speech_targets: 'a practice list', speech_recordings: 'a voice recording', speech_marks: 'a mark',
            games: 'game rounds', game_sessions: 'a game round', guardians: 'the family', care_links: 'access', child_packs: 'an area', diagnoses: 'a diagnosis'
        }
    },
    clinic: {
        staff: 'Staff', manage: 'Manage staff', add: 'Add a colleague', addText: 'They create an account first, then give you the code from their Account page.', role: 'Role', registration: 'Registration number', submit: 'Add',
        end: 'Remove', endFor: 'Remove {{name}}', roles: { clinician: 'Clinician', therapist: 'Therapist', clinic_admin: 'Clinic admin' }
    },
    games: {
        title: 'Games', choose: 'Choose a game', history: 'Past rounds', noHistory: 'No rounds yet.', notScore: 'These numbers describe one round. They are not a test result and cannot show a condition.',
        names: { memory: 'Memory Match', day: 'Day Builder', bubbles: 'Bubble Pop', stars: 'Star Catcher', listen: 'Listen and Find' },
        how: {
            memory: 'Look at the pictures. When they hide, find the two that are the same.', day: 'Touch what happens first in the day, then what comes next.',
            bubbles: 'Touch the bubbles to pop them.', stars: 'Touch when you see a star. Do not touch the cloud.', listen: 'Listen, then touch the right shape.'
        },
        play: 'Play', measure: 'Measure', playText: 'Gets easier or harder to suit the child.', measureText: 'The same short round for every child, so rounds can be compared.',
        start: 'Start', stop: 'Stop', stopTitle: 'Stop the game?', stopText: 'Grown-ups: type the answer to stop.', sum: 'What is {{a}} + {{b}}?', goOn: 'Keep playing',
        wellDone: 'All done!', helped: 'Did someone help the child?', yes: 'Yes', no: 'No', again: 'Play again', toGames: 'Back to the games', saved: 'Saved.', waiting: 'Saved on this device. It will be sent when the internet is back.',
        enough: 'That is a lot of rounds for one day. A break may be a good idea.', needsConsent: 'The family must first agree to storing answers.',
        numbers: 'What happened', round: '{{game}}, level {{level}}', watch: 'Watch', replay: 'Replay', playReplay: 'Play', pause: 'Pause', time: 'Time', seconds: '{{n}} seconds',
        ends: { finished: 'Finished', stopped: 'Stopped early', idle: 'Ended after a long pause', closed: 'The page was closed' },
        reasons: { first: 'first round', easy: 'last round was easy', hard: 'last round was hard', right: 'last round was about right', top: 'highest level', bottom: 'lowest level', 'not-finished': 'last round was not finished', offline: 'last round not available', measure: 'same for every child' },
        level: 'Level {{level}} ({{reason}})', helpedYes: 'Someone helped', helpedNo: 'Played alone', helpedUnknown: 'Help not recorded',
        card: 'Card {{n}}', dayPlaced: 'The day so far', bubbleBoard: 'Bubbles', starBoard: 'Touch when a star appears',
        sayAgain: 'Say it', noSound: 'No sound? Read this aloud', touch: 'Touch {{things}}.', then: ', then ', thing: 'the {{color}} {{shape}}',
        colors: { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow' }, shapes: { circle: 'circle', square: 'square', triangle: 'triangle', star: 'star' },
        pictures: { apple: 'Apple', car: 'Car', sun: 'Sun', fish: 'Fish', flower: 'Flower', house: 'House', cat: 'Cat', moon: 'Moon', bird: 'Bird', umbrella: 'Umbrella', star: 'Star' },
        steps: { wake: 'Wake up', breakfast: 'Breakfast', school: 'School', home: 'Come home', play: 'Play', dinner: 'Dinner', story: 'Story', sleep: 'Sleep' },
        measures: {
            pairsFound: 'Pairs found', pairs: 'Pairs', turns: 'Turns', avoidableMistakes: 'Missed a pair already seen', firstTapMs: 'Time to first touch (ms)',
            steps: 'Steps', rightFirstTry: 'Right at first try', wrongTaps: 'Wrong touches', hints: 'Hints shown', longestStepMs: 'Longest step (ms)',
            popped: 'Bubbles popped', bubbles: 'Bubbles shown', missedTaps: 'Touches that missed', meanPopMs: 'Average time to pop (ms)', offCenterPercent: 'Distance from centre (% of radius)',
            stars: 'Stars shown', starsMissed: 'Stars missed', clouds: 'Clouds shown', cloudsTapped: 'Clouds touched', meanReactionMs: 'Average reaction time (ms)', reactionSpreadMs: 'Reaction time spread (ms)',
            tooFast: 'Touches too fast to be a reaction', extraTaps: 'Touches when nothing was shown', instructions: 'Instructions answered', right: 'Right', thingsPerInstruction: 'Shapes per instruction', repeats: 'Repeats asked for',
            meanAnswerMs: 'Average answer time (ms)', readByAdult: 'Read by an adult (1 = yes)'
        }
    },
    speech: {
        title: 'Speech and language', open: 'Open speech therapy', back: 'Back to speech', needsConsent: 'Recording your child’s voice needs your permission first.', waitingConsent: 'The family has not agreed to voice recordings.',
        hearingFirst: 'There is no normal hearing test on record. Hearing loss can look like a speech delay, so ask a doctor about a hearing test first.',
        targets: 'Practice lists', noTargets: 'The therapist has not added anything yet.', noTargetsYet: 'Add a first list below.', ended: 'ended', start: 'Start', end: 'End this list',
        progress: '{{right}} of the last {{total}} marked right', noMarks: 'Nothing marked yet.', add: 'Add a practice list', targetTitle: 'Name, such as “K at the start”', stage: 'Use', kind: 'What the child says',
        stages: { assess: 'Assessment', practise: 'Home practice' }, kinds: { word: 'Words', sentence: 'Sentences', story: 'A story' }, items: 'What to say', itemsHint: 'One per line. For a story, write one line that tells the child what to do.',
        recordings: 'Recordings', noRecordings: 'No recordings.', kept: 'Sounds are deleted after 180 days. A parent can delete one at any time.', toReview: 'To review ({{n}})',
        history: 'Background', noHistory: 'Not answered yet.', changeHistory: 'Answer or change', hearing: 'Hearing test', concerns: 'What have you noticed? When did it start?',
        hearingAnswers: { unsure: 'Not sure', not_done: 'Not done', normal: 'Done, normal', problem: 'Done, a problem was found' },
        listen: 'Listen', mark: 'Mark', marks: { right: 'Right', close: 'Close', not_yet: 'Not yet', unclear: 'Cannot tell' }, note: 'Note for the family (optional)', noteFrom: 'From the therapist:',
        erase: 'Delete', sure: 'Delete this sound for good?', count: '{{n}} of {{total}}', model: 'Hear it', record: 'Speak', stop: 'Stop', recording: 'Recording…', retry: 'Try again', listenBack: 'Your recording',
        helped: 'Keep this one?', keepAlone: 'Yes, said alone', keepHelped: 'Yes, with help', sent: 'The therapist can listen to these now.',
        noMicrophone: 'We cannot use the microphone. Allow it in your browser, then try again.', noVoice: 'This device has no voice for this language. Say it to your child yourself.'
    },
    account: { title: 'Account', yourCode: 'Your code', codeText: 'Give this to a family or clinic that wants to add you.' }
};
export type Texts = typeof en;
