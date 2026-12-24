/** A half-filled form survives a refresh or a lost connection. It is scrambled, and gone when the tab closes or the person signs out. */
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { seal, unseal } from './vault.ts';

const PREFIX = 'neurobridge-draft:';
export const dropDrafts = () => Object.keys(sessionStorage).filter(k => k.startsWith(PREFIX)).forEach(k => sessionStorage.removeItem(k));

/** Like useState. `ready` is false until an earlier draft was looked for. */
export function useDraft<T>(name: string, first: () => T) {
    const key = PREFIX + name;
    const [value, setValue] = useState(first);
    const [ready, setReady] = useState(false);
    const latest = useRef(0);
    useEffect(() => {
        let gone = false;
        void unseal<T>(sessionStorage.getItem(key)).then(kept => {
            if (gone) return;
            if (kept) setValue(kept);
            setReady(true);
        });
        return () => { gone = true; };
    }, [key]);
    useEffect(() => {
        if (!ready) return;
        const mine = ++latest.current;
        // Sealing takes a moment, so an older answer must not land on top of a newer one
        seal(value).then(sealed => { if (mine === latest.current) sessionStorage.setItem(key, sealed); }).catch(() => {});
    }, [key, value, ready]);
    const drop = () => { latest.current++; sessionStorage.removeItem(key); };
    return { value, set: setValue as Dispatch<SetStateAction<T>>, ready, drop };
}
