import { defineConfig, devices } from '@playwright/test';
import { MUTED } from './tests/support/quiet.ts';

/** Browser tests for the signed-in app, as it is built for the website, security rules included. They start everything they need: npm run test:browser */
const channel = process.env.PLAYWRIGHT_CHANNEL; // for example msedge, to use an installed browser
// PLAYWRIGHT_BROWSER_PATH names a Chromium program instead, for a machine that brings its own
export default defineConfig({
    testDir: './tests/portal',
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    // On GitHub each failure is also written on the page of the run, where it can be read without the log
    reporter: process.env.CI ? [['list'], ['github']] : 'list',
    workers: 4, // more of them can fill the memory of a laptop
    timeout: 120_000,
    expect: { timeout: 10_000 },
    use: { baseURL: 'http://127.0.0.1:5183', screenshot: 'only-on-failure', locale: 'en-IN', timezoneId: 'Asia/Kolkata', permissions: ['microphone', 'camera'],
        // A pretend camera, a pretend microphone that beeps, and no sound: the tests must not be heard on the machine they run on
        launchOptions: { args: [MUTED, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], executablePath: process.env.PLAYWRIGHT_BROWSER_PATH || undefined }
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
        { name: 'phone', use: { ...devices['Pixel 7'], channel } }
    ],
    webServer: [
        { command: 'node tests/portal/server.ts', url: 'http://127.0.0.1:3101/ready' },
        {
            command: 'npx vite build --outDir dist/browser-test --logLevel error && npx vite preview --outDir dist/browser-test --host 127.0.0.1 --port 5183 --strictPort', url: 'http://127.0.0.1:5183/app', timeout: 180_000,
            env: { SUPABASE_URL: 'http://127.0.0.1:3101', SUPABASE_PUBLISHABLE_KEY: 'test', VITE_API_URL: 'http://127.0.0.1:3101' }
        }
    ]
});
