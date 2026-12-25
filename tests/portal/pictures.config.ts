import { fileURLToPath } from 'node:url';
import { devices } from '@playwright/test';
import portal from '../../playwright.portal.config.ts';

/** Takes the pictures for the documents again: npm run docs:pictures */
const root = fileURLToPath(new URL('../..', import.meta.url));
const channel = process.env.PLAYWRIGHT_CHANNEL;
export default {
    ...portal, testDir: '.', testMatch: 'pictures.ts',
    webServer: [portal.webServer!].flat().map(server => ({ ...server, cwd: root })),
    projects: [{ name: 'pictures', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 } }]
};
