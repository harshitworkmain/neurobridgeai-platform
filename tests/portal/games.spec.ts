import { expect, test, type Page } from '@playwright/test';
import { accessible, addChild, newPerson } from './helpers.ts';

async function toGames(page: Page) {
    await addChild(page, 'Player');
    await page.getByRole('link', { name: 'Review permissions' }).click();
    await page.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await page.getByRole('link', { name: 'Back to Player' }).click();
    await page.getByRole('link', { name: 'Choose a game' }).click();
}
const start = (page: Page) => page.getByRole('button', { name: 'Start' }).click();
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
    await expect(page.getByText('Finished')).toBeVisible();
    await expect(number(page, 'Bubbles popped')).toHaveText('3');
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
