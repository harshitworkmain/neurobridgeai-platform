# User guide

How to use the signed-in app at `/app`. It works on a phone or a computer, in English and Hindi.

> **This is a test version. Use made-up details only, never a real child's.** Nothing here is a diagnosis. In an emergency in India, call 112.

- [Families](#families)
- [Clinicians and therapists](#clinicians-and-therapists)
- [Clinic admins](#clinic-admins)
- [Moderators](#moderators)
- [Platform owner](#platform-owner)
- [Problems and answers](#problems-and-answers)

## Look around without an account

Press **Look around** on the first page. You see the whole app with a made-up family, and can change between the parent and the therapist at any time. Only video calls and emails do not work. Everything is deleted after a few hours.

## Families

### Start

1. Open `/app`, choose **Create an account**, and use a password of at least 12 characters. Confirm your email.
2. Choose **Add a child**. The app asks for a first name, the date of birth (only the month and year are kept), who you are to the child, and the languages at home.
3. Open **Permissions and sharing**. Each permission has its own yes or no, and you can change your mind at any time.

| Permission | Needed for |
|---|---|
| Store my child's details and answers | Screening check, games, plan, visits, and letting a professional in |
| Record my child's voice | Speech practice, and naming pictures in the screening check |
| Measure with the camera | Move Along, also in the screening check, and following where your child looks in three games on a computer |
| Use results for research | Only research. Saying no changes nothing else |

![The child's page](assets/child.png)

### Do the screening check

On the child's page choose **Start the check**. It is for children from 2 to 12 years and has three parts, in any order. You can leave out the camera and the recordings, stop at any time and carry on later.

1. **Your answers.** 25 short statements that fit your child's age. Choose Agree, Slightly agree, Neutral, Slightly disagree or Disagree. You can skip, go back and change answers before you finish.
2. **Games with the camera.** The app first checks that your child is in the picture. Then your child copies a few big moves. On a computer there is also a star game that follows the eyes. No picture is saved or sent.
3. **Say the pictures.** Your child names 8 pictures in English or Hindi. Do not say the word first.

The advice comes from your answers alone:

| Result | When |
|---|---|
| Please see a clinician | One area stands out, there is a little in many areas, or your child has lost words or skills |
| Talk to a clinician | Some answers raise a concern |
| No concerns in these answers | Everything was answered and nothing raises a concern |
| Not enough answers | Some were skipped and none of the others raises a concern |

The camera rounds and recordings are for the professionals you chose. **Nobody has tested this check yet**, and it cannot show or rule out any condition. If something worries you, see a doctor whatever the result says. [How it was made](screening.md).

### Play the games

There are 16 short games. **Play** gets easier or harder to suit the child. **Measure** is the same short round for every child, so your therapist can compare one round with the next.

- To stop, a grown-up answers a small sum.
- After 8 rounds in a day the app suggests a break. A grown-up can allow more.
- At the end, say whether someone helped the child. That matters to the therapist.
- Without internet, rounds wait on the device and are sent later.
- **Letter Detective** is a check of 32 short questions about letters and sounds, the same for every child.
- **Move Along** shows a move to copy. If you agree to the camera, it follows 13 points of the body while your child copies. No picture is saved or sent.
- **Star Catcher, Letter Detective and Look Where?** can follow where your child looks, on a computer with a camera. If you agreed to the camera, tick "Follow where the child looks" before you press Start. Your child looks at nine dots and touches each one. No picture is saved or sent, only a place on the screen once a second. The games work the same without it.
- After **Story Time**, you can type what your child said, word for word, under the round. It helps the therapist.

**Calm Mode** (Account page) gives softer colours, less movement and no voice until you press the button, and moves the livelier games out of the way.

![Games](assets/games.png)

### Practise speech

Your therapist adds a list of words, sentences or a story. Press **Hear it**, then **Speak**, listen back, and keep the recording or try again. The therapist listens and marks it. Sounds are deleted after 180 days, and you can delete one at any time.

If there is no normal hearing test on record, the app asks you to see about one first, because hearing loss can look like a speech delay.

### Follow the plan and visits

- **Therapy plan** shows goals and things to do at home. Press **We did this** and say whether it was easy, just right or hard.
- **Ideas for home**, on the same page, are short play ideas. Areas where the newest answers raised a concern come first. **Add to the plan** puts one into the plan. They are general ideas, not a treatment plan, and no clinician has checked the list.
- **Add your own goal** if you like. You can change and end what your family added. A professional's goals can only be changed by a professional.
- **The day** shows the child what is happening now and what comes next, in pictures, with the practice from the plan in between. The device can read it aloud.
- **The last 7 days**, on the child's page, shows what was done, beside the 7 days before.
- **Visits** lists coming and past visits. You can join a video visit from 15 minutes before. Nothing is recorded. If the professional already has a visit at the time you pick, the page asks for another time.
- **Account** can send an email the day before a visit, if the server has email set up.

### Share, and stop sharing

1. Ask the professional for their Neurobridge code.
2. In **Permissions and sharing**, type the code, check the name and give access.
3. **End access** closes the record to them at once.

The same page lets you add another parent, who can then see and change everything you can, and shows who opened the record. **Timeline** shows what happened when. **Summary** can be printed or downloaded as a file that hospital systems read (FHIR).

![Permissions](assets/sharing.png)

### Delete the record

A guardian can ask to delete the whole record on the **Permissions and sharing** page. It closes at once and is gone after 14 days. Until then either guardian can stop it.

### Community

Ask and answer without your name being shown. A moderator reads every post first. Never write a child's name, school or phone number.

## Clinicians and therapists

1. Create an account and turn on **two-step sign-in** on the Account page. You need an authenticator app. Without it you see no records.
2. Give your code from the Account page to your clinic's admin, who adds you as staff.
3. Give the same code to each family. They decide whether you get access.

Your home page then lists your patients, with recordings waiting for review and the date of the last answers.

| You can | Where |
|---|---|
| Record a diagnosis | The child's page |
| Agree or disagree with a result | The result |
| Watch any game round again and read its numbers | Games, then Past rounds |
| Read what the models noticed | The child's page, then Model notes |
| Add practice lists, listen and mark | Speech and language |
| See who needs you first | Home, under Patients. Several concerns come first, then more concerns than last time, answers to sign off and no practice for two weeks. The family's log shows that you saw a concern there |
| Add goals and home activities | Therapy plan |
| Plan visits, hold video visits, write notes for yourself or the family | Visits |
| Record that you saw a guardian's ID | The child's page |

### Model notes

Seven computer models read the games, recordings and typed stories and leave notes for you. The family does not see them.

- They are **hints to check, never a diagnosis**. Each one says what it learned from and where it is weak.
- The line at the top comes from speech, movement and touch only. In their tests these were right for at least 75 of 100 new people. **Story, attention, where the child looked, and reading are advice only**: they stayed under that or have a weakness the app cannot notice, so they add a remark at most. The same goes for touch when it has only taps to go on.
- A model gives no answer when it has too little to go on, and says why.
- **Nothing noted does not mean no difficulty.** The reading model, for example, may miss a child who plays Letter Detective fast.
- Where the child looked comes from the camera on a computer, when a grown-up switched it on. It learned from adults only and misses by about 6 cm, so it says roughly how long the child looked at the game and never what they read. Passing the nine dots does not prove that it works for that child. A child may look away for many good reasons.
- You can type a story you heard at a visit under Story on that page.


The numbers from a game describe one round. They are not a score, they are not compared with other children, and they cannot show a condition.

![The therapist's side of the plan](assets/therapist-plan.png)

## Clinic admins

The platform owner makes the clinic and its first admin. You need two-step sign-in too. **Manage staff** adds a colleague by code, as clinician or therapist, and removes them. Removing someone closes every record they could see through your clinic. Being an admin shows you no child's record. Neurobridge does not check registration numbers yet, so check them yourself.

## Moderators

The platform owner chooses moderators, who need two-step sign-in. **Posts to check** lists new and reported posts. Hide anything that names or shows a child, sells something, promises a cure, tells people to stop a treatment, or attacks someone.

## Platform owner

Commands run on your own computer with the settings in `.env`:

| To | Run |
|---|---|
| Make a clinic and its admin | `npm run clinic:create -- "Clinic name" CODE` |
| Choose a moderator | `npm run moderator:add -- CODE` |
| Back up, check, restore | `npm run backup`, `backup:check`, `backup:restore` |
| Export research data | `npm run research:export -- FOLDER "approval number"` |

[Running Neurobridge](safety/running.md) explains each one, with the list of what must be true before the first real family. If data may have leaked, follow the [plan for a data breach](safety/breach-plan.md).

## Problems and answers

| Problem | Try |
|---|---|
| A professional sees no patients | Check that two-step sign-in is on, a clinic admin added them, the family gave access, and the family agreed to storing details |
| "Saved on this device" | The internet is off or the server cannot be reached. Open the app again on the same device later, and the round is sent |
| No voice in a game or in speech practice | The device has no voice for that language. A grown-up can read the text aloud. Words that the therapist typed are only read by a voice on the device itself |
| A round says "Stopped early" | It was stopped, or it reached 3,000 touches or one hour. It is saved |
| Microphone or camera does not work | Allow it in the browser's settings for this site |
| A video visit does not connect | Try another internet connection, or phone each other. There is no relay server yet |
| Forgotten password | Use the reset link on the sign-in page |
