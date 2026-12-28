import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '../support/quiet.ts';

const PASSWORD = 'made-up-test-words';
let count = 0;
/** What the built app's own security rules stopped. Nothing should need stopping. */
const blocked: string[] = [];
test.afterEach(() => expect(blocked.splice(0)).toEqual([]));

export async function newPerson(browser: Browser, name: string) {
    // baseURL and device settings come from the project
    const page = await (await browser.newContext(test.info().project.use)).newPage();
    page.on('console', m => { if (/Content.Security.Policy/i.test(m.text())) blocked.push(m.text()); });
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
export async function signIn(page: Page, email: string, password = PASSWORD) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
export async function codeOf(page: Page) {
    await page.getByRole('link', { name: 'Account' }).click();
    const code = await page.locator('main .font-mono').innerText();
    await page.getByRole('link', { name: 'Neurobridge' }).click();
    return code;
}
export async function secondStep(page: Page) {
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByLabel('6-digit code')).toHaveCount(0); // or the next step could cut it short
}
export async function addChild(page: Page, name: string, born = '2022-05-17') {
    await page.getByRole('link', { name: 'Add a child' }).click();
    await page.getByLabel('Child’s first name').fill(name);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Date of birth').fill(born);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Mother').check();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Hindi').check();
    await page.getByRole('button', { name: 'Add child' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
/** From the list of answers back to the three parts, and on to the advice */
export async function seeResult(page: Page) {
    await page.getByRole('button', { name: 'Keep these answers' }).first().click();
    await page.getByRole('button', { name: 'See the result' }).click();
}
/** WCAG 2.2 AA rules that a program can check. People still have to check the rest. */
export async function accessible(page: Page) {
    // Wait for movement that ends by itself
    // Asked again and again, because the promise of a movement that was cut short may never settle
    const moving = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).map(a => (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty));
    // The kite holds no text and flies for 10 seconds, so nobody waits for it
    await expect.poll(async () => (await moving()).filter(name => name !== 'nb-drift')).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling').toBe(true);
}
