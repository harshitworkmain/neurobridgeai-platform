import { expect, test, type Page } from '../support/quiet.ts';
import { accessible, addChild, codeOf, newPerson, secondStep, signIn } from './helpers.ts';

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });

test('a family adds a child, answers, shares with a clinician and stops sharing', async ({ browser }) => {
    const { page: parent } = await newPerson(browser, 'Asha');
    const { page: admin } = await newPerson(browser, 'Admin');
    const { page: doctor } = await newPerson(browser, 'Dr Rao');

    // The clinic: the second step is demanded before anything else
    await fetch(`http://127.0.0.1:3101/test/clinic/${await codeOf(admin)}`, { method: 'POST' });
    await admin.reload();
    await expect(admin.getByRole('heading', { name: 'Set up two-step sign-in' })).toBeVisible();
    await accessible(admin);
    await admin.getByLabel('6-digit code').fill('000000');
    await admin.getByRole('button', { name: 'Confirm' }).click();
    await expect(admin.getByText('That code did not work')).toBeVisible();
    await secondStep(admin);
    await admin.getByRole('link', { name: 'Manage staff' }).click();
    const doctorCode = await codeOf(doctor);
    await admin.getByLabel('Code').fill(doctorCode);
    await admin.getByLabel('Registration number').fill('T-123');
    await admin.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(admin.getByText('Dr Rao')).toBeVisible();
    await accessible(admin);
    await shot(admin, 'clinic');

    // The parent
    await addChild(parent, 'Test Child');
    await accessible(parent);
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store my child’s details and answers' }).click();
    await expect(parent.getByText('You said yes on')).toBeVisible();
    await parent.getByLabel('Code').first().fill(doctorCode.toLowerCase());
    await parent.getByRole('button', { name: 'Find' }).click();
    await expect(parent.getByText('Registration number: T-123')).toBeVisible();
    await parent.getByRole('button', { name: 'Give Dr Rao access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Dr Rao' })).toBeVisible();
    await accessible(parent);
    await shot(parent, 'sharing');

    await parent.getByRole('link', { name: 'Back to Test Child' }).click();
    await parent.getByRole('link', { name: 'Start the questions' }).click();
    await accessible(parent);
    await expect(parent.getByRole('link', { name: 'Call 112' })).toBeVisible();
    await shot(parent, 'before');
    await parent.getByRole('button', { name: 'Begin' }).click();
    await accessible(parent);
    await shot(parent, 'question');
    for (let n = 1; n <= 10; n++) {
        await expect(parent.getByText(`Question ${n} of 10`)).toBeVisible();
        await parent.getByRole('button', { name: 'No', exact: true }).click();
    }
    await parent.getByRole('button', { name: 'See the result' }).click();
    await expect(parent.getByText('Please see a clinician')).toBeVisible();
    await accessible(parent);

    // The clinician
    await doctor.reload();
    await secondStep(doctor);
    await doctor.getByRole('link', { name: /Test Child/ }).click();
    await expect(doctor.getByText('Please see a clinician')).toBeVisible();
    await doctor.getByLabel('Diagnosis', { exact: true }).selectOption('Another one');
    await doctor.getByLabel('Name of the diagnosis').fill('Made-up diagnosis');
    await doctor.getByRole('button', { name: 'Save' }).click();
    await expect(doctor.getByText('Made-up diagnosis')).toBeVisible();
    await doctor.getByLabel('Document you looked at').selectOption('Passport');
    await doctor.getByRole('button', { name: 'I have checked it' }).click();
    await expect(doctor.getByText('ID checked at')).toBeVisible();
    await accessible(doctor);
    await shot(doctor, 'patient');
    await doctor.getByRole('link', { name: 'See the answers behind this' }).click();
    await expect(doctor.getByText('No professional has looked at this yet.')).toBeVisible();
    await doctor.getByLabel('Do you agree with this advice?').selectOption('Yes');
    await doctor.getByLabel('Why (optional)').fill('Seen in the clinic too');
    await doctor.getByRole('button', { name: 'Sign off' }).click();
    await expect(doctor.getByText('Seen in the clinic too')).toBeVisible();
    await accessible(doctor);
    await shot(doctor, 'result');
    await doctor.getByRole('link', { name: 'Timeline' }).click();
    await expect(doctor.getByText('A professional looked at a result')).toBeVisible();
    await accessible(doctor);
    await shot(doctor, 'timeline');

    // The parent sees the visit and ends access
    await parent.getByRole('link', { name: 'Back to Test Child' }).click();
    await expect(parent.getByText('Made-up diagnosis')).toBeVisible();
    await expect(parent.getByText('A professional agrees with this advice')).toBeVisible();
    await shot(parent, 'child');
    await parent.getByRole('link', { name: 'Permissions and sharing' }).click();
    await expect(parent.getByText('Dr Rao: opened the profile').first()).toBeVisible();
    await parent.getByRole('button', { name: 'End access for Dr Rao' }).click();
    await expect(parent.getByText('Nobody has access.')).toBeVisible();
    await doctor.reload();
    await expect(doctor.getByText('We could not find that.')).toBeVisible();
});

/** A name longer than a phone is wide must not push the page sideways */
const LONG = 'Venkatanarasimharajuvaripetachandrasekhar';
test('a skipped question gives no reassurance', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Meera');
    await addChild(page, LONG);
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: `Back to ${LONG}` }).click();
    await accessible(page);
    await page.getByRole('link', { name: 'Start the questions' }).click();
    await accessible(page);
    await page.getByRole('button', { name: 'Begin' }).click();
    for (let n = 1; n <= 10; n++) {
        await expect(page.getByText(`Question ${n} of 10`)).toBeVisible();
        await page.getByRole('button', { name: n === 4 ? 'Skip' : 'Yes', exact: true }).click();
    }
    await page.getByRole('button', { name: 'See the result' }).click();
    await expect(page.getByText('Not enough answers')).toBeVisible();
});

test('sign-in explains a wrong password, and signing out hides everything', async ({ browser }) => {
    const { page, email } = await newPerson(browser, 'Ravi');
    await addChild(page, 'Secret Name');
    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText('Secret Name')).toHaveCount(0);
    await accessible(page);
    await shot(page, 'sign-in');
    await signIn(page, email, 'not-the-password');
    await expect(page.getByRole('alert')).toContainText('do not match');
});

test('a parent who turns on two-step sign-in is asked for it next time', async ({ browser }) => {
    const { page, email } = await newPerson(browser, 'Nila');
    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByRole('button', { name: 'Set up two-step sign-in' }).click();
    await secondStep(page);
    await expect(page.getByText('Two-step sign-in is on.')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await signIn(page, email);
    await expect(page.getByRole('heading', { name: 'Two-step sign-in' })).toBeVisible();
    await secondStep(page);
    await expect(page.getByRole('heading', { name: 'Hello, Nila' })).toBeVisible();
});

test('the app works in Hindi', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Hina');
    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await expect(page.getByRole('heading', { name: 'नमस्ते, Hina' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await accessible(page);
    await shot(page, 'hindi');
});

test('unfinished answers survive a refresh, are stored scrambled, and can be changed', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Keeper');
    await addChild(page, 'Refresh');
    await page.getByRole('button', { name: 'Follow Speech and language' }).click();
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Refresh' }).click();
    await expect(page.getByRole('link', { name: 'Open speech therapy' })).toBeVisible();
    await page.mouse.move(0, 0);
    await shot(page, 'overview');
    await page.getByRole('link', { name: 'Start the questions' }).click();
    await page.getByRole('button', { name: 'Begin' }).click();
    for (let n = 1; n <= 3; n++) {
        await expect(page.getByText(`Question ${n} of 10`)).toBeVisible();
        await page.getByRole('button', { name: 'Yes', exact: true }).click();
    }
    const kept = () => page.evaluate(() => Object.entries(sessionStorage).filter(([k]) => k.startsWith('neurobridge-draft')).map(([, v]) => v));
    await expect.poll(async () => (await kept()).length).toBeGreaterThan(0);
    for (const value of await kept()) expect(value).not.toMatch(/answers|yes|Refresh/);
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByText('Question 4 of 10')).toBeVisible();
    for (let n = 4; n <= 10; n++) {
        await expect(page.getByText(`Question ${n} of 10`)).toBeVisible();
        await page.getByRole('button', { name: 'Yes', exact: true }).click();
    }
    await expect(page.getByRole('heading', { name: 'Check your answers' })).toBeVisible();
    await accessible(page);
    await shot(page, 'review');
    await page.getByRole('button', { name: /^Change: / }).first().click();
    await page.getByRole('button', { name: 'No', exact: true }).click();
    await expect(page.getByRole('listitem').first()).toContainText('No');
    await page.getByRole('button', { name: 'See the result' }).click();
    await expect(page.getByRole('heading', { name: 'Your answers are saved' })).toBeVisible();
    await shot(page, 'result');
    expect((await kept()).length).toBeLessThanOrEqual(0);
});

test('forms say what is wrong beside the field, and a lost connection is announced', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Former');
    await page.context().setOffline(true);
    await expect(page.getByText('You are offline.')).toBeVisible();
    await page.context().setOffline(false);
    await expect(page.getByText('You are offline.')).toHaveCount(0);
    await page.getByRole('link', { name: 'Add a child' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Please fill this in.' })).toBeVisible();
    await expect(page.getByLabel('Child’s first name')).toBeFocused();
    await accessible(page);
    await page.getByLabel('Child’s first name').fill('Kept');
    await page.getByRole('button', { name: 'Next' }).click();
    await shot(page, 'wizard');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByLabel('Child’s first name')).toHaveValue('Kept');
});
