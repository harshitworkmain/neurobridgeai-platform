/** Whether a recording is clear enough to judge. Rough limits, so it only advises and never refuses. */
export type SoundProblem = 'quiet' | 'loud' | 'noisy' | null;

export function judge(samples: Float32Array, rate: number): SoundProblem {
    const size = Math.round(rate / 20); // pieces of 50 ms
    const levels: number[] = [];
    let clipped = 0;
    for (let i = 0; i + size <= samples.length; i += size) {
        let sum = 0;
        for (let j = i; j < i + size; j++) {
            sum += samples[j] ** 2;
            if (Math.abs(samples[j]) >= 0.99) clipped++;
        }
        levels.push(Math.sqrt(sum / size));
    }
    if (!levels.length) return 'quiet';
    levels.sort((a, b) => a - b);
    const loudest = levels.at(-1)!;
    if (loudest < 0.01) return 'quiet';
    if (clipped > samples.length / 200) return 'loud';
    // Speech has pauses. If even the quietest tenth is nearly as loud as the voice, something else is heard too.
    if (levels.length >= 20 && levels[Math.floor(levels.length / 10)] > loudest / 3) return 'noisy';
    return null;
}

export async function check(blob: Blob): Promise<SoundProblem> {
    try {
        const sound = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(await blob.arrayBuffer());
        return judge(sound.getChannelData(0), sound.sampleRate);
    } catch {
        return null; // this browser cannot look inside; the family can still listen
    }
}
