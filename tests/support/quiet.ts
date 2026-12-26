import { test as base, type Browser, type BrowserContext } from '@playwright/test';

export { expect } from '@playwright/test';
export type { Browser, Page } from '@playwright/test';

/** Start-up switch for every test browser: nothing it plays reaches the loudspeakers. */
export const MUTED = '--mute-audio';

/**
 * Runs in every test page before the app. Reading aloud uses the computer's own voice, which the switch above does not mute,
 * so the tests would talk out loud on the machine they run on. This stands in for the voice: it says nothing and then reports
 * that it has finished, as a real voice does.
 */
function silentVoice() {
    const speech = window.speechSynthesis;
    if (!speech || (speech as { silent?: boolean }).silent) return;
    let waiting: number[] = [];
    Object.assign(speech, {
        silent: true,
        speak(line: SpeechSynthesisUtterance) {
            waiting.push(window.setTimeout(() => line.dispatchEvent(new Event('start')), 0));
            waiting.push(window.setTimeout(() => line.dispatchEvent(new Event('end')), 300));
        },
        cancel() { waiting.forEach(clearTimeout); waiting = []; }
    });
}
const quiet = (context: BrowserContext) => context.addInitScript(silentVoice);

/** The test function for every browser test here. Pages are silent, also in windows a test opens itself. */
export const test = base.extend<object, { silentBrowser: void }>({
    silentBrowser: [async ({ browser }, use) => {
        const open = browser.newContext.bind(browser);
        browser.newContext = async (...options: Parameters<Browser['newContext']>) => {
            const context = await open(...options);
            await quiet(context);
            return context;
        };
        await use();
    }, { scope: 'worker', auto: true }],
    context: async ({ context }, use) => { await quiet(context); await use(context); }
});
