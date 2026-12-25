/**
 * Times the stretches where the "facing the camera" index stays nearly the same.
 * Uses the real clock, not an assumed frame rate, and always closes the stretch that
 * is still open when tracking stops. (Before, one long steady look was never counted
 * at all and looked like the worst possible result.)
 */
export function createSteadyTracker({ maxChange = 8, minSeconds = 0.5 } = {}) {
    let last = null;
    let startedAt = null;
    let lastAt = null;
    const durations = [];

    const close = () => {
        if (startedAt !== null) {
            const seconds = (lastAt - startedAt) / 1000;
            if (seconds >= minSeconds) durations.push(seconds);
        }
        last = null;
        startedAt = null;
        lastAt = null;
    };

    return {
        /** Add a reading. Call lost() instead when no face is visible. */
        add(value, timeMs) {
            if (last !== null && Math.abs(value - last) >= maxChange) close();
            if (startedAt === null) startedAt = timeMs;
            last = value;
            lastAt = timeMs;
        },
        lost: close,
        /** Average length in seconds, or null when nothing was measured. */
        finish() {
            close();
            return durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
        }
    };
}
