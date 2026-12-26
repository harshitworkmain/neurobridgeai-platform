/** The pictures in README.md and docs/, made with invented people. */
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '../support/quiet.ts';
import { addChild, codeOf, newPerson, secondStep } from './helpers.ts';

const shot = async (page: Page, name: string) => {
    await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
    await page.screenshot({ path: fileURLToPath(new URL(`../../docs/assets/${name}.png`, import.meta.url)), animations: 'disabled' });
};

test('pictures for the documents', async ({ browser }) => {
    const welcome = await browser.newPage();
    await welcome.goto('/app');
    await expect(welcome.getByLabel('Email')).toBeVisible();
    await shot(welcome, 'welcome');

    const [{ page: parent }, { page: pro }, { page: admin }] = await Promise.all([newPerson(browser, 'Meera'), newPerson(browser, 'Dr Rao'), newPerson(browser, 'Owner')]);
    await fetch(`http://127.0.0.1:3101/test/clinic/${await codeOf(admin)}`, { method: 'POST' });
    await admin.reload();
    await secondStep(admin);
    await admin.getByRole('link', { name: 'Manage staff' }).click();
    const code = await codeOf(pro);
    await admin.getByLabel('Code').fill(code);
    await admin.getByLabel('Role').selectOption('therapist');
    await admin.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(admin.getByRole('listitem').filter({ hasText: 'Dr Rao' })).toBeVisible();

    await addChild(parent, 'Asha');
    await parent.getByRole('button', { name: 'Follow Speech and language' }).click();
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Record' }).click();
    await expect(parent.getByText('You said yes on')).toHaveCount(2);
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Dr Rao access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Dr Rao' })).toBeVisible();
    await shot(parent, 'sharing');
    const child = parent.url().replace(/\/sharing.*/, '');
    const open = async (page: Page, path: string, sees: string | RegExp) => { await page.goto(child + path); await expect(page.getByText(sees).first()).toBeVisible(); };

    await pro.reload();
    await secondStep(pro);
    await open(pro, '/speech', 'Add a practice list');
    await pro.getByLabel('Name, such as').fill('K at the start');
    await pro.getByLabel('Use').selectOption('practise');
    await pro.getByLabel('Language').selectOption('en');
    await pro.getByLabel('What to say').fill('key\ncat\nkite');
    await pro.getByRole('button', { name: 'Save' }).first().click();
    await expect(pro.getByRole('heading', { name: 'K at the start' })).toBeVisible();
    await open(pro, '/plan', 'Add a goal');
    await pro.getByRole('textbox', { name: 'Goal' }).fill('Asks for help with words');
    await pro.getByRole('button', { name: 'Save' }).click();
    await pro.getByLabel('Something to do at home').fill('Wait for a word before helping');
    await pro.getByRole('button', { name: 'Add this activity' }).click();
    await expect(pro.getByText('0 of 3 times')).toBeVisible();
    await shot(pro, 'therapist-plan');

    await open(parent, '/plan', 'We did this');
    await parent.getByText('We did this').click();
    await parent.getByRole('button', { name: 'Just right' }).click();
    await expect(parent.getByText('1 of 3 times')).toBeVisible();
    await shot(parent, 'plan');
    await open(parent, '/games', 'Memory Match');
    await shot(parent, 'games');
    await open(parent, '/speech', 'K at the start');
    await parent.getByRole('link', { name: 'Start: K at the start' }).click();
    await expect(parent.getByRole('heading', { name: 'key' })).toBeVisible();
    await shot(parent, 'speech');
    await open(parent, '', 'Therapy plan');
    await shot(parent, 'child');

    await parent.setViewportSize({ width: 390, height: 844 });
    await parent.getByRole('button', { name: 'हिन्दी' }).first().click();
    await expect(parent.getByText('Therapy plan')).toHaveCount(0);
    await shot(parent, 'hindi-phone');
});
