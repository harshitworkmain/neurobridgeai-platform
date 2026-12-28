import { expect, test, type Page } from '../support/quiet.ts';
import { accessible, addChild, codeOf, newPerson, secondStep } from './helpers.ts';
import type { OwnModels } from '../../src/portal/games/own.ts';

/** No model has learned from play on this platform yet, so the test hands the app made-up ones in place of the server's empty answer. */
const withOwn = (page: Page, own: Partial<OwnModels>) => page.route('**/api/v2/models', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), own: { level: [], pause: null, checker: null, tables: null, ...own } } });
});
const yesNo = (input: string, weight: number, intercept: number) =>
    ({ id: 'made-up', kind: 'logistic' as const, inputs: [input], fill: [0], mean: [0], scale: [1], classes: [0, 1], coef: [[weight]], intercept: [intercept], cut: 0.5 });

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });
const number = (page: Page, name: string) => page.locator('dl > div', { hasText: name }).first().locator('dd');
const STORY = 'Once there was a little green alien who came down from the sky. He was sad because he wanted a friend. Then he saw a girl in the park and she was scared. '
    + 'The alien said hello, so they decided to play a game. After that they were happy, and finally the alien went home.';

async function finish(page: Page) {
    await expect(page.getByText('Did someone help the child?')).toBeVisible();
    await page.getByRole('button', { name: 'No', exact: true }).click();
}
async function watch(page: Page, name: string) {
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: new RegExp(`Watch: ${name}`) }).click();
    await expect(page.getByRole('slider')).toBeVisible();
}

test('a family plays the two new games and types a story, and only the child’s professional sees what the models noticed', async ({ browser }) => {
    test.setTimeout(300_000);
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

    // No person stands in front of the test's camera, so a made-up body waves one arm
    // and made-up eyes look at the dot that is asked for, and later at the middle of the page. Off by a shift, which the nine dots must take out.
    await parent.addInitScript(() => {
        window.testEyes = async () => {
            const dot = document.querySelector('[data-dot] button')?.getBoundingClientRect();
            const [x, y] = dot ? [dot.left + dot.width / 2, dot.top + dot.height / 2] : [innerWidth / 2, innerHeight / 2];
            return [x / 40 - 9, y / 40 + 3];
        };
        window.testTracker = (_video, at) => {
            const lift = 0.2 * Math.sin(at / 300);
            return {
                points: [[0, -0.6, 0], [0.2, -0.5, 0], [-0.2, -0.5, 0], [0.3, -0.3 + lift / 2, 0], [-0.3, -0.3, 0], [0.35, -0.1 + lift, 0], [-0.35, -0.1, 0],
                    [0.1, 0, 0], [-0.1, 0, 0], [0.1, 0.4, 0], [-0.1, 0.4, 0], [0.1, 0.8, 0], [-0.1, 0.8, 0]],
                hx: 0.5, hy: 0.4, hs: 0.2
            };
        };
    });
    await parent.reload();
    // The reading model learned from children of 7 to 17
    await addChild(parent, 'Reader', new Date(Date.now() - 9.5 * 365.25 * 86_400_000).toISOString().slice(0, 10));
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Measure with the camera' }).click();
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Therapist access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Therapist' })).toBeVisible();
    await parent.getByRole('link', { name: 'Back to Reader' }).click();
    await expect(parent.getByRole('link', { name: 'Model notes' })).toHaveCount(0);
    await parent.getByRole('link', { name: 'Choose a game' }).click();

    // Letter Detective is a check, so it has no Play mode. The test's clock jumps over the time each question is given.
    await expect(parent.getByRole('link', { name: 'Play: Letter Detective' })).toHaveCount(0);
    await parent.clock.install();
    await parent.getByRole('link', { name: 'Measure: Letter Detective' }).click();
    // The camera can follow the eyes on a computer only, and only when a grown-up asks for it
    const onPhone = test.info().project.name === 'phone', followEyes = parent.getByRole('checkbox', { name: 'Follow where the child looks' });
    await expect(parent.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
    if (onPhone) await expect(followEyes).toHaveCount(0);
    else { await expect(followEyes).not.toBeChecked(); await followEyes.check(); await accessible(parent); }
    await parent.getByRole('button', { name: 'Start', exact: true }).click();
    if (!onPhone) {
        await expect(parent.locator('[data-dot="0"]')).toBeVisible();
        await accessible(parent);
        await shot(parent, 'dots');
        for (let n = 1; n <= 9; n++) {
            await parent.clock.runFor(700);
            await parent.getByRole('button', { name: `Dot ${n}`, exact: true }).click();
        }
    }
    for (let q = 0; q < 32; q++) {
        await expect(parent.locator(`[data-question="${q}"]`)).toBeVisible();
        if (q === 0) await accessible(parent);
        await parent.getByRole('button', { name: 'Go', exact: true }).click();
        // The letters to remember are hidden before they can be touched
        if (q === 29) { await expect(parent.locator('[data-remember]')).toBeVisible(); await parent.clock.runFor(6000); }
        // One wrong touch and one right touch on every question
        await parent.locator('button[data-ok=false]:not([disabled])').first().click();
        await parent.locator('button[data-ok=true]:not([disabled])').first().click();
        if (q === 0) { await accessible(parent); await shot(parent, 'letters'); }
        await parent.clock.runFor(26_000);
    }
    await watch(parent, 'Letter Detective');
    await expect(number(parent, 'Questions done')).toHaveText('32');
    await expect(number(parent, 'Wrong')).toHaveText('32');
    await parent.getByRole('link', { name: 'Back to the games' }).click();

    // Move Along: the camera follows the body while the child copies, and a grown-up says how it went
    await parent.getByRole('link', { name: 'Measure: Move Along' }).click();
    await parent.getByRole('button', { name: 'Start', exact: true }).click();
    await parent.getByRole('button', { name: 'Turn the camera on' }).click();
    await expect(parent.getByText('The camera follows 13 points of the body.')).toBeVisible();
    await expect(parent.locator('video')).toBeVisible();
    // Four turns, and one more when a clap is among them
    const turns = Number(await parent.locator('[data-turns]').getAttribute('data-turns'));
    for (let turn = 0; turn < turns; turn++) {
        await expect(parent.locator(`[data-turn="${turn}"]`)).toBeVisible();
        await parent.clock.runFor(5000);
        await expect(parent.getByText('Your turn!')).toBeVisible();
        if (turn === 0) { await accessible(parent); await shot(parent, 'moves'); }
        await parent.clock.runFor(7000);
        expect(Number(await parent.locator('[data-turn]').getAttribute('data-poses'))).toBeGreaterThan(40);
        await parent.getByRole('button', { name: 'Copied', exact: true }).click();
    }
    await watch(parent, 'Move Along');
    await expect(number(parent, 'Moves followed by the camera')).toHaveText(String(turns));
    await parent.getByRole('slider').fill('8000');
    await expect(parent.getByRole('img', { name: 'What the camera followed' })).toBeVisible();
    await parent.getByRole('link', { name: 'Back to the games' }).click();

    // Story Time, and then what the child said, typed under the round
    await parent.getByRole('link', { name: 'Measure: Story Time' }).click();
    await parent.getByRole('button', { name: 'Start', exact: true }).click();
    for (let i = 0; i < 4; i++) await parent.getByRole('button', { name: 'Next', exact: true }).click();
    await parent.getByRole('button', { name: 'Now you tell it' }).click();
    await parent.getByRole('group').getByRole('button').first().click();
    await parent.getByRole('button', { name: 'Story finished' }).click();
    await watch(parent, 'Story Time');
    await parent.getByLabel('The story', { exact: true }).fill(STORY);
    await parent.getByRole('button', { name: 'Save the story' }).click();
    await expect(parent.getByText('Saved.')).toBeVisible();
    await accessible(parent);
    await fetch('http://127.0.0.1:3101/test/score', { method: 'POST' });

    // Children of this age usually have 40 right, give or take 10: this child had 32
    await withOwn(pro, { tables: { progress: [], maps: [], age: [{ game: 'letters', gameVersion: 1, measure: 'right', children: 150, ages: [84, 216], centre: 120, width: 24, mean: [40], spread: [Math.log(10)] }] } });
    await pro.reload();
    await secondStep(pro);
    await pro.getByRole('link', { name: /Reader/ }).click();
    await pro.getByRole('link', { name: 'Open the model notes' }).click();
    await expect(pro.getByRole('heading', { name: 'Model notes' })).toBeVisible();
    // The made-up movement model always sees a squat, so it disagrees with most of the moves that were asked
    await expect(pro.locator('[data-head=movement]')).toHaveAttribute('data-signal', 'clear');
    await expect(pro.locator('[data-head=story]')).toHaveAttribute('data-signal', 'none');
    await expect(pro.locator('[data-head=story]')).toContainText('words. Found: Character');
    // Half of all touches were wrong. The reading model may only add a remark, never set the line at the top.
    // On a phone it says nothing, because its study never used one.
    await expect(pro.locator('[data-head=dyslexia]')).toHaveAttribute('data-signal', onPhone ? 'unknown' : 'some');
    await expect(pro.locator('[data-head=dyslexia]')).toContainText('Advice only');
    if (onPhone) await expect(pro.locator('[data-head=dyslexia]')).toContainText('not from phones');
    await expect(pro.locator('[data-level]')).toHaveAttribute('data-level', 'look');
    await expect(pro.locator('[data-level]')).toContainText('Copying moves');
    await expect(pro.getByText('Advice only: Reading also stood out.')).toHaveCount(onPhone ? 0 : 1);
    if (onPhone) await expect(pro.locator('[data-head=looking]')).toContainText('No notes yet.');
    else await expect(pro.locator('[data-head=looking]')).toContainText(/Letter Detective, \d+ seconds watched: 100% at the game/);
    await expect(pro.locator('[data-head=speech]')).toContainText('This server has no model for this yet.');
    await expect(pro.locator('[data-head=attention]')).toHaveAttribute('data-signal', 'unknown');
    await accessible(pro);
    await shot(pro, 'model-notes');

    // A professional can add a story heard at a visit
    await pro.locator('[data-head=story]').getByText('Add a story').click();
    await pro.getByLabel('The story', { exact: true }).fill('The alien came down.');
    await pro.getByRole('button', { name: 'Save the story' }).click();
    await expect(pro.locator('[data-head=story]').getByText('The story is too short')).toBeVisible();

    // The round as the professional sees it, compared with children of the same age. The family sees the numbers alone.
    await pro.getByRole('link', { name: 'Games', exact: true }).click();
    await pro.getByRole('link', { name: /Watch: Letter Detective/ }).click();
    await expect(pro.locator('[data-compared]')).toHaveText('Higher than for 21 of 100 children of this age here');
    await expect(pro.getByText('They are hints to check, not results.')).toBeVisible();
    await accessible(pro);
    await parent.getByRole('link', { name: 'Back to the games' }).click();
    await parent.getByRole('link', { name: /Watch: Letter Detective/ }).click();
    await expect(number(parent, 'Right')).toHaveText('32');
    await expect(parent.locator('[data-compared]')).toHaveCount(0);
});

test('once models have learned from play here, they propose the level and a break, and a grown-up can overrule the break', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Parent');
    // Chance would try a nearby level in one round of ten
    await page.addInitScript(() => { Math.random = () => 0.5; });
    await withOwn(page, {
        // Likes the level of the last round best, whatever happened in it
        level: [{ id: 'level-made-up', variant: 'memory', kind: 'softmax', inputs: ['step'], fill: [0], mean: [0], scale: [1], classes: ['easy', 'hard', 'right'], coef: [[-3], [3], [0]], intercept: [0, 0, 1] }],
        // Suggests a break once two rounds were played in one sitting
        pause: yesNo('sitting_rounds', 1, -1.5)
    });
    await page.reload();
    await addChild(page, 'Player');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Player' }).click();
    await page.getByRole('link', { name: 'Choose a game' }).click();
    await page.getByRole('link', { name: 'Play: Memory Match' }).click();
    for (const round of [1, 2]) {
        await page.getByRole('button', { name: round === 1 ? 'Start' : 'Play again' }).click();
        // The pictures show for a moment before the cards turn over
        await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
        const names = await page.locator('main button[aria-label]').evaluateAll(list => list.map(b => b.getAttribute('aria-label')!));
        expect(names.some(name => name.startsWith('Card'))).toBe(false);
        await expect(page.getByRole('button', { name: 'Card 1', exact: true })).toBeVisible();
        for (const name of new Set(names)) {
            for (const [i, other] of names.entries()) if (other === name) await page.locator('main button[aria-label]').nth(i).click();
        }
        await finish(page);
    }
    // A third round in the same sitting: the model thinks it would be given up
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(page.getByRole('heading', { name: 'Time for a break' })).toBeVisible();
    await expect(page.getByText('This looks like a good moment for a break.')).toBeVisible();
    await accessible(page);
    await page.getByRole('button', { name: 'Grown-ups: play more today' }).click();
    const [, a, b] = /(\d+) \+ (\d+)/.exec(await page.getByText(/What is/).innerText())!;
    await page.getByRole('dialog').getByLabel(/What is/).fill(String(Number(a) + Number(b)));
    await page.getByRole('dialog').getByRole('button', { name: 'Allow' }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    // The first round went perfectly, so the rule would have gone up a level. The model kept the level, and both are saved.
    await page.goto(page.url().replace(/\/games\/.*/, '/games'));
    await page.getByRole('link', { name: /Watch: Memory Match, level 1/ }).first().click();
    await expect(page.getByText('Level 1 (proposed by a model that learned from play here)')).toBeVisible();
});
