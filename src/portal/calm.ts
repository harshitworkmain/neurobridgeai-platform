/**
 * Calm Mode, kept on this device: softer colours, no moving decoration, no voice that starts by itself,
 * and the lively games out of the way. It never changes the rules or timing of a game, and each round
 * records whether it was on.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'neurobridge-calm';
const listeners = new Set<() => void>();
export function isCalm() {
    const chosen = localStorage.getItem(KEY);
    // Someone who asked their whole device for less movement gets it here too, until they choose
    return chosen === null ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : chosen === 'on';
}
export const showCalm = () => document.documentElement.classList.toggle('calm', isCalm());

export function setCalm(on: boolean) {
    localStorage.setItem(KEY, on ? 'on' : 'off');
    showCalm();
    listeners.forEach(tell => tell());
}
export const useCalm = () => useSyncExternalStore(tell => { listeners.add(tell); return () => listeners.delete(tell); }, isCalm);
