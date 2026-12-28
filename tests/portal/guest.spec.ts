/** The whole app without an account, and the pages that came from the old demo. */
import { expect, test } from '../support/quiet.ts';
import { accessible } from './helpers.ts';

test('a guest looks around as a parent and as the therapist', async ({ page }) => {
    await page.goto('/screening'); // an address of the old demo
    await expect(page).toHaveURL(/\/app$/);
    await accessible(page);
    await page.getByRole('button', { name: 'Look around' }).click();
    await expect(page.getByText('You are looking around as a made-up parent')).toBeVisible();
    await page.locator('main a[href^="/app/children/"]:not([href*="/visits"]):not([href$="/new"])').first().click();
    await expect(page.getByText(/More answers raise a concern than last time: 3 now, 1 before/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The last 7 days' })).toBeVisible();
    await accessible(page);
    const child = page.url();

    await page.goto(`${child}/plan`); // a new load keeps the guest
    await expect(page.getByRole('heading', { name: 'Asks for help with words' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'End goal' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Add to the plan: Which one?' }).click();
    await expect(page.getByRole('heading', { name: 'Ideas for home: Making wishes known' })).toBeVisible();
    await expect(page.getByText('Added by the family')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to the plan: Which one?' })).toHaveCount(0);
    await accessible(page);

    await page.getByRole('link', { name: 'See the day in pictures' }).click();
    await expect(page.getByRole('heading', { name: 'The day', exact: true })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Which one?' })).toBeVisible();
    await accessible(page);

    await page.getByRole('button', { name: 'See as the therapist' }).click();
    await expect(page.getByText('You are looking around as a made-up therapist')).toBeVisible();
    await page.goto('/app');
    await expect(page.getByText('Look first: several answers raise a concern')).toBeVisible();
    await expect(page.getByText('Answers to sign off')).toBeVisible();
    await accessible(page);
    await page.goto('/app/account');
    await expect(page.getByText('Guests get no emails.')).toBeVisible();
    await accessible(page);
    await page.getByRole('button', { name: 'Leave' }).click();
    await expect(page.getByLabel('Email')).toBeVisible();
});

test('a guest whose time is up is told so', async ({ page }) => {
    await page.goto('/app');
    await page.getByRole('button', { name: 'Look around' }).click();
    await expect(page.getByText('You are looking around as a made-up parent')).toBeVisible();
    await page.route('**/api/guest/v2/**', route => route.fulfill({ status: 401, json: { error: 'Please start again' }, headers: { 'Access-Control-Allow-Origin': '*' } }));
    await page.reload();
    await expect(page.getByText('Your time to look around is over')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Look around' })).toBeVisible();
});
