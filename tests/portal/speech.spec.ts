import { expect, test } from '../support/quiet.ts';
import { accessible, addChild, codeOf, newPerson, secondStep } from './helpers.ts';

test('one full cycle: background, list, recording, review, and deleting the sound', async ({ browser }) => {
    const { page: parent } = await newPerson(browser, 'Parent');
    const { page: therapist } = await newPerson(browser, 'Therapist');
    const { page: admin } = await newPerson(browser, 'Owner');
    await fetch(`http://127.0.0.1:3101/test/clinic/${await codeOf(admin)}`, { method: 'POST' });
    await admin.reload();
    await secondStep(admin);
    await admin.getByRole('link', { name: 'Manage staff' }).click();
    const code = await codeOf(therapist);
    await admin.getByLabel('Code').fill(code);
    await admin.getByLabel('Role').selectOption('therapist');
    await admin.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(admin.getByRole('listitem').filter({ hasText: 'Therapist' })).toBeVisible();

    // The parent agrees, shares, and answers about hearing
    await addChild(parent, 'Speaker');
    await parent.getByRole('button', { name: 'Follow Speech and language' }).click();
    await parent.getByRole('link', { name: 'Review permissions' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Store' }).click();
    await parent.getByRole('button', { name: 'Yes, I agree: Record' }).click();
    await expect(parent.getByText('You said yes on')).toHaveCount(2);
    await parent.getByLabel('Code').first().fill(code);
    await parent.getByRole('button', { name: 'Find' }).click();
    await parent.getByRole('button', { name: 'Give Therapist access' }).click();
    await expect(parent.getByRole('button', { name: 'End access for Therapist' })).toBeVisible();
    await parent.getByRole('link', { name: 'Back to Speaker' }).click();
    await parent.getByRole('link', { name: 'Open speech therapy' }).click();
    await parent.getByLabel('Hearing test').selectOption('not_done');
    await parent.getByRole('button', { name: 'Save' }).click();
    await expect(parent.getByText('Hearing loss can look like a speech delay')).toBeVisible();
    await accessible(parent);

    // The therapist sets the list
    await therapist.reload();
    await secondStep(therapist);
    await therapist.getByRole('link', { name: /Speaker/ }).click();
    await therapist.getByRole('link', { name: 'Open speech therapy' }).click();
    await therapist.getByLabel('Name, such as').fill('K at the start');
    await therapist.getByLabel('Use').selectOption('practise');
    await therapist.getByLabel('Language').selectOption('en');
    await therapist.getByLabel('What to say').fill('cat\nkey');
    await therapist.getByRole('button', { name: 'Save' }).first().click();
    await expect(therapist.getByRole('heading', { name: 'K at the start' })).toBeVisible();
    await accessible(therapist);

    // The child practises
    await parent.reload();
    await parent.getByRole('link', { name: 'Start: K at the start' }).click();
    await accessible(parent);
    // The microphone is asked for without the browser's sound clean-up
    await parent.evaluate(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = ask => { Object.assign(window, { asked: ask }); return real(ask); };
    });
    await parent.getByRole('button', { name: 'Speak' }).click();
    await expect(parent.getByText('Recording…')).toBeVisible();
    expect(await parent.evaluate(() => (window as unknown as { asked: unknown }).asked)).toEqual({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await parent.screenshot({ path: test.info().outputPath('recording.png') });
    await parent.waitForTimeout(1200);
    await parent.getByRole('button', { name: 'Stop' }).click();
    await accessible(parent);
    await parent.getByRole('button', { name: 'Yes, said alone' }).click();
    await expect(parent.getByRole('heading', { name: 'key' })).toBeVisible();
    await parent.getByRole('button', { name: 'Skip' }).click();
    await expect(parent.getByText('The therapist can listen to these now.')).toBeVisible();

    // The therapist listens and marks
    await fetch('http://127.0.0.1:3101/test/score', { method: 'POST' });
    await therapist.reload();
    await expect(therapist.getByRole('heading', { name: 'To review (1)' })).toBeVisible();
    await expect(therapist.locator('[data-listen-first]')).toContainText('listening first to: K (cat).');
    await therapist.getByRole('button', { name: 'Listen: cat' }).click();
    // The saved sound really plays
    await expect.poll(() => therapist.locator('audio').evaluate((a: HTMLAudioElement) => a.readyState >= 2 && !a.error)).toBe(true);
    await therapist.getByLabel('Note for the family').fill('A clear k');
    await therapist.getByRole('button', { name: 'Right', exact: true }).click();
    await expect(therapist.getByText('1 of the last 1 marked right')).toBeVisible();
    await accessible(therapist);
    await therapist.screenshot({ path: test.info().outputPath('therapist.png'), fullPage: true });

    // The parent sees it and deletes the sound
    await parent.getByRole('link', { name: 'Back to speech' }).click();
    await parent.reload();
    await expect(parent.getByText('A clear k')).toBeVisible();
    await expect(parent.locator('[data-listen-first]')).toHaveCount(0);
    await parent.screenshot({ path: test.info().outputPath('speech.png'), fullPage: true });
    await parent.getByRole('button', { name: 'Delete: cat' }).click();
    await parent.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(parent.getByText('No recordings.')).toBeVisible();
});
