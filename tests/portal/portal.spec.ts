import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'made-up-test-words';
let count = 0;

async function newPerson(browser: Browser, name: string) {
    // baseURL and device settings come from the project
    const page = await (await browser.newContext(test.info().project.use)).newPage();
    const email = `${name.toLowerCase().replace(/\W/g, '')}${Date.now()}${count++}@example.test`;
    await page.goto('/app');
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await signIn(page, email);
    await page.getByLabel('Your name').fill(name);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: `Hello, ${name}` })).toBeVisible();
    return { page, email };
}
async function signIn(page: Page, email: string, password = PASSWORD) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function codeOf(page: Page) {
    await page.getByRole('link', { name: 'Account' }).click();
    const code = await page.locator('main .font-mono').innerText();
    await page.getByRole('link', { name: 'Neurobridge' }).click();
    return code;
}
async function secondStep(page: Page) {
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Confirm' }).click();
}
async function addChild(page: Page, name: string) {
    await page.getByRole('link', { name: 'Add a child' }).click();
    await page.getByLabel('Child’s first name').fill(name);
    await page.getByLabel('Date of birth').fill('2022-05-17');
    await page.getByLabel('Hindi').check();
    await page.getByRole('button', { name: 'Add child' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
/** WCAG 2.2 AA rules that a program can check. People still have to check the rest. */
async function accessible(page: Page) {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling').toBe(true);
}
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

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
    await doctor.getByLabel('Diagnosis', { exact: true }).fill('Made-up diagnosis');
    await doctor.getByRole('button', { name: 'Save' }).click();
    await expect(doctor.getByText('Made-up diagnosis')).toBeVisible();
    await accessible(doctor);
    await shot(doctor, 'patient');

    // The parent sees the visit and ends access
    await parent.getByRole('link', { name: 'Back to Test Child' }).click();
    await expect(parent.getByText('Made-up diagnosis')).toBeVisible();
    await shot(parent, 'child');
    await parent.getByRole('link', { name: 'Permissions and sharing' }).click();
    await expect(parent.getByText('Dr Rao: opened the profile').first()).toBeVisible();
    await parent.getByRole('button', { name: 'End access for Dr Rao' }).click();
    await expect(parent.getByText('Nobody has access.')).toBeVisible();
    await doctor.reload();
    await expect(doctor.getByText('We could not find that.')).toBeVisible();
});

test('a skipped question gives no reassurance', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Meera');
    await addChild(page, 'Kid');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Kid' }).click();
    await page.getByRole('link', { name: 'Start the questions' }).click();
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
