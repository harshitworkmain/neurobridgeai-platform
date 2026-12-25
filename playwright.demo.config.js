import { defineConfig, devices } from '@playwright/test';

/** Browser tests for the old public demo. Start `node server/index.js` and `npm run dev` first, then: npm run test:demo */
export default defineConfig({
    testDir: './tests/demo',
    fullyParallel: true,
    reporter: 'list',
    workers: 2,
    timeout: 30_000,
    use: { baseURL: 'http://localhost:5173', screenshot: 'only-on-failure' },
    projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL } }]
});
