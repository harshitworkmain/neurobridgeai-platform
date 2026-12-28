import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '../support/quiet.ts';
import { accessible, addChild, codeOf, newPerson, secondStep } from './helpers.ts';

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });

test('plan, home practice, a visit with notes, and a printed summary', async ({ browser }) => {
    test.slow();
    const [{ page: parent }, { page: pro }, { page: admin }] = await Promise.all([newPerson(browser, 'Parent'), newPerson(browser, 'Therapist'), newPerson(browser, 'Owner')]);
    await fetch(`http://127.0.0.1:3101/test/clinic/${await codeOf(admin)}`, { method: 'POST' });
    await admin.reload();
    await secondStep(admin);
    await admin.getByRole('link', { name: 'Manage staff' }).click();
    const code = await codeOf(pro);
    await admin.getByLabel('Code').fill(code);
    await admin.getByLabel('Role').selectOption('therapist');
    await admin.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(admin.getByRole('listitem').filter({ hasText: 'Therapist' })).toBeVisible();

    await addChild(parent, 'Planner');
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Therapist access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Therapist' })).toBeVisible();

    await pro.reload();
    await secondStep(pro);
    await pro.getByRole('link', { name: 'See draft areas' }).click();
    await expect(pro.getByText('Never suggest starting, stopping or changing a medicine.')).toBeVisible();
    await accessible(pro);
    await pro.getByRole('link', { name: 'Home' }).click();
    await pro.getByRole('link', { name: /Planner/ }).click();
    await pro.getByRole('link', { name: 'Open the plan' }).click();
    await pro.getByRole('textbox', { name: 'Goal' }).fill('Asks for help with words');
    await pro.getByRole('button', { name: 'Save' }).click();
    await pro.getByLabel('Something to do at home').fill('Wait for a word before helping');
    await pro.getByRole('button', { name: 'Add this activity' }).click();
    await expect(pro.getByText('0 of 3 times')).toBeVisible();
    await accessible(pro);

    await parent.getByRole('link', { name: 'Back to Planner' }).click();
    await parent.getByRole('link', { name: 'Open the plan' }).click();
    await parent.getByText('We did this').click();
    await parent.getByRole('button', { name: 'Just right' }).click();
    await expect(parent.getByText('1 of 3 times')).toBeVisible();
    await accessible(parent);
    await shot(parent, 'plan');

    await parent.getByRole('link', { name: 'Back to Planner' }).click();
    await parent.getByRole('link', { name: 'See visits' }).click();
    await parent.getByLabel('Day', { exact: true }).fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
    await parent.getByLabel('Time').fill('10:30');
    await parent.getByRole('button', { name: 'Save' }).click();
    // The time the family typed is the time it sees
    await expect(parent.getByRole('listitem').getByText('10:30 am')).toBeVisible();
    // The same time again is refused in plain words
    await parent.getByLabel('Day', { exact: true }).fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
    await parent.getByLabel('Time').fill('10:45');
    await parent.getByRole('button', { name: 'Save' }).click();
    await expect(parent.getByText('already has a visit at that time')).toBeVisible();
    await accessible(parent);

    await pro.getByRole('link', { name: 'Neurobridge' }).click();
    await pro.reload();
    await expect(pro.getByText('Last practice')).toBeVisible();
    await accessible(pro);
    await shot(pro, 'home');
    await pro.getByRole('link', { name: /See visits/ }).click();
    for (const [text, who] of [['Private thought', 'professionals'], ['Read together daily', 'family']]) {
        if (!await pro.getByLabel('Note').isVisible()) await pro.getByText('Write a note').click();
        await pro.getByLabel('Note').fill(text);
        await pro.getByLabel('Who can read it').selectOption(who);
        await pro.getByRole('button', { name: 'Save' }).first().click();
        await expect(pro.getByText(text)).toBeVisible();
    }
    await accessible(pro);
    await shot(pro, 'visits');

    await parent.reload();
    await expect(parent.getByText('Read together daily')).toBeVisible();
    await expect(parent.getByText('Private thought')).toHaveCount(0);
    await parent.getByRole('link', { name: 'Back to Planner' }).click();
    await parent.getByRole('link', { name: 'Make a summary' }).click();
    await expect(parent.getByRole('heading', { name: 'Summary for Planner' })).toBeVisible();
    await expect(parent.getByText('Asks for help with words')).toBeVisible();
    await accessible(parent);
    const file = parent.waitForEvent('download');
    await parent.getByRole('button', { name: 'Download for a hospital' }).click();
    expect(JSON.parse(await readFile(await (await file).path(), 'utf8')).resourceType).toBe('Bundle');
    await parent.emulateMedia({ media: 'print' });
    await expect(parent.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden();
    await shot(parent, 'report');
});

test('a video visit: both sides see each other, and one can come back after a reload', async ({ browser }) => {
    test.slow();
    const [{ page: parent }, { page: pro }, { page: admin }] = await Promise.all([newPerson(browser, 'Caller'), newPerson(browser, 'Speech Pro'), newPerson(browser, 'Boss')]);
    await fetch(`http://127.0.0.1:3101/test/clinic/${await codeOf(admin)}`, { method: 'POST' });
    await admin.reload();
    await secondStep(admin);
    await admin.getByRole('link', { name: 'Manage staff' }).click();
    const code = await codeOf(pro);
    await admin.getByLabel('Code').fill(code);
    await admin.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(admin.getByRole('listitem').filter({ hasText: 'Speech Pro' })).toBeVisible();
    await addChild(parent, 'Video Kid');
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Speech Pro access' }).click();
    await parent.getByRole('link', { name: 'Visits' }).click();
    // Ten minutes from now, in the time zone the pages use
    const [day, time] = new Date(Date.now() + 10 * 60_000).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).split(' ');
    await parent.getByLabel('Day', { exact: true }).fill(day);
    await parent.getByLabel('Time').fill(time.slice(0, 5));
    await parent.getByLabel('Where').selectOption('Video call');
    await parent.getByRole('button', { name: 'Save' }).click();
    await parent.getByRole('link', { name: 'Join the call' }).click();
    await accessible(parent);
    await parent.getByRole('button', { name: 'Join the call' }).click();
    await expect(parent.getByText('Waiting for the other person…')).toBeVisible();
    await accessible(parent);

    await pro.reload();
    await secondStep(pro);
    await pro.getByRole('link', { name: /See visits/ }).click();
    await pro.getByRole('link', { name: 'Join the call' }).click();
    await pro.getByRole('button', { name: 'Join the call' }).click();
    /** Pictures really arrive, not only a connection */
    const seen = (page: Page) => expect.poll(() => page.getByLabel('The other person').evaluate((v: HTMLVideoElement) => v.videoWidth > 0 && v.currentTime > 0).catch(() => false), { timeout: 30_000 }).toBe(true);
    await Promise.all([seen(parent), seen(pro)]);
    await accessible(pro);
    await shot(pro, 'call');
    await pro.getByRole('button', { name: 'Mute' }).click();
    await expect(pro.getByRole('button', { name: 'Muted' })).toBeVisible();

    await parent.reload();
    await parent.getByRole('button', { name: 'Join the call' }).click();
    await Promise.all([seen(parent), seen(pro)]);
    await parent.getByRole('button', { name: 'Leave' }).click();
    await expect(parent.getByRole('heading', { name: 'You left the call' })).toBeVisible();
    await expect(pro.getByText('Waiting for the other person…')).toBeVisible({ timeout: 40_000 });
});

test('community: ask, approve, answer, report', async ({ browser }) => {
    const [{ page: asker }, { page: other }, { page: moderator }] = await Promise.all([newPerson(browser, 'Asker'), newPerson(browser, 'Other'), newPerson(browser, 'Moderator')]);
    await fetch(`http://127.0.0.1:3101/test/moderator/${await codeOf(moderator)}`, { method: 'POST' });
    const title = `Two languages at home ${test.info().project.name}`;
    await asker.getByRole('link', { name: 'Open the community' }).click();
    await asker.getByLabel('Your question').fill(title);
    await asker.getByLabel('Tell us more').fill('Should we use only one?');
    await asker.getByRole('button', { name: 'Send' }).click();
    await expect(asker.getByText('You, ')).toBeVisible();
    await accessible(asker);
    await other.getByRole('link', { name: 'Open the community' }).click();
    await expect(other.getByRole('heading', { name: 'Ask a question' })).toBeVisible();
    await expect(other.getByRole('link', { name: title })).toHaveCount(0);

    await moderator.reload();
    await secondStep(moderator);
    await moderator.getByRole('link', { name: 'Open the community' }).click();
    await moderator.getByRole('link', { name: 'Posts to check' }).click();
    const card = (text: string) => moderator.getByRole('listitem').filter({ hasText: text });
    await accessible(moderator);
    await card(title).getByRole('button', { name: 'Approve' }).click();
    await expect(card(title)).toHaveCount(0);

    await other.reload();
    await other.getByRole('link', { name: title }).click();
    await expect(other.getByRole('heading', { name: title })).toBeVisible();
    await expect(other.getByText('A member')).toBeVisible();
    await other.getByLabel('Your answer').fill(`Use both, ${title}`);
    await other.getByRole('button', { name: 'Send' }).click();
    await expect(other.getByText('Thank you. A moderator will read it first.')).toBeVisible();
    await other.getByText('Report', { exact: true }).click();
    await other.getByLabel('What is wrong with it?').fill('Test report');
    await other.getByRole('button', { name: 'Send' }).first().click();
    await expect(other.getByText('A moderator will look at it.')).toBeVisible();
    await accessible(other);
    await shot(other, 'community');

    await moderator.reload();
    await expect(card('Test report').filter({ hasText: title })).toBeVisible();
    await card('An answer').filter({ hasText: title }).getByRole('button', { name: 'Hide' }).click();
    await expect(card('An answer').filter({ hasText: title })).toHaveCount(0);
});

test('deleting a record: type the name, see the date, and change your mind', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Eraser');
    await addChild(page, 'Mistake');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    const button = page.getByRole('button', { name: 'Delete the record' });
    await expect(button).toBeDisabled();
    await page.getByLabel('Type “Mistake” to confirm').fill('Mistak');
    await expect(button).toBeDisabled();
    await page.getByLabel('Type “Mistake” to confirm').fill('mistake');
    await button.click();
    await expect(page.getByRole('heading', { name: 'This record will be deleted' })).toBeVisible();
    await accessible(page);
    await page.getByRole('link', { name: 'Back to Mistake' }).click();
    await expect(page.getByRole('link', { name: 'Review permissions' })).toHaveCount(0);
    await shot(page, 'deleting');
    await page.getByRole('link', { name: 'Neurobridge' }).click();
    await expect(page.getByText('Will be deleted on')).toBeVisible();
    await page.getByRole('link', { name: /Mistake/ }).click();
    await page.getByRole('button', { name: 'Keep the record' }).click();
    await expect(page.getByRole('link', { name: 'Review permissions' })).toBeVisible();
    await accessible(page);
});
