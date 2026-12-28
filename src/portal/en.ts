export const en = {
    app: {
        name: 'Neurobridge', loading: 'Loading…', slow: 'This is taking longer than usual. It is still loading, and nothing has been decided or lost.', offline: 'You are offline. What you enter stays on this device until the internet is back.', menu: 'Main menu', parts: 'Parts of this record', next: 'Next', leave: 'Save and leave', skip: 'Skip to content', signOut: 'Sign out', account: 'Account', home: 'Home', back: 'Back',
        save: 'Save', cancel: 'Cancel', testNotice: 'Test version. Use made-up details only, never a real child’s.',
        notConfigured: 'Signing in is not set up on this server yet.', notFound: 'We could not find that page.', retry: 'Try again',
        language: 'Language', choose: 'Choose…'
    },
    error: {
        general: 'Something went wrong. Please try again.', offline: 'We could not reach the server. Check your internet and try again.',
        denied: 'You are not allowed to do this.', missing: 'We could not find that. Check it and try again.', exists: 'This has already been added.',
        invalid: 'Please check what you entered.', busy: 'Too many tries. Wait a minute, then try again.'
    },
    welcome: { line: 'Therapy at home and in the clinic, joined up.' },
    safety: { label: 'Emergency', call: 'Call 112', text: 'If your child cannot breathe well, has a fit, or cannot be woken, do not use this app. Call 112 now.' },
    check: {
        missing: 'Please fill this in.', email: 'This does not look like an email address.', short: 'Please use at least {{n}} characters.', code: 'Type the 6 digits from your app.', range: 'Please choose a value that is allowed here.',
        show: 'Show', hide: 'Hide', showTyped: 'Show what I typed', hideTyped: 'Hide what I typed'
    },
    signIn: {
        title: 'Sign in', email: 'Email', password: 'Password', submit: 'Sign in', toSignUp: 'Create an account', toSignIn: 'I already have an account',
        signUpTitle: 'Create an account', signUpSubmit: 'Create account', passwordHint: 'At least 12 characters. A few random words work well.',
        wrong: 'That email and password do not match.', unconfirmed: 'Open the link we sent to your email first.', weak: 'Please choose a longer or less common password.',
        checkEmail: 'Check your email', checkEmailText: 'We sent a link to {{email}}. Open it on this device to finish.',
        forgot: 'I forgot my password', forgotTitle: 'Reset your password', forgotSubmit: 'Send me a link',
        forgotSent: 'If there is an account for {{email}}, a link is on its way.', newTitle: 'Choose a new password', newSubmit: 'Save password'
    },
    guest: {
        title: 'Look around without an account', text: 'See the whole app with a made-up family. Change between the parent and the therapist at any time.', start: 'Look around', starting: 'Making a made-up family…',
        as: { parent: 'You are looking around as a made-up parent. Everything is deleted after a few hours.', therapist: 'You are looking around as a made-up therapist. Everything is deleted after a few hours.' },
        to: { parent: 'See as the parent', therapist: 'See as the therapist' }, leave: 'Leave', over: 'Your time to look around is over, and what you entered is deleted. You can start again.',
        off: 'Looking around without an account is switched off on this server.', full: 'Too many people are looking around right now. Please try again later.', noCalls: 'Video calls need two real accounts, so they do not work while you look around.', noEmail: 'Guests get no emails.'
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
        lead: 'Pick a child to see what comes next.', leadNew: 'Add your child to begin. It takes about a minute.', leadClinic: 'The children whose families gave you access are below.', how: 'How it works',
        steps: [['Add your child', 'A first name, a birth month and your languages.'], ['Decide what is stored', 'You say yes or no to each thing, and can change your mind.'], ['Play, practise, share', 'Games and practice at home, and only the professionals you choose can see them.']],
        community: 'Ask other families and professionals. Nobody sees your name.', drafts: 'Attention, learning and movement, waiting for specialists to correct.',
        noPatients: 'No family has given you access yet. Tell them your code: {{code}}.', born: 'Born {{month}}', toReview: '{{n}} recordings to review', lastAnswers: 'Last answers: {{date}}', lastPractice: 'Last practice: {{date}}',
        attention: { urgent: 'Look first: several answers raise a concern', more: 'More answers raise a concern than last time' }, toSign: 'Answers to sign off', quiet: 'No home practice for two weeks'
    },
    addChild: {
        title: 'Add a child', name: 'Child’s first name', birthDate: 'Date of birth', birthHint: 'We keep only the month and year.', relationship: 'I am the child’s',
        askName: 'What is your child’s first name?', askBirth: 'When was {{name}} born?', askRelationship: 'Who are you to {{name}}?', askLanguages: 'Which languages does {{name}} hear at home?',
        languages: 'Languages spoken at home', submit: 'Add child',
        relationships: { mother: 'Mother', father: 'Father', grandparent: 'Grandparent', guardian: 'Guardian', other: 'Other' },
        languageNames: { hi: 'Hindi', en: 'English', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi', ur: 'Urdu', or: 'Odia' }
    },
    child: {
        nextStep: 'Next step', needsConsent: 'Decide what Neurobridge may store about {{name}}.', toConsent: 'Review permissions',
        needsCheckIn: 'Do the screening check for {{name}}. The questions take about 5 minutes.', toCheckIn: 'Start the check', allDone: 'You did the check this month. Nothing else to do right now.', again: 'Do it again',
        waitingConsent: 'The family has not given permission to store answers.',
        results: 'Past answers', noResults: 'No answers yet.', about: 'About', languages: 'Home languages', guardians: 'Family', areas: 'Areas followed', addArea: 'Follow {{area}}',
        noAreas: 'None chosen yet.', diagnoses: 'Diagnoses', noDiagnoses: 'None recorded. Only a professional can add one.',
        diagnosis: 'Diagnosis', diagnosedOn: 'Date (if known)', addDiagnosis: 'Record a diagnosis',
        otherDiagnosis: 'Name of the diagnosis',
        conditions: {
            '6A02': 'Autism spectrum disorder', '6A01': 'Developmental speech or language disorder', '6A05': 'Attention deficit hyperactivity disorder', '6A03': 'Developmental learning disorder',
            '6A04': 'Developmental motor coordination disorder', '6A00': 'Disorder of intellectual development', other: 'Another one'
        },
        areaNames: { autism: 'Autism', speech: 'Speech and language', attention: 'Attention', learning: 'Learning', movement: 'Movement' }
    },
    tiles: {
        games: 'Short games to play together. The therapist can watch each round again.', speech: 'Say words aloud, listen back, and send them to the therapist.', plan: 'Goals, and small things to do at home.', visits: 'Plan visits and read the notes shared with you.', report: 'One page to print or show to a doctor.',
        models: 'What the computer models noticed in the games, recordings and stories. Hints for you to check, never a diagnosis. The family does not see them.'
    },
    advice: {
        urgent: 'Please see a clinician', monitor: 'Talk to a clinician', routine: 'No concerns in these answers', incomplete: 'Not enough answers',
        urgentText: 'Several answers describe things worth checking. Show them to a doctor or a developmental specialist soon. This is not a diagnosis.',
        monitorText: 'At least one answer describes something worth asking about at your next visit. This is not a diagnosis.',
        routineText: 'These answers did not raise a concern today. If something worries you, talk to a doctor anyway.',
        incompleteText: 'Some statements were not answered, so there is no result.'
    },
    checkIn: {
        title: 'Screening check for {{name}}', notValidated: 'Nobody has tested this check yet. It cannot show or rule out any condition. Do not use it for a medical decision.',
        progress: 'Statement {{n}} of {{total}}', skip: 'Skip', finish: 'See the result', reviewTitle: 'Check your answers', skipped: 'Skipped', change: 'Change',
        answers: { agree: 'Agree', slightly_agree: 'Slightly agree', neutral: 'Neutral', slightly_disagree: 'Slightly disagree', disagree: 'Disagree', yes: 'Yes', no: 'No' },
        begin: 'Begin', carryOn: 'Carry on', startOver: 'Start over', saving: 'Saving…', step: 'step {{n}} of {{total}}', reviewText: 'Change anything that is not right. Nothing is sent until you ask for the result.',
        about1: '{{n}} short statements, about 5 minutes', about2: 'You can skip any question', about3: 'You can change every answer before you finish', kept: 'Your answers are kept on this device until you finish.', emergency: 'In an emergency, call 112.',
        nextTitle: 'What you can do now', nextSteps: ['Write down two or three moments that made you wonder, with the day.', 'Take the summary page to your child’s doctor.', 'If your child loses words or skills they had, see a doctor soon.'],
        done: 'Your answers are saved', toChild: 'Back to {{name}}'
    },
    screening: {
        intro: 'Three parts, in any order. The advice comes from your answers alone. The camera and the recordings are extra material for your child’s professional.',
        parts: { questions: 'Your answers', camera: 'Games with the camera', speech: 'Say the pictures' }, states: { new: 'Not started', begun: 'Begun', done: 'Done' },
        areas: { social: 'Being with others', speech: 'Talking and understanding', attention: 'Attention and self-control', learning: 'Thinking and learning', movement: 'Moving', lost: 'Lost skills' },
        concerns: { much: 'Stands out', some: 'Some concern', none: 'No concern raised', open: 'Not answered' },
        scale: 'How much do you agree?', age: 'This check is for children from 2 to 12 years. If something worries you, do not wait: talk to your child’s doctor now.',
        cameraText: 'Your child copies a few big moves, about 2 minutes. On a computer there is also a short game that follows the eyes. The app saves points and numbers, never a picture.',
        moves: 'Copy the moves', stars: 'Catch the stars', eyesComputer: 'The game that follows the eyes needs a computer and your yes to the newest camera text.',
        speechText: 'Your child names 8 pictures aloud, about 2 minutes. The professionals you chose can listen to the recordings.', speechStart: 'Start the recordings', speechAgain: 'Record again', saidCount: '{{n}} of {{total}} pictures recorded',
        language: 'Which language will your child use?', needsConsent: 'You have not said yes to this yet.', waitingConsent: 'The family has not said yes to this yet.',
        finishText: 'You can leave out a part and still see the result.', finishFirst: 'Answer at least one statement to see a result.', toParts: 'Keep these answers', back: 'Back to the screening check',
        kept: 'The camera games and recordings are saved beside your answers. They did not change this advice.',
        cameraTitle: 'Can the camera see your child?', cameraHow: 'Step back until the head, arms and hips are in the picture. Turn on a light. One child only.', seen: 'Good, your child is in the picture.', notSeen: 'We cannot see the body yet.', withoutCamera: 'Go on without the camera',
        list: 'Screening pictures', ask: 'What is this?', word: 'For the grown-up: do not say the word first. It is',
        others: 'Camera and speech', othersText: 'These parts do not change the advice.', noOthers: 'These parts were left out.', said: 'Said aloud: {{list}}',
        models: 'What the models noticed', modelsText: 'Only professionals see this. These are hints to check by watching and listening yourself, never findings.', noModels: 'No notes from these parts yet. New notes can take a few minutes.'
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
    erase: {
        title: 'Delete this record', text: 'This deletes everything saved about your child: answers, games, recordings, plan, visits and notes. Professionals lose access at once. The rest goes for good after 14 days, and until then any parent or guardian on the record can stop it. Make a summary first if you want to keep one.',
        type: 'Type “{{name}}” to confirm', button: 'Delete the record', waitingTitle: 'This record will be deleted', waiting: 'Everything about {{name}} will be deleted for good on {{date}}. Until then nothing new is saved and professionals cannot see it.', stop: 'Keep the record', on: 'Will be deleted on {{date}}'
    },
    log: {
        title: 'Who opened or changed this record', note: 'Your own visits are left out.', none: 'Nothing yet.', someone: 'Someone', read: 'opened', insert: 'added', update: 'changed', export: 'copied without the name',
        entities: {
            'child profile': 'the profile', consents: 'permissions', 'care team': 'the care team', assessments: 'answers', assessment_results: 'a result', children: 'the child', child_identities: 'the name',
            'speech therapy': 'speech therapy', 'a voice recording': 'a voice recording', speech_histories: 'the speech background', speech_targets: 'a practice list', speech_recordings: 'a voice recording', speech_marks: 'a mark',
            'therapy plan': 'the therapy plan', appointments: 'visits', goals: 'a goal', activities: 'an activity', activity_logs: 'home practice', visit_notes: 'a visit note',
            games: 'game rounds', game_sessions: 'a game round', guardians: 'the family', care_links: 'access', child_packs: 'an area', diagnoses: 'a diagnosis',
            timeline: 'the timeline', result_reviews: 'a sign-off', guardian_checks: 'an ID check', research: 'results for research', story_texts: 'a typed story', stories: 'typed stories', 'model notes': 'the model notes', worklist: 'the list of patients', 'the week': 'the week at a glance'
        }
    },
    clinic: {
        staff: 'Staff', manage: 'Manage staff', add: 'Add a colleague', addText: 'They create an account first, then give you the code from their Account page.', role: 'Role', registration: 'Registration number', submit: 'Add',
        end: 'Remove', endFor: 'Remove {{name}}', roles: { clinician: 'Clinician', therapist: 'Therapist', clinic_admin: 'Clinic admin' }
    },
    calm: { section: 'Sound and movement', title: 'Calm Mode', text: 'Softer colours, less movement, and no voice until you press the button.', lively: 'Livelier games', wasOn: 'Calm Mode was on' },
    games: {
        title: 'Games', choose: 'Choose a game', history: 'Past rounds', noHistory: 'No rounds yet.', notScore: 'These numbers describe one round. They are not a test result and cannot show a condition.',
        names: { memory: 'Memory Match', day: 'Day Builder', bubbles: 'Bubble Pop', stars: 'Star Catcher', listen: 'Listen and Find', story: 'Story Time', look: 'Look Where?', copy: 'Copy Cat', switch: 'Switch It', rhyme: 'Rhyme Train', names: 'Quick Names', trace: 'Trace Trail', garden: 'Grow a Flower', mirror: 'Face Mirror', letters: 'Letter Detective', moves: 'Move Along' },
        how: {
            memory: 'Look at the pictures. When they hide, find the two that are the same.', day: 'Touch what happens first in the day, then what comes next.',
            bubbles: 'Touch the bubbles to pop them.', stars: 'Touch when you see a star. Do not touch the cloud.', listen: 'Listen, then touch the right shape.',
            story: 'Listen to the story, then tell it yourself. A grown-up marks the parts.', look: 'What is the face looking at? Touch it.', copy: 'Watch the move, then do the same. A grown-up marks it.',
            switch: 'Put each shape in the right box. Watch out, the rule changes!', rhyme: 'Listen to the word, then touch the one whose sound matches.', names: 'Say the name of every picture, as fast as you can. A grown-up marks it.', trace: 'Start at the green dot and follow the path with your finger.',
            garden: 'Touch the seed and keep holding until the flower opens.', mirror: 'Look at the face and make the same one. There is no right or wrong.',
            letters: 'Find, fix and build letters and words before the time runs out.', moves: 'Watch the move, then do the same with your whole body. A grown-up marks it.'
        },
        skills: { memory: 'Remembering', day: 'Order of the day', bubbles: 'Aiming', stars: 'Waiting, then acting', listen: 'Listening', story: 'Telling a story', look: 'Following eyes', copy: 'Copying moves', switch: 'Changing rules', rhyme: 'Sounds in words', names: 'Naming things', trace: 'Finger control', garden: 'Patience', mirror: 'Faces and feelings', letters: 'Letters and words', moves: 'Whole-body moves' },
        play: 'Play', measure: 'Measure', playText: 'Gets easier or harder to suit the child.', measureText: 'The same short round for every child, so rounds can be compared.',
        start: 'Start', stop: 'Stop', stopTitle: 'Stop the game?', stopText: 'Grown-ups: type the answer to stop.', sum: 'What is {{a}} + {{b}}?', goOn: 'Keep playing',
        wellDone: 'All done!', helped: 'Did someone help the child?', yes: 'Yes', no: 'No', again: 'Play again', toGames: 'Back to the games', saved: 'Saved.', waiting: 'Saved on this device. It will be sent when the internet is back.',
        enough: 'That is a lot of rounds for one day. A break may be a good idea.', breakTitle: 'Time for a break', breakText: 'You played a lot today. The games will be here tomorrow.', restText: 'This looks like a good moment for a break. The games will be here later.', more: 'Grown-ups: play more today', moreText: 'Type the answer to allow more rounds today.', allow: 'Allow', needsConsent: 'The family must first agree to storing answers.',
        numbers: 'What happened', round: '{{game}}, level {{level}}', watch: 'Watch', replay: 'Replay', playReplay: 'Play', pause: 'Pause', time: 'Time', seconds: '{{n}} seconds',
        ends: { finished: 'Finished', stopped: 'Stopped early', idle: 'Ended after a long pause', closed: 'The page was closed' },
        reasons: { more: 'one step on after a finished round', first: 'first round', easy: 'last round was easy', hard: 'last round was hard', right: 'last round was about right', top: 'highest level', bottom: 'lowest level', 'not-finished': 'last round was not finished', offline: 'last round not available', measure: 'same for every child', model: 'proposed by a model that learned from play here' },
        byChance: 'Tried a nearby level by chance instead of level {{level}}',
        level: 'Level {{level}} ({{reason}})', helpedYes: 'Someone helped', helpedNo: 'Played alone', helpedUnknown: 'Help not recorded',
        card: 'Card {{n}}', dayPlaced: 'The day so far', bubbleBoard: 'Bubbles', starBoard: 'Touch when a star appears',
        sayAgain: 'Say it', noSound: 'No sound? Read this aloud', touch: 'Touch {{things}}.', then: ', then ', thing: 'the {{color}} {{shape}}',
        colors: { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow' }, shapes: { circle: 'circle', square: 'square', triangle: 'triangle', star: 'star' },
        pictures: { apple: 'Apple', car: 'Car', sun: 'Sun', fish: 'Fish', flower: 'Flower', house: 'House', cat: 'Cat', moon: 'Moon', bird: 'Bird', umbrella: 'Umbrella', star: 'Star' },
        steps: { wake: 'Wake up', breakfast: 'Breakfast', school: 'School', home: 'Come home', play: 'Play', dinner: 'Dinner', story: 'Story', sleep: 'Sleep' },
        face: 'A face looking at one of the pictures', rules: { color: 'Same colour', shape: 'Same shape' }, sortThis: 'Sort this: {{thing}}', box: 'Box with {{thing}}',
        oldRules: 'This round was played with older rules of this game, so it cannot be replayed here.', traceBoard: 'A path to follow with a finger', nextShape: 'Next shape',
        namesFirst: 'First say these names together.', go: 'Go', namesHow: 'Grown-ups: touch a picture that was named wrong or missed.', namesDone: 'All named',
        moves: { clap: 'Clap', wave: 'Wave', up: 'Hands up', head: 'Hands on head', wide: 'Arms out wide' }, standing: 'Standing still', watchMe: 'Watch me!', yourTurn: 'Your turn!', copyAdult: 'Grown-ups: the move was', went: 'Child has started',
        copyResults: { copied: 'Copied', partly: 'Partly', not: 'Not copied' }, showAgain: 'Show again',
        sounds: { rhyme: 'Which word rhymes with {{word}}?', first: 'Which word starts with the same sound as {{word}}?' },
        storyNext: 'Next', storyTell: 'Now you tell it', storyYourTurn: 'Now you tell the story!', storyAdult: 'Grown-ups: touch each part when the child tells it. Other words with the same meaning are fine.', storyDone: 'Story finished',
        seed: 'Seed. Touch and hold', feelings: { happy: 'Happy', sad: 'Sad', surprised: 'Surprised', calm: 'Calm', angry: 'Angry', scared: 'Scared', sleepy: 'Sleepy', silly: 'Silly' }, showMe: 'Show my face too', yourFace: 'Your face', nextFace: 'Next',
        mirrorNote: 'The camera is only a mirror. No picture is saved or sent.', noCamera: 'We cannot use the camera. You can play without it.',
        letters: {
            question: 'Question {{n}} of {{of}}', english: 'The letters and words are in English.', timeLeft: 'Time left', soFar: 'Your answer so far',
            how: {
                letterNames: 'Listen. Touch every letter you hear.', syllables: 'Listen. Touch every one that sounds like it.', words: 'Listen. Touch every word you hear.', visual: 'Touch every one that looks the same.',
                madeUp: 'Listen to the made-up word. Touch every one that matches.', fixLetter: 'One letter in this word is wrong. Touch it.', findError: 'One word is wrong. Touch it.',
                rearrange: 'Touch the parts in the right order.', memory: 'Remember the letters. When they hide, touch them in the same order.', dictation: 'Listen. Spell the word, letter by letter.'
            }
        },
        moveNames: { armSwing: 'Swing your arms', bodySwing: 'Sway from side to side', chest: 'Open your arms wide', squat: 'Squat down', clap: 'Clap your hands', frog: 'Crouch like a frog', tree: 'Stand like a tree', twist: 'Twist your body' },
        movesSeen: 'What the camera followed', yourBody: 'You, in the camera', movesCamera: 'Turn the camera on', movesCameraOn: 'The camera follows 13 points of the body. No picture is saved or sent.',
        movesNote: 'With the camera on, the app can follow the move too. Only 13 points of the body are saved, never a picture.', noTracker: 'This device cannot follow the body. You can play without the camera.',
        storyType: 'Type what the child said', storyTypeText: 'Type the story word for word, in the child’s own words. A model then describes its parts for the child’s professionals.', storyLanguage: 'Language of the story', storyWords: 'The story', storySave: 'Save the story', storySaved: 'Saved.', storyTyped: 'Stories typed so far: {{n}}',
        measures: {
            pairsFound: 'Pairs found', pairs: 'Pairs', turns: 'Turns', avoidableMistakes: 'Missed a pair already seen', firstTapMs: 'Time to first touch (ms)',
            steps: 'Steps', rightFirstTry: 'Right at first try', wrongTaps: 'Wrong touches', hints: 'Hints shown', longestStepMs: 'Longest step (ms)',
            popped: 'Bubbles popped', bubbles: 'Bubbles shown', missedTaps: 'Touches that missed', meanPopMs: 'Average time to pop (ms)', offCenterPercent: 'Distance from centre (% of radius)',
            stars: 'Stars shown', starsMissed: 'Stars missed', clouds: 'Clouds shown', cloudsTapped: 'Clouds touched', meanReactionMs: 'Average reaction time (ms)', reactionSpreadMs: 'Reaction time spread (ms)',
            tooFast: 'Touches too fast to be a reaction', extraTaps: 'Touches when nothing was shown', instructions: 'Instructions answered', right: 'Right', thingsPerInstruction: 'Shapes per instruction', repeats: 'Repeats asked for',
            meanAnswerMs: 'Average answer time (ms)', readByAdult: 'Read by an adult (1 = yes)',
            faces: 'Faces answered', choices: 'Choices each time', cards: 'Cards sorted', ruleChanges: 'Rule changes', wrongAfterChange: 'Wrong just after a change', meanAfterChangeMs: 'Average time just after a change (ms)', slowingMs: 'Slower after a change by (ms)',
            shapesTraced: 'Shapes followed to the end', shapes: 'Shapes', offPathThousandths: 'Distance from the path (thousandths of the board)', lifts: 'Finger lifted', speedPercent: 'Speed (% of the board a second)', speedUnevenPercent: 'Unevenness of speed (%)',
            pictures: 'Pictures', namedWrong: 'Named wrong or missed', namingMs: 'Time to name all (ms)', picturesAMinute: 'Pictures a minute',
            movesShown: 'Turns', copied: 'Copied', partly: 'Partly copied', movesInARow: 'Moves in a row', meanStartMs: 'Average time to start (ms)', words: 'Words answered',
            storyParts: 'Parts of the story', partsTold: 'Parts told', partsInOrder: 'Parts told in order', tellingMs: 'Time spent telling (ms)',
            flowersGrown: 'Flowers grown', flowers: 'Flowers', holdMs: 'Time to hold each (ms)', letGoEarly: 'Let go too early', facesTried: 'Faces tried', sawThemselves: 'Camera used as a mirror (1 = yes)',
            questionsDone: 'Questions done', touches: 'Touches', wrong: 'Wrong', secondsEach: 'Seconds for each question', differentMoves: 'Different moves', movesFollowed: 'Moves followed by the camera'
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
        listenFirst: 'A computer model suggests listening first to: {{list}}. Only about one of four sounds it points to is really wrong, so your own ear decides.', listenAny: 'A computer model found no sound to listen to first. It misses about one of three wrong sounds of children, so this does not mean the speech is fine.',
        listen: 'Listen', mark: 'Mark', marks: { right: 'Right', close: 'Close', not_yet: 'Not yet', unclear: 'Cannot tell' }, note: 'Note for the family (optional)', noteFrom: 'From the therapist:',
        erase: 'Delete', sure: 'Delete this sound for good?', count: '{{n}} of {{total}}', model: 'Hear it', record: 'Speak', stop: 'Stop', recording: 'Recording…', retry: 'Try again', listenBack: 'Your recording',
        helped: 'Keep this one?', keepAlone: 'Yes, said alone', keepHelped: 'Yes, with help', sent: 'The therapist can listen to these now.',
        problems: { quiet: 'This is very quiet. Move closer and try again.', loud: 'This is too loud and may sound broken. Move back a little and try again.', noisy: 'There may be other noise. Try again in a quieter place.' },
        tooShort: 'That was too short. Press Speak, say it, then press Stop.', noMicrophone: 'We cannot use the microphone. Allow it in your browser, then try again.', noVoice: 'This device has no voice for this language. Say it to your child yourself.'
    },
    plan: {
        title: 'Therapy plan', open: 'Open the plan', none: 'No goals yet. Pick an idea below, add your own goal, or let a professional you linked add one.', noneYet: 'No goals yet.', addGoal: 'Add a goal', addOwnGoal: 'Add your own goal', byFamily: 'Added by the family', goal: 'Goal', goalHint: 'Something you can see happen, such as “Asks for help with words”.',
        detail: 'How you will know it is reached (optional)', activity: 'Something to do at home', times: 'Times a week', addActivity: 'Add this activity', noActivities: 'No activities yet.', stopActivity: 'End activity',
        week: '{{done}} of {{wanted}} times in the last 7 days', log: 'We did this', when: 'Day', note: 'Note (optional)', how: 'How was it?', feelings: { easy: 'Easy', right: 'Just right', hard: 'Hard' }, logs: 'Past practice ({{n}})',
        endGoal: 'End this goal:', ends: { reached: 'Reached', changed: 'Changed', stopped: 'Stopped' }, past: 'Past goals'
    },
    ideas: {
        title: 'Ideas for home', byAnswers: 'Areas where the newest answers raised a concern come first.', noConcern: 'The newest answers did not raise a concern, so these are in no special order.', noAnswers: 'Do the screening check to put these ideas in a useful order.',
        limits: 'These are general play ideas, not a treatment plan, and no clinician has checked the list. For a child in therapy, the therapist should choose.', raised: 'From the answers', add: 'Add to the plan', there: 'In the plan', more: 'More ideas', minutes: 'About {{n}} minutes', goal: 'Ideas for home: {{area}}',
        areas: {
            together: { name: 'Being together', list: [['Play face to face', 'Sit at your child’s eye level. Copy what they do and show it on your face.', '5'], ['The name game', 'Call your child’s name with a happy voice. Celebrate every look and every answer.', '3'], ['My turn, your turn', 'Roll a ball or stack blocks, one after the other.', '5']] },
            sharing: { name: 'Sharing interest', list: [['Point and wait', 'Point to something interesting. Wait until your child looks, then talk about it.', '5'], ['Pictures in a book', 'Point to one picture at a time. Give your child time to look and to point too.', '5'], ['Look where I look', 'Turn your head slowly towards a toy. Be glad together when your child follows.', '3']] },
            telling: { name: 'Making wishes known', list: [['Which one?', 'Hold up two things. Wait for a look, a hand, a sound or a word, then give the one your child chose.', '5'], ['Show how to ask', 'Point, reach or wave yourself, and say the word with it.', '3'], ['Copy the sounds', 'Repeat the sounds your child makes, then change them a little.', '5']] },
            pretend: { name: 'Pretend play', list: [['Feed the doll', 'Feed a doll, or let a car drive and hum. Then hand the toy over.', '5'], ['Side by side', 'Play next to your child with the same kind of toy, without telling them what to do.', '5'], ['One step more', 'Add one small step to what your child already plays.', '5']] },
            focus: { name: 'Attention and waiting', list: [['One small job', 'Give one short task with a clear end, such as three blocks in the box. Praise at once.', '5'], ['Stop and go', 'Dance or walk together. Freeze when the music stops.', '5'], ['Wait for it', 'Count to three before rolling the ball. Make the wait a little longer each time.', '3']] },
            learning: { name: 'Thinking and learning', list: [['What comes next?', 'Read a book your child knows. Stop before the best part and let them finish it.', '10'], ['Sounds alike', 'Say rhymes while cooking or walking, and look for words that sound alike.', '5'], ['Count what is there', 'Count steps, spoons or fruit together, and name their colours.', '5']] },
            moving: { name: 'Moving and hands', list: [['Big ball', 'Roll, then throw a large soft ball from close by. Step back as it gets easier.', '5'], ['Path at home', 'Make a path of cushions to step over, crawl under and jump off.', '10'], ['Busy hands', 'Knead dough, thread large beads or tear paper together.', '10']] },
            everyday: { name: 'Every day', list: [['Follow your child', 'Once a day, let your child choose the play. Join in and say what you see.', '15']] }
        }
    },
    day: {
        title: 'The day', open: 'See the day in pictures', text: 'The same steps every day, with the practice from the plan in between. Show your child what is happening now and what comes next.', now: 'Now', next: 'Next', whole: 'The whole day', aloud: 'Read it aloud', done: 'Done today', start: 'The day starts at',
        noVoice: 'This device has no voice of its own for this language. Please read it to your child.', sayNow: 'Now: {{step}}.', sayNext: 'Next: {{step}}.',
        steps: { wake: 'Wake up', breakfast: 'Breakfast', school: 'School or play', lunch: 'Lunch', rest: 'Quiet time', outside: 'Play outside', dinner: 'Dinner', story: 'Story', sleep: 'Sleep' }
    },
    week: {
        title: 'The last 7 days', days: 'Something was saved on {{n}} of 7 days.', none: 'Nothing was saved in the last two weeks. That is fine: start again whenever it suits you.', before: 'the 7 days before: {{n}}',
        kinds: { practice: 'times practised at home', rounds: 'finished game rounds', recordings: 'voice recordings', answers: 'sets of answers', visits: 'visits' }
    },
    visits: {
        busyThen: 'This professional already has a visit at that time. Please pick another time.',
        title: 'Visits', open: 'See visits', coming: 'Coming visits', noneComing: 'No visits planned.', past: 'Past visits', add: 'Plan a visit', nobody: 'First give a professional access under “Permissions and sharing”.', with: 'With', day: 'Day', time: 'Time',
        minutes: 'Minutes', place: 'Where', places: { clinic: 'At the clinic', home: 'At home', phone: 'By phone', video: 'Video call' }, length: '{{n}} minutes', cancel: 'Cancel visit', noReminder: 'This server does not send reminders. Agree on the time with each other first.',
        reminder: 'Agree on the time with each other first. You can turn on email reminders on your Account page.', videoSoon: 'You can join from 15 minutes before.',
        addNote: 'Write a note', note: 'Note', whoReads: 'Who can read it', readers: { professionals: 'Linked professionals only', family: 'The family too' }, shared: 'shared with the family', private: 'professionals only'
    },
    community: {
        title: 'Community', open: 'Open the community', questions: 'Questions', topic: 'Topic', all: 'All topics', none: 'No questions here yet.', ask: 'Ask a question', question: 'Your question', more: 'Tell us more', send: 'Send',
        topics: { daily_life: 'Daily life', speech: 'Speech and language', school: 'School', services: 'Doctors and services', parents: 'Looking after yourself' },
        askText: 'Good questions are short and about one thing.', rules: 'Nobody sees your name. Do not write a child’s name, school or phone number. A moderator reads every post before others can see it. Answers here are not medical advice.',
        emergency: 'In an emergency in India, call 112. If you feel you cannot cope, Tele-MANAS listens day and night on 14416.',
        sent: 'Thank you. A moderator will read it first.', waiting: 'waiting for a moderator', you: 'You', parent: 'A member', professional: 'A clinic professional', replies: '{{n}} answers', back: 'Back to the community',
        answers: 'Answers', noAnswers: 'No answers yet.', answer: 'Answer', yourAnswer: 'Your answer', takeBack: 'Take back', report: 'Report', reason: 'What is wrong with it?', reported: 'Thank you. A moderator will look at it.',
        moderate: 'Posts to check', moderatorRules: 'Hide anything that names or shows a child, sells something, promises a cure, tells people to stop a treatment, or attacks someone.', queueEmpty: 'Nothing to check.', isAnswer: 'An answer', reportedFor: 'Reported:', approve: 'Approve', hide: 'Hide'
    },
    call: {
        title: 'Video visit', join: 'Join the call', again: 'Join again', leave: 'Leave', over: 'You left the call', back: 'Back to visits', mute: 'Mute', muted: 'Muted', hide: 'Camera off', hidden: 'Camera is off', mine: 'Your picture', theirs: 'The other person',
        before: ['Sit with your child in a quiet, bright place.', 'Your browser will ask for the camera and microphone. You can turn the camera off.', 'Neurobridge does not record the call.', 'If the call does not work, phone each other instead.'],
        noDevices: 'We cannot use your microphone. Allow it in your browser, then try again.',
        states: {
            waiting: 'Waiting for the other person…', connecting: 'Connecting…', connected: 'Connected', failed: 'The two devices cannot reach each other. Try another internet connection, or phone each other.',
            replaced: 'This call was opened on another page or device.', closed: 'This call is not open now.'
        }
    },
    timeline: {
        title: 'Timeline', text: 'What happened when, newest first.', none: 'Nothing yet.', rounds: '{{game}}, rounds in Measure mode: {{n}}', marks: '{{right}} of {{total}} marked right',
        kinds: {
            answers: 'Questions answered', review: 'A professional looked at a result', diagnosis: 'Diagnosis recorded', goal: 'New goal', goal_reached: 'Goal reached', goal_changed: 'Goal changed', goal_stopped: 'Goal stopped',
            visit: 'Visit', measure: 'Games', speech: 'Recordings marked'
        }
    },
    results: {
        title: 'Answers from {{date}}', open: 'See the answers behind this', reviews: 'What a professional says', none: 'No professional has looked at this yet.', verdict: 'Do you agree with this advice?',
        verdicts: { agree: 'A professional agrees with this advice', disagree: 'A professional does not agree with this advice', cannot_tell: 'A professional cannot tell from these answers' },
        choices: { agree: 'Yes', disagree: 'No', cannot_tell: 'I cannot tell from these answers' }, note: 'Why (optional)', noteHint: 'The family can read this.', sign: 'Sign off', why: 'How this advice came about', count: '{{n}} of {{total}} answers raise a concern.', more: 'More answers raise a concern than last time: {{now}} now, {{before}} before. Talk to a doctor, above all if your child lost words or skills.',
        rule: 'A full answer on the side that raises a concern counts 2, a slight one counts 1. An area with 5 or more, 10 or more in all, or any sign of lost skills gives “Please see a clinician”. Anything less gives “Talk to a clinician”. These limits have not been tested.', ruleEarlier: 'These are the ten earlier questions. One gives “Talk to a clinician”. Three or more give “Please see a clinician”. These limits have not been tested.', concern: 'Concern', versions: 'Answered by {{by}}. Questions: {{questions}}. Rules: {{rules}}.'
    },
    identity: {
        title: 'Check a parent’s ID', checked: 'ID checked at {{clinic}}', who: 'Who is it?', document: 'Document you looked at', save: 'I have checked it',
        text: 'Meet the person, look at an official ID and see that the name and face match. Do not copy it or write down its number. Neurobridge keeps only the kind of document, the date and your name.',
        documents: { aadhaar: 'Aadhaar', passport: 'Passport', voter_id: 'Voter ID', driving_licence: 'Driving licence', other: 'Another official ID' }
    },
    report: {
        download: 'Download for a hospital', downloadText: 'The download is a FHIR file, which hospital systems can read. It holds the child’s name and results, so keep it safe.',
        title: 'Summary for {{name}}', tab: 'Summary', open: 'Make a summary', print: 'Print or save as PDF', made: 'Made on {{date}}', notes: 'Notes from visits',
        limits: 'This page repeats what was saved in Neurobridge. It is not a diagnosis or a medical report. The questions and games have not been tested as screening tools.'
    },
    drafts: {
        title: 'Areas in preparation', open: 'See draft areas', notice: 'These are drafts for specialists to correct. Families cannot use them, and nothing here has been approved by a clinician.', approver: 'Must be approved by:', games: 'Games that could fit', home: 'Ideas for home', safety: 'Safety rules', missing: 'Still missing',
        areas: {
            attention: {
                approver: 'a child psychiatrist, paediatrician or psychologist',
                home: ['One short task at a time, with a clear end.', 'A picture list for the morning and for bedtime.', 'Praise at once for the thing that went well.'],
                safety: ['Never show a game result as a sign of ADHD.', 'Ask about sleep, hearing, vision and worries first, because they can look the same.', 'Never suggest starting, stopping or changing a medicine.', 'Look for the same difficulty in two places, such as home and school.'],
                missing: ['A parent scale and a teacher scale, with permission to use them in an app.', 'A way for a teacher to answer, with the family’s consent.', 'A specialist’s approval.']
            },
            learning: {
                approver: 'a psychologist or special educator',
                home: ['Read aloud together for ten minutes a day.', 'Play with rhymes and first sounds while cooking or travelling.', 'Let the child tell the answer instead of writing it, when writing is the hard part.'],
                safety: ['Compare a child only with children who learned in the same language and script.', 'Ask how long the child has been at school before worrying about reading.', 'Check hearing and vision first.', 'Never use a game result to decide a school place.'],
                missing: ['A tested reading and writing assessment in the child’s language, with its owners’ permission.', 'A school report form.', 'Rhyme and sound lists checked by a language expert.', 'A specialist’s approval.']
            },
            movement: {
                approver: 'a paediatrician together with an occupational therapist',
                home: ['Buttons, zips and lacing, starting with big ones.', 'Drawing large shapes in sand or on a wall with water.', 'Throwing and catching something soft.'],
                safety: ['A child who loses a skill they had must see a doctor soon.', 'Stop when something hurts.', 'Never leave a child alone while they copy big movements.', 'A finger on a phone is not a pencil, so tracing says little about handwriting.'],
                missing: ['A tested parent questionnaire, with permission to use it.', 'Exercises chosen by an occupational therapist.', 'A specialist’s approval.']
            }
        }
    },
    own: {
        note: 'The small lines compare this round with other children and with this child’s first Measure round. They come from models that learned from play on this platform. They are hints to check, not results.',
        age: 'Higher than for {{n}} of 100 children of this age here',
        change: { more: 'Clearly higher than in the first Measure round', less: 'Clearly lower than in the first Measure round', same: 'About the same as in the first Measure round: within a child’s usual ups and downs' },
        maybeHelped: 'A model thinks someone may have helped'
    },
    eyes: {
        offer: 'Follow where the child looks', offerText: 'Uses the camera. The child first touches nine dots. No picture is saved or sent, only a place on the screen once a second.',
        title: 'Getting the camera ready', opening: 'This can take a moment. Sit in front of the screen, with light on the face.', camera: 'We cannot use the camera. You can play without it.', tracker: 'This device cannot follow the eyes. You can play without the camera.',
        poor: 'The camera could not follow the eyes well enough. More light on the face, or sitting straight in front of the screen, can help.',
        dots: 'Look at the dot, then touch it', count: 'Dot {{n}} of 9', again: 'Look at the dot for a moment, then touch it again.', dot: 'Dot {{n}}', retry: 'Try the dots again', without: 'Play without the camera'
    },
    models: {
        tab: 'Model notes', title: 'Model notes', open: 'Open the model notes', text: 'Computer models read the games, recordings and stories, and write down what they notice. This is not a diagnosis, and no specialist has checked these models. Only this child’s professionals see this page.',
        overall: 'Overall', levels: { look: 'Something stands out. Look first at: {{heads}}.', watch: 'Something small stands out in: {{heads}}.', nothing: 'Nothing stands out so far.', unknown: 'The models have nothing to go on yet.' },
        also: 'Advice only: {{heads}} also stood out. It does not change the line above.', and: ', ',
        heads: { speech: 'Speech sounds', movement: 'Copying moves', touch: 'Touch', story: 'Story telling', attention: 'Attention', looking: 'Where the child looked', dyslexia: 'Reading' },
        from: {
            speech: 'From voice recordings of English words and sentences.', movement: 'From Move Along, with the camera on.', touch: 'From Bubble Pop and Trace Trail on a phone or tablet.',
            story: 'From stories typed in English.', attention: 'From Star Catcher, beside other children on this platform at the same level.', looking: 'From Star Catcher, Letter Detective and Look Where? on a computer, when a grown-up switched the camera on.', dyslexia: 'From Letter Detective.'
        },
        limits: {
            speech: 'Trained on people reading English sentences aloud: children and adults in China, and 12 adults with six first languages. None were children in speech therapy. The version before it was hardly better than a guess on speakers from a new study, and this one has not been tested on a new study yet. About one of four sounds it points to is really wrong, and it misses about one of three wrong sounds of children. So no flag does not mean the speech is fine. It helps a therapist choose what to listen to first, and is never a mark.', movement: 'Trained on one study of 32 children in therapy, filmed by a camera in the room. It named the right move in 93% of the clips of 8 new children. In videos of adults from other studies it recognised nine of ten squats and almost no clapping, so turns with clapping are shown but not counted. It has never been tested on this app’s camera.',
            touch: 'Learned from children of 3 to 6 years and from adults. It tells a young child’s hand from an adult’s, and says nothing about skill or about older children. From taps alone it is right about seven times in ten, so such rounds are advice only.', story: 'Trained on 413 children in the USA telling one picture story. It is right about three times in four, best for the character and worst for the setting. A draft for a person to check.',
            attention: 'On a new study it was no better than a guess, so it counts for very little.', looking: 'Learned from adults at computers, never from children. It misses by about 6 cm, and by more with glasses, so it can only separate the game from the rest of the room, never which word or letter a child reads. The nine dots before a round do not prove that it works for this child: in a test it was wrong for one adult who passed them. The limit for standing out, a third of the time in most rounds, was set by hand and never tested. Looking away can have many good reasons.', dyslexia: 'Trained on Spanish-speaking children of 7 to 17 years playing a Spanish game, where it was right for about three children in four. The English questions here have never been tested.'
        },
        advisory: 'Advice only', advisoryText: 'This model is not reliable enough yet: in tests it was right for fewer than 75 of 100 new people, or it was close to that line, or it has a weakness the app cannot notice. So it never sets the overall line. It can only add a remark.', notReady: 'This server has no model for this yet.',
        signals: { clear: 'Stands out', some: 'Stands out a little', none: 'Nothing stands out', unknown: 'Nothing to go on yet' }, remark: 'The {{head}} model also noticed something, which can colour this.',
        facts: {
            touch: 'In {{flagged}} of the last {{notes}} rounds the touch looked like an adult’s hand. A grown-up may have played or helped.', speech: 'Sounds to listen to first: {{sounds}}.', speechNone: 'No sound stood out in the last {{notes}} recordings.',
            story: 'The newest story seems to miss: {{parts}}.', storyNone: 'The newest story seems to have every part.', movement: 'In {{other}} of {{moves}} moves the camera saw another move than the one asked.',
            attention: 'In {{above}} of the last {{notes}} rounds the answers were among the least steady tenth at the same level.', looking: 'In {{away}} of the last {{notes}} rounds the child looked away from the game for at least a third of the time.', dyslexiaYes: 'The newest round looked like the rounds of children with dyslexia in the study.', dyslexiaNo: 'The newest round did not look unusual.'
        },
        notes: 'Latest notes', none: 'No notes yet.', trained: 'Model: {{model}}', waiting: 'Waiting until enough children have played this level',
        reasons: {
            no_model: 'No model for this on the server', not_touch: 'Not played on a touch screen', too_few: 'Too little to go on', not_finished: 'Not finished in Measure mode', language: 'Only English can be read',
            too_short: 'The story is too short', no_camera: 'The camera did not follow the body', helped: 'Someone helped the child', no_service: 'The speech model is not running', age: 'The model learned only from children of 7 to 17 years', phone: 'The model learned from computers and tablets, not from phones'
        },
        lines: {
            touch: 'Adult’s hand: {{percent}}% chance (cut-off {{cut}}%)', attention: 'Score {{percent}}% (nine in ten are at {{cut}}% or lower), beside {{rounds}} rounds of {{children}} children', looking: '{{game}}, {{seconds}} seconds watched: {{on}}% at the game, {{elsewhere}}% elsewhere, {{unseen}}% with the face turned away or hidden', dyslexia: 'Chance {{percent}}% (cut-off {{cut}}%). {{right}} right and {{wrong}} wrong touches.',
            story: '{{words}} words. Found: {{found}}. Not found: {{missing}}.', movement: '{{matched}} of {{followed}} moves seen as asked', speech: '{{flagged}} of {{sounds}} sounds to listen to. {{list}}', nothing: 'none'
        },
        parts: { Char: 'Character', Sett: 'Setting', IE: 'Problem', Plan: 'Plan', Act: 'Action', Con: 'Ending', ENP: 'Describing phrases' }, addStory: 'Add a story'
    },
    account: {
        title: 'Account', yourCode: 'Your code', codeText: 'Give this to a family or clinic that wants to add you.', reminders: 'Reminders',
        remindMe: 'Email me before a visit', remindText: 'One email the day before. It never names a child.', noEmail: 'This server cannot send emails yet.'
    }
};
export type Texts = typeof en;
