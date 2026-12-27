import { defineConfig, devices } from '@playwright/test';
import { MUTED } from './tests/support/quiet.ts';

/** Browser tests for the old public demo. Start `node server/index.js` and `npm run dev` first, then: npm run test:demo */
export default defineConfig({
    testDir: './tests/demo',
    fullyParallel: true,
    reporter: 'list',
    workers: 2,
    timeout: 30_000,
    // No sound: the tests must not be heard on the machine they run on
    use: { baseURL: 'http://localhost:5173', screenshot: 'only-on-failure', launchOptions: { args: [MUTED], executablePath: process.env.PLAYWRIGHT_BROWSER_PATH || undefined } },
    projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL } }]
});
