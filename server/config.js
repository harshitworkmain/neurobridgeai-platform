import crypto from 'crypto';

// Read a local .env file if there is one. Hosted servers set real variables instead.
try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== 'ENOENT') console.warn('Could not read .env:', err.message);
}

// No secret ever has a fallback in the code. Without JWT_SECRET, sign-ins simply
// stop working after a restart, because a new random secret is made each time.
export const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex');
if (!process.env.JWT_SECRET) {
    console.warn('JWT_SECRET is not set: using a temporary one. Everyone is signed out on restart.');
}

// The clinician view stays closed until this is set.
export const CLINICIAN_ACCESS_CODE = process.env.CLINICIAN_ACCESS_CODE || null;

export const VAPID = {
    publicKey: process.env.VAPID_PUBLIC_KEY || null,
    privateKey: process.env.VAPID_PRIVATE_KEY || null,
    subject: process.env.VAPID_SUBJECT || null
};

/** WebRTC servers for video calls. Without TURN, calls fail on some strict networks. */
export function getIceServers() {
    const servers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    const { TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL } = process.env;
    if (TURN_URLS && TURN_USERNAME && TURN_CREDENTIAL) {
        servers.push({
            urls: TURN_URLS.split(',').map(u => u.trim()).filter(Boolean),
            username: TURN_USERNAME,
            credential: TURN_CREDENTIAL
        });
    }
    return servers;
}
