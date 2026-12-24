import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Caller } from '../database/session.ts';

export type VerifyToken = (token: string) => Promise<Caller>;

/**
 * Checks login tokens from Supabase Auth with its public keys, so the server holds no signing secret.
 * `aal2` means the person also passed the second step.
 */
export function supabaseTokens(supabaseUrl: string, keys?: JWTVerifyGetKey): VerifyToken {
    const issuer = `${supabaseUrl.replace(/\/$/, '')}/auth/v1`;
    const getKey = keys ?? createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
    return async token => {
        const { payload } = await jwtVerify(token, getKey, {
            issuer, audience: 'authenticated', algorithms: ['ES256', 'RS256'], requiredClaims: ['sub', 'exp']
        });
        if (payload.role !== 'authenticated' || payload.is_anonymous === true) throw new Error('Not a personal sign-in');
        return { accountId: payload.sub!, aal: payload.aal === 'aal2' ? 'aal2' : 'aal1' };
    };
}
