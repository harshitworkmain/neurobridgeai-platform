export type Language = 'en' | 'hi';
export const languageOf = (code: string): Language => code === 'hi' ? 'hi' : 'en';

/**
 * A voice for the language. Some browsers also list voices that send the text to their maker's server to be spoken. Those may read
 * the fixed words of a game when the device has no voice of its own, but never words that somebody typed about a child.
 */
export function voiceFor(language: string, typed: boolean) {
    const voices = (window.speechSynthesis?.getVoices() ?? []).filter(v => v.lang.toLowerCase().startsWith(language));
    return voices.find(v => v.localService) ?? (typed ? undefined : voices[0]);
}

/** Reads the fixed words of a game aloud. False when there is no voice, so an adult must read instead. */
export function speak(words: string, language: Language, onEnd?: () => void) {
    const speech = window.speechSynthesis;
    const voice = voiceFor(language, false);
    if (!voice) return false;
    speech.cancel();
    const line = new SpeechSynthesisUtterance(words);
    Object.assign(line, { voice, lang: voice.lang, rate: 0.85, onend: onEnd });
    speech.speak(line);
    return true;
}
export const hush = () => window.speechSynthesis?.cancel();
