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
            guardians: 'the family', care_links: 'access', child_packs: 'an area', diagnoses: 'a diagnosis'
        }
    },
    clinic: {
        staff: 'Staff', manage: 'Manage staff', add: 'Add a colleague', addText: 'They create an account first, then give you the code from their Account page.', role: 'Role', registration: 'Registration number', submit: 'Add',
        end: 'Remove', endFor: 'Remove {{name}}', roles: { clinician: 'Clinician', therapist: 'Therapist', clinic_admin: 'Clinic admin' }
    },
    account: { title: 'Account', yourCode: 'Your code', codeText: 'Give this to a family or clinic that wants to add you.' }
};
export type Texts = typeof en;
