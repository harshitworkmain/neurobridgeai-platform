export type Language = 'en' | 'hi';
export const languageOf = (code: string): Language => code === 'hi' ? 'hi' : 'en';

/** Reads aloud with the device's own voice. False when it has none, so an adult must read instead. */
export function speak(words: string, language: Language, onEnd?: () => void) {
    const speech = window.speechSynthesis;
    const voice = speech?.getVoices().find(v => v.lang.toLowerCase().startsWith(language));
    if (!voice) return false;
    speech.cancel();
    const line = new SpeechSynthesisUtterance(words);
    Object.assign(line, { voice, lang: voice.lang, rate: 0.85, onend: onEnd });
    speech.speak(line);
    return true;
}
export const hush = () => window.speechSynthesis?.cancel();
