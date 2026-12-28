import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { get, supabase, type Me } from './api.ts';
import { dropDrafts } from './draft.ts';
import { onGuest, useGuest } from './guest.ts';

type Value = { session: { user: { id: string } } | null; ready: boolean; recovering: boolean; endRecovery: () => void };
const SessionContext = createContext<Value>({ session: null, ready: false, recovering: false, endRecovery: () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [ready, setReady] = useState(false);
    const [recovering, setRecovering] = useState(false);
    const cache = useQueryClient();
    const guest = useGuest();
    // The same rule for the two sides a guest can look from
    useEffect(() => onGuest(() => { cache.clear(); dropDrafts(); }), [cache]);
    useEffect(() => {
        const { data } = supabase.auth.onAuthStateChange((event, next) => {
            // Nothing from one person's records may stay on screen for the next
            if (event === 'SIGNED_OUT') { cache.clear(); dropDrafts(); }
            if (event === 'PASSWORD_RECOVERY') setRecovering(true);
            setSession(next);
            setReady(true);
        });
        return () => data.subscription.unsubscribe();
    }, [cache]);
    const shown = guest ? { session: { user: { id: guest[guest.as].id } }, ready: true, recovering: false } : { session, ready, recovering };
    return <SessionContext value={{ ...shown, endRecovery: () => setRecovering(false) }}>{children}</SessionContext>;
}

export const useSession = () => useContext(SessionContext);

export function useMe() {
    const { session } = useSession();
    return useQuery({ queryKey: ['me', session?.user.id], queryFn: () => get<Me>('/me'), enabled: Boolean(session) });
}
