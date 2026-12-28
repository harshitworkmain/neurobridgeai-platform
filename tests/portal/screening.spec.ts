/** The screening check: answers, camera and speech on one page, and what the family and the professional see of it. */
import { expect, test, type Page } from '../support/quiet.ts';
import { accessible, addChild, codeOf, newPerson, secondStep, seeResult } from './helpers.ts';

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });
const part = (page: Page, name: string) => page.locator(`[data-part="${name}"]`);

test('a family does all three parts, and only the professional sees what the models noticed', async ({ browser }) => {
    test.setTimeout(300_000);
    const onPhone = test.info().project.name === 'phone';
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

    // Nobody stands in front of the test's camera: a made-up body that comes into view after a moment, and eyes that look at the dots
    await parent.addInitScript(() => {
        window.testEyes = async () => {
            const dot = document.querySelector('[data-dot] button')?.getBoundingClientRect();
            const [x, y] = dot ? [dot.left + dot.width / 2, dot.top + dot.height / 2] : [innerWidth / 2, innerHeight / 2];
            return [x / 40 - 9, y / 40 + 3];
        };
        window.testTracker = (_video, at) => (window as { away?: boolean }).away ? null : {
            points: [[0, -0.6, 0], [0.2, -0.5, 0], [-0.2, -0.5, 0], [0.3, -0.3 + 0.1 * Math.sin(at / 300), 0], [-0.3, -0.3, 0], [0.35, -0.1 + 0.2 * Math.sin(at / 300), 0], [-0.35, -0.1, 0],
                [0.1, 0, 0], [-0.1, 0, 0], [0.1, 0.4, 0], [-0.1, 0.4, 0], [0.1, 0.8, 0], [-0.1, 0.8, 0]],
            hx: 0.5, hy: 0.4, hs: 0.2
        };
    });
    await parent.reload();
    await addChild(parent, 'Asha', new Date(Date.now() - 5 * 365.25 * 86_400_000).toISOString().slice(0, 10));
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByRole('link', { name: 'Back to Asha' }).click();
    await parent.getByRole('link', { name: 'Start the check' }).click();

    // Without consent the other two parts only say what is missing
    await expect(parent.getByText('You have not said yes to this yet.')).toHaveCount(2);
    await expect(parent.getByRole('button', { name: 'See the result' })).toBeDisabled();
    await accessible(parent);
    await part(parent, 'camera').getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Measure with the camera' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Record my child’s voice' }).click();
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Therapist access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Therapist' })).toBeVisible();
    await parent.getByRole('link', { name: 'Back to Asha' }).click();
    await parent.getByRole('link', { name: 'Start the check' }).click();

    // Part 1: two full concerns about talking and a slight one, which makes that area stand out
    await part(parent, 'questions').getByRole('button', { name: 'Begin' }).click();
    for (let n = 1; n <= 25; n++) {
        await expect(parent.getByText(`Statement ${n} of 25`)).toBeVisible();
        if (n === 7) { await accessible(parent); await shot(parent, 'statement'); }
        await parent.getByRole('button', { name: n === 7 || n === 8 ? 'Disagree' : n === 9 ? 'Slightly disagree' : 'Neutral', exact: true }).click();
    }
    await expect(parent.getByRole('heading', { name: 'Check your answers' })).toBeVisible();
    await parent.getByRole('button', { name: 'Keep these answers' }).first().click();
    await expect(part(parent, 'questions')).toHaveAttribute('data-state', 'done');

    // Part 2: the camera check waits until the body is in the picture, then the game starts with the camera on
    await part(parent, 'camera').getByRole('link', { name: 'Copy the moves' }).click();
    await parent.clock.install();
    await parent.evaluate(() => { (window as { away?: boolean }).away = true; });
    await parent.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(parent.getByText('We cannot see the body yet.')).toBeVisible();
    await parent.clock.runFor(2000);
    await expect(parent.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
    await parent.evaluate(() => { (window as { away?: boolean }).away = false; });
    await parent.clock.runFor(2000);
    await expect(parent.getByText('Good, your child is in the picture.')).toBeVisible();
    await accessible(parent);
    await shot(parent, 'camera-check');
    await parent.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(parent.getByText('The camera follows 13 points of the body.')).toBeVisible();
    const turns = Number(await parent.locator('[data-turns]').getAttribute('data-turns'));
    for (let turn = 0; turn < turns; turn++) {
        await expect(parent.locator(`[data-turn="${turn}"]`)).toBeVisible();
        await parent.clock.runFor(5000);
        await expect(parent.getByText('Your turn!')).toBeVisible();
        await parent.clock.runFor(7000);
        expect(Number(await parent.locator('[data-turn]').getAttribute('data-poses'))).toBeGreaterThan(40);
        await parent.getByRole('button', { name: 'Copied', exact: true }).click();
    }
    await parent.getByRole('button', { name: 'No', exact: true }).click();
    await parent.getByRole('link', { name: 'Back to the screening check' }).click();
    // The game that follows the eyes is offered on a computer only
    const eyes = part(parent, 'camera').getByRole('link', { name: 'Catch the stars' });
    if (onPhone) await expect(eyes).toHaveCount(0);
    else {
        await expect(part(parent, 'camera')).toHaveAttribute('data-state', 'begun');
        await eyes.click();
        await expect(parent.getByRole('checkbox', { name: 'Follow where the child looks' })).toBeChecked();
        await parent.getByRole('button', { name: 'Start', exact: true }).click();
        for (let n = 1; n <= 9; n++) {
            await expect(parent.locator(`[data-dot="${n - 1}"]`)).toBeVisible();
            await parent.clock.runFor(700);
            await parent.getByRole('button', { name: `Dot ${n}`, exact: true }).click();
        }
        await expect(parent.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
        await parent.clock.runFor(150_000);
        await parent.getByRole('button', { name: 'No', exact: true }).click();
        await parent.getByRole('link', { name: 'Back to the screening check' }).click();
    }
    await expect(part(parent, 'camera')).toHaveAttribute('data-state', 'done');

    // Part 3: two pictures now, the rest after a look at the page, which goes on where it stopped
    await parent.clock.resume();
    // The child speaks Hindi at home, so Hindi is chosen until somebody changes it
    await expect(parent.getByLabel('Which language will your child use?')).toHaveValue('hi');
    await parent.getByLabel('Which language will your child use?').selectOption('English');
    await parent.getByRole('button', { name: 'Start the recordings' }).click();
    const record = async (word: string) => {
        await expect(parent.getByText(word, { exact: true })).toBeVisible();
        await parent.getByRole('button', { name: 'Speak', exact: true }).click();
        // Opening the microphone takes longer on some machines, and only what comes after it is recorded
        await expect(parent.getByText('Recording…')).toBeVisible();
        await parent.waitForTimeout(700);
        await parent.getByRole('button', { name: 'Stop', exact: true }).click();
        await parent.getByRole('button', { name: 'Yes, said alone' }).click();
    };
    await expect(parent.getByRole('heading', { name: 'What is this?' })).toBeVisible();
    await accessible(parent);
    await shot(parent, 'picture');
    // Two quick presses by accident leave nothing to keep. The page's clock stands still meanwhile, so that a slow machine counts them as quick too
    await parent.evaluate(async () => {
        const press = (name: string) => { const button = [...document.querySelectorAll('button')].find(b => b.textContent === name); button?.click(); return button; };
        const now = performance.now.bind(performance), still = now();
        performance.now = () => still;
        press('Speak');
        while (!press('Stop')) await new Promise(done => setTimeout(done, 5));
        while (![...document.querySelectorAll('button')].some(b => b.textContent === 'Speak')) await new Promise(done => setTimeout(done, 5));
        performance.now = now;
    });
    await expect(parent.getByText('That was too short.')).toBeVisible();
    for (const word of ['sun', 'fish']) await record(word);
    await expect(parent.getByText('cat', { exact: true })).toBeVisible();
    await parent.getByRole('link', { name: 'Back to the screening check' }).click();
    await expect(parent.getByText('2 of 8 pictures recorded')).toBeVisible();
    await shot(parent, 'parts');
    await part(parent, 'speech').getByRole('button', { name: 'Carry on' }).click();
    for (const word of ['cat', 'car', 'moon', 'house', 'bird', 'star']) await record(word);
    await parent.getByRole('link', { name: 'Back to the screening check' }).click();
    await expect(part(parent, 'speech')).toHaveAttribute('data-state', 'done');
    await accessible(parent);

    await parent.getByRole('button', { name: 'See the result' }).click();
    await expect(parent.getByText('Please see a clinician')).toBeVisible();
    await expect(parent.getByText('They did not change this advice.')).toBeVisible();
    await fetch('http://127.0.0.1:3101/test/score', { method: 'POST' });
    await parent.getByRole('link', { name: 'See the answers behind this' }).click();
    await expect(parent.locator('[data-area="speech"]')).toHaveAttribute('data-concern', 'much');
    await expect(parent.locator('[data-area="social"]')).toHaveAttribute('data-concern', 'none');
    await expect(parent.getByText('Said aloud: sun, fish, cat, car, moon, house, bird, star')).toBeVisible();
    await expect(parent.locator('[data-notes]')).toHaveCount(0);
    await accessible(parent);
    await shot(parent, 'result-family');

    await pro.reload();
    await secondStep(pro);
    await pro.getByRole('link', { name: /Asha/ }).click();
    await pro.getByRole('link', { name: 'See the answers behind this' }).click();
    await expect(pro.locator('[data-notes]')).toContainText(`of ${turns} moves seen as asked`);
    await expect(pro.locator('[data-notes] li').filter({ hasText: 'Speech' }).first()).toBeVisible();
    await accessible(pro);
    await shot(pro, 'result-professional');
});

test('a child too young for the statements gets a plain answer', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Early');
    await addChild(page, 'Baby', new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10));
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Baby' }).click();
    await page.getByRole('link', { name: 'Start the check' }).click();
    await expect(page.getByText('This check is for children from 2 to 12 years.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Begin' })).toHaveCount(0);
});

test('the check works in Hindi, and one slight answer is enough to advise a talk', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Hina');
    await addChild(page, 'Tara');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Tara' }).click();
    await page.getByRole('link', { name: 'Start the check' }).click();
    await page.getByRole('button', { name: 'Begin' }).click();
    await page.getByRole('button', { name: 'Slightly disagree', exact: true }).click();
    for (let n = 2; n <= 25; n++) {
        await expect(page.getByText(`Statement ${n} of 25`)).toBeVisible();
        await page.getByRole('button', { name: 'Neutral', exact: true }).click();
    }
    await seeResult(page);
    await expect(page.getByText('Talk to a clinician')).toBeVisible();
    await page.getByRole('link', { name: 'See the answers behind this' }).click();
    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await expect(page.getByText('थोड़ा असहमत').first()).toBeVisible();
    await accessible(page);
});
