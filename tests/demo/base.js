import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';
/** New visitors get a tour that covers the page, so it is closed whenever it appears. */
export const test = base.extend({
    page: async ({ page }, use) => {
        await page.addLocatorHandler(page.getByRole('button', { name: 'Skip tour' }), button => button.click());
        await use(page);
    }
});
