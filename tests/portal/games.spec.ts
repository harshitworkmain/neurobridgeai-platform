import { expect, test, type Browser, type Page } from '../support/quiet.ts';
import { accessible, addChild, newPerson } from './helpers.ts';

async function toGames(page: Page) {
    await addChild(page, 'Player');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Player' }).click();
    await page.getByRole('link', { name: 'Choose a game' }).click();
}
const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true }).click();
async function finish(page: Page) {
    await expect(page.getByText('Did someone help the child?')).toBeVisible();
    await page.getByRole('button', { name: 'No', exact: true }).click();
}
async function stop(page: Page) {
    await page.getByRole('button', { name: 'Stop' }).click();
    const [, a, b] = /(\d+) \+ (\d+)/.exec(await page.getByText(/What is/).innerText())!;
    await page.getByRole('dialog').getByLabel(/What is/).fill(String(Number(a) + Number(b)));
    await page.getByRole('dialog').getByRole('button', { name: 'Stop' }).click();
}
const number = (page: Page, name: string) => page.locator('dl > div', { hasText: name }).first().locator('dd');

async function solveMemory(page: Page) {
    const names = await page.locator('main button[aria-label]').evaluateAll(list => list.map(b => b.getAttribute('aria-label')!));
    await expect(page.getByRole('button', { name: 'Card 1', exact: true })).toBeVisible();
    for (const name of new Set(names)) {
        for (const [i, other] of names.entries()) if (other === name) await page.locator('main button[aria-label]').nth(i).click();
    }
}

test('memory: play offline, come back online, then replay the same round', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Offline');
    await toGames(page);
    await accessible(page);
    await page.getByRole('link', { name: 'Measure: Memory Match' }).click();
    await start(page);
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    await accessible(page);
    await page.context().setOffline(true);
    await solveMemory(page);
    await finish(page);
    await expect(page.getByText('Saved on this device.')).toBeVisible();
    await page.context().setOffline(false);
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('neurobridge-round')).length)).toBe(0);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.reload();
    await page.getByRole('link', { name: /Watch: Memory Match, level 3/ }).click();
    await expect(number(page, 'Pairs found')).toHaveText('4');
    await expect(number(page, 'Missed a pair already seen')).toHaveText('0');
    await expect(page.getByText('Played alone')).toBeVisible();
    await accessible(page);
    // At the start all eight pictures show; at the end all are found again
    await expect(page.locator('[inert] button svg')).toHaveCount(8);
    await page.getByRole('slider').fill('3000');
    await expect(page.locator('[inert] button svg')).toHaveCount(0);
    await page.getByRole('slider').press('End');
    await expect(page.locator('[inert] button svg')).toHaveCount(8);
    await page.screenshot({ path: test.info().outputPath('replay.png'), fullPage: true });
});

test('day: a perfect round makes the next one harder', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Days');
    await page.addInitScript(() => { Math.random = () => 0.5; }); // no level by chance
    await page.reload();
    await toGames(page);
    await page.getByRole('link', { name: 'Play: Day Builder' }).click();
    await start(page);
    for (const step of ['Wake up', 'School', 'Sleep']) await page.getByRole('button', { name: step }).click();
    await finish(page);
    await expect(page.getByText('Saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(page.getByRole('button', { name: 'Dinner' })).toBeVisible();
    await page.getByRole('button', { name: 'Sleep' }).click(); // a wrong first try
    await stop(page);
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await expect(page.getByText('Play, Stopped early')).toBeVisible();
    await page.getByRole('link', { name: /Watch: Day Builder, level 2/ }).click();
    await expect(page.getByText('last round was easy')).toBeVisible();
    await expect(number(page, 'Wrong touches')).toHaveText('1');
});

test('bubbles: touching one pops it, and the round runs to its end', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Bubbles');
    await toGames(page);
    await page.getByRole('link', { name: 'Measure: Bubble Pop' }).click();
    await start(page);
    const board = page.getByRole('img', { name: 'Bubbles' });
    let popped = 0;
    while (popped < 3) {
        const place = await page.evaluate(() => {
            const area = document.querySelector('[role=img]')!.getBoundingClientRect();
            const b = [...document.querySelectorAll('[data-bubble]')].map(x => x.getBoundingClientRect()).find(r => r.top > area.top + 20 && r.bottom < area.bottom - 20);
            return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        });
        if (place) {
            await page.mouse.click(place.x, place.y);
            popped++;
        }
        await page.waitForTimeout(200);
    }
    await page.screenshot({ path: test.info().outputPath('bubbles.png') });
    await expect(board).toBeHidden({ timeout: 35_000 });
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: /Watch: Bubble Pop/ }).click();
    await expect(page.getByRole('slider')).toBeVisible();
    await expect(page.getByText('Finished')).toBeVisible();
    await expect(number(page, 'Bubbles popped')).toHaveText('3');
});

test('a round with more touches than the server takes is closed and saved, and says so', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Tapper');
    await toGames(page);
    await page.getByRole('link', { name: 'Measure: Bubble Pop' }).click();
    await start(page);
    await page.getByRole('img', { name: 'Bubbles' }).evaluate(board => {
        for (let i = 0; i < 3100; i++) board.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 }));
    });
    await finish(page);
    await expect(page.getByText('Saved.')).toBeVisible();
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: /Watch: Bubble Pop/ }).click();
    await expect(page.getByText('Stopped early')).toBeVisible();
});

test('stars: a touch on a star is timed', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Stars');
    await toGames(page);
    await page.getByRole('link', { name: 'Measure: Star Catcher' }).click();
    await start(page);
    for (let i = 0; i < 2; i++) {
        await page.locator('[data-shows=star]').click();
        await expect(page.locator('[data-shows=star]')).toHaveCount(0);
    }
    await page.screenshot({ path: test.info().outputPath('stars.png') });
    await stop(page);
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: /Watch: Star Catcher/ }).click();
    await expect(number(page, 'Stars missed')).toHaveText('0');
    expect(Number(await number(page, 'Average reaction time').innerText())).toBeLessThan(1600);
});

test('listen: works by keyboard, without sound', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Listener');
    await toGames(page);
    await page.getByRole('link', { name: 'Play: Listen and Find' }).click();
    await start(page);
    await page.getByText('No sound? Read this aloud').click();
    await accessible(page);
    await page.screenshot({ path: test.info().outputPath('listen.png') });
    for (let i = 0; i < 8; i++) {
        const thing = (await page.locator('[data-instruction]').innerText()).replace(/^Touch /, '').replace(/\.$/, '');
        await page.getByRole('button', { name: thing, exact: true }).press('Enter');
        await page.waitForTimeout(50);
    }
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: /Watch: Listen and Find/ }).click();
    await expect(number(page, 'Right')).toHaveText('8');
});

/** Opens the saved round of a game from its last page. */
async function watch(page: Page, name: string) {
    await finish(page);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: new RegExp(`Watch: ${name}`) }).click();
    await expect(page.getByRole('slider')).toBeVisible();
    await expect(page.getByText('Finished')).toBeVisible();
    await page.getByRole('slider').press('Home');
    await accessible(page);
}
async function open(browser: Browser, name: string, mode = 'Measure') {
    const { page } = await newPerson(browser, name.replaceAll(/[^A-Za-z]/g, ''));
    await toGames(page);
    await page.getByRole('link', { name: `${mode}: ${name}` }).click();
    await start(page);
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    await accessible(page);
    return page;
}
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

test('look: touching what the eyes point at', async ({ browser }) => {
    const page = await open(browser, 'Look Where?');
    await shot(page, 'look');
    for (let i = 0; i < 8; i++) {
        const board = page.locator('[data-looks-at]');
        await board.locator('button').nth(Number(await board.getAttribute('data-looks-at'))).click();
        await page.waitForTimeout(50);
    }
    await watch(page, 'Look Where\\?');
    await expect(number(page, 'Right')).toHaveText('8');
});

test('switch: following the rule on screen', async ({ browser }) => {
    const page = await open(browser, 'Switch It');
    await shot(page, 'switch');
    for (let i = 0; i < 16; i++) {
        const rule = await page.locator('[data-rule]').getAttribute('data-rule');
        const [color, shape] = (await page.locator('[data-card]').getAttribute('data-card'))!.split(' ');
        await page.locator(rule === 'color' ? `[data-box^="${color} "]` : `[data-box$=" ${shape}"]`).click();
        await page.waitForTimeout(50);
    }
    await watch(page, 'Switch It');
    await expect(number(page, 'Right')).toHaveText('16');
    await expect(number(page, 'Rule changes')).toHaveText('1');
});

test('trace: drawing along the two lines and three shapes', async ({ browser }) => {
    const page = await open(browser, 'Trace Trail');
    for (let i = 0; i < 5; i++) {
        const board = page.locator(`[data-shape="${i}"]`);
        const path = JSON.parse((await board.getAttribute('data-path'))!) as [number, number][];
        const box = (await board.boundingBox())!;
        const to = ([x, y]: [number, number]) => [box.x + x * box.width, box.y + y * box.height] as const;
        await page.mouse.move(...to(path[0]));
        await page.mouse.down();
        for (const point of path.filter((_, n) => n % 2 || n === path.length - 1)) {
            await page.mouse.move(...to(point));
            await page.waitForTimeout(45);
        }
        if (i === 3) await shot(page, 'trace');
        await page.mouse.up();
    }
    await watch(page, 'Trace Trail');
    await expect(number(page, 'Shapes followed to the end')).toHaveText('5');
    expect(Number(await number(page, 'Distance from the path').innerText())).toBeLessThan(20);
});

test('names: one wrong picture is marked', async ({ browser }) => {
    const page = await open(browser, 'Quick Names');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await page.getByRole('button', { name: /^3: / }).click();
    await accessible(page);
    await shot(page, 'names');
    await page.getByRole('button', { name: 'All named' }).click();
    await watch(page, 'Quick Names');
    await expect(number(page, 'Named wrong')).toHaveText('1');
});

test('copy: a grown-up marks each move', async ({ browser }) => {
    test.slow();
    const page = await open(browser, 'Copy Cat');
    await expect(page.locator('[data-move]:not([data-move=none])')).toBeVisible();
    await shot(page, 'copy');
    for (let i = 0; i < 6; i++) {
        await page.getByRole('button', { name: 'Child has started' }).click();
        if (i === 0) await accessible(page);
        await page.getByRole('button', { name: i ? 'Copied' : 'Partly', exact: true }).click();
    }
    await watch(page, 'Copy Cat');
    await expect(number(page, 'Copied')).toHaveText('5');
});

test('rhyme and story: a replay stays in the language the child played', async ({ browser }) => {
    const page = await open(browser, 'Rhyme Train', 'Play');
    await shot(page, 'rhyme');
    for (let i = 0; i < 8; i++) {
        await page.locator(`[data-word="${await page.locator('[data-asked]').getAttribute('data-asked')}"]`).click();
        await page.waitForTimeout(50);
    }
    await watch(page, 'Rhyme Train');
    await expect(number(page, 'Right')).toHaveText('8');
    await page.getByRole('link', { name: 'Back to the games' }).click();
    await page.getByRole('link', { name: 'Measure: Story Time' }).click();
    await start(page);
    await shot(page, 'story');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Now you tell it' }).click();
    await page.getByRole('group').getByRole('button').first().click();
    await page.getByRole('group').getByRole('button').nth(1).click();
    await accessible(page);
    await shot(page, 'tell');
    await page.getByRole('button', { name: 'Story finished' }).click();
    await watch(page, 'Story Time');
    await expect(number(page, 'Parts told')).toHaveText('2');
    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await page.getByRole('slider').press('End');
    await expect(page.locator('[inert] [lang=en]')).toBeVisible();
    await accessible(page);
});

test('garden: a hold grows a flower, by mouse and by keyboard', async ({ browser }) => {
    const page = await open(browser, 'Grow a Flower');
    const seed = page.getByRole('button', { name: 'Seed. Touch and hold' });
    await expect(seed).toHaveCSS('border-top-width', '4px'); // the page's plain button style must not win
    await seed.click(); // let go too early
    for (let i = 0; i < 5; i++) {
        await expect(seed).toHaveAttribute('data-seed', String(i));
        if (i < 2) {
            await seed.hover();
            await page.mouse.down();
        } else {
            if (i === 2) await seed.focus(); // focus must stay for the ones after it
            await page.keyboard.down('Enter');
        }
        await page.waitForTimeout(600);
        if (i === 1) await shot(page, 'garden');
        await expect(page.locator(`[data-seed="${i}"]`)).toHaveCount(0);
        if (i < 2) await page.mouse.up(); else await page.keyboard.up('Enter');
    }
    await watch(page, 'Grow a Flower');
    await expect(number(page, 'Flowers grown')).toHaveText('5');
    await expect(number(page, 'Let go too early')).toHaveText('1');
});

test('mirror: practice with the camera as a mirror, and it goes off afterwards', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Mirror');
    await page.context().grantPermissions(['camera']);
    await page.addInitScript(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async wanted => Object.assign(window, { stream: await real(wanted) }).stream;
    });
    await page.reload();
    await toGames(page);
    await expect(page.getByRole('link', { name: 'Measure: Face Mirror' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Play: Face Mirror' }).click();
    await start(page);
    await page.getByRole('button', { name: 'Show my face too' }).click();
    await expect(page.getByLabel('Your face')).toBeVisible();
    await accessible(page);
    await shot(page, 'mirror');
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Did someone help the child?')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { stream: MediaStream }).stream.getTracks().map(x => x.readyState))).toEqual(['ended']);
    await watch(page, 'Face Mirror');
    await expect(number(page, 'Faces tried')).toHaveText('3');
});

test('calm mode: stays on, hides lively games, and waits for a press before speaking', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Calm');
    await page.addInitScript(() => {
        const w = window as unknown as { spoken: number };
        w.spoken = 0;
        speechSynthesis.speak = () => { w.spoken++; };
    });
    await page.reload();
    await toGames(page);
    const spoken = () => page.evaluate(() => (window as unknown as { spoken: number }).spoken);
    await page.getByLabel(/Calm Mode/).check();
    await expect(page.getByRole('link', { name: 'Play: Bubble Pop' })).toBeHidden();
    await page.reload();
    await expect(page.getByLabel(/Calm Mode/)).toBeChecked();
    await accessible(page);
    await page.screenshot({ path: test.info().outputPath('calm.png'), fullPage: true });
    await page.getByRole('link', { name: 'Play: Listen and Find' }).click();
    await start(page);
    await expect(page.locator('[data-instruction]')).toBeAttached();
    await page.waitForTimeout(300);
    expect(await spoken()).toBe(0);
    await accessible(page);
    await page.getByRole('button', { name: 'Say it', exact: true }).click();
    await page.getByText('No sound? Read this aloud').click();
    for (let i = 0; i < 8; i++) {
        const thing = (await page.locator('[data-instruction]').innerText()).replace(/^Touch /, '').replace(/\.$/, '');
        await page.getByRole('button', { name: thing, exact: true }).press('Enter');
        await page.waitForTimeout(50);
    }
    await watch(page, 'Listen and Find');
    await expect(page.getByText('Calm Mode was on')).toBeVisible();
    await expect(number(page, 'Repeats asked for')).toHaveText('0');
});

test('after eight rounds in a day comes a break, and only a grown-up can allow more', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Tired');
    await addChild(page, 'Eager');
    const id = page.url().split('/').at(-1);
    const round = { gameKey: 'memory', mode: 'measure', endReason: 'finished', gameVersion: 1, level: 1, seed: 1, helped: null, device: {}, createdAt: new Date().toISOString(), startedAt: new Date().toISOString() };
    await page.route(`**/api/v2/children/${id}/games`, route => route.fulfill({ json: Array.from({ length: 8 }, (_, i) => ({ ...round, id: String(i) })) }));
    await page.goto(`/app/children/${id}/games/play/memory/play`);
    await expect(page.getByRole('heading', { name: 'Time for a break' })).toBeVisible();
    await accessible(page);
    await page.getByRole('button', { name: 'Grown-ups: play more today' }).click();
    const [a, b] = (await page.getByRole('dialog').locator('label').innerText()).match(/\d+/g)!.map(Number);
    await page.getByRole('dialog').getByRole('textbox').fill(String(a + b + 1));
    await page.getByRole('button', { name: 'Allow' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('textbox').fill(String(a + b));
    await page.getByRole('button', { name: 'Allow' }).click();
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});

test('chance may pick a nearby level, the replay says so, and the games shown are saved with the choice', async ({ browser }) => {
    const { page } = await newPerson(browser, 'Chance');
    await page.addInitScript(() => { Math.random = () => 0; }); // always by chance, and always the easier neighbour
    await page.reload();
    type Menu = { id: string; shown: string[]; moved: string[]; calm: boolean; chosen: string | null; chosenMode: string | null };
    const menus: Menu[] = [];
    page.on('response', async r => { if (r.url().endsWith('/game-menus')) { expect(r.status()).toBe(200); menus.push(r.request().postDataJSON()); } });
    await toGames(page);
    await expect.poll(() => menus.length).toBe(1);
    expect([menus[0].shown.length, menus[0].moved, menus[0].chosen]).toEqual([16, [], null]); // every game there is
    await page.getByRole('switch', { name: /Calm/ }).click();
    await expect.poll(() => menus.length).toBe(2);
    expect(menus[1].moved).toContain('bubbles');
    expect(menus[1].shown).not.toContain('bubbles');
    await page.getByRole('link', { name: 'Play: Day Builder' }).click();
    await expect.poll(() => menus.length).toBe(3);
    expect([menus[2].id, menus[2].chosen, menus[2].chosenMode]).toEqual([menus[1].id, 'day', 'play']);

    await start(page);
    for (const step of ['Wake up', 'School', 'Sleep']) await page.getByRole('button', { name: step }).click();
    await finish(page);
    await expect(page.getByText('Saved.')).toBeVisible();
    const sent = page.waitForRequest(r => r.url().endsWith('/games') && r.method() === 'POST');
    await page.getByRole('button', { name: 'Play again' }).click(); // the rule says 2, chance says 1
    await expect(page.getByRole('button', { name: 'Dinner' })).toHaveCount(0);
    for (const step of ['Wake up', 'School', 'Sleep']) await page.getByRole('button', { name: step }).click();
    await finish(page);
    const body = (await sent).postDataJSON();
    expect([body.level, body.ruleLevel, body.levelByChance]).toEqual([1, 2, true]);
    expect(body.levelProbability).toBeCloseTo(0.1 / 3);
    await page.getByRole('link', { name: 'Back to the games' }).click();
    const rounds = page.getByRole('link', { name: /Watch: Day Builder/ });
    await expect(rounds).toHaveCount(2); // the page first shows the list it already had
    await rounds.first().click();
    await expect(page.getByText('Tried a nearby level by chance instead of level 2')).toBeVisible();
    await accessible(page);
});
