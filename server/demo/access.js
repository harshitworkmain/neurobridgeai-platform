import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { JWT_SECRET, CLINICIAN_ACCESS_CODE } from '../config.js';

const DEMO_USER_ID = 1; // the made-up child shown to visitors who are not signed in

export function isClinician(req) {
    return req.user?.role === 'clinician';
}

/** Blocks everyone except a signed-in clinician. */
export function requireClinician(req, res, next) {
    if (!isClinician(req)) return res.status(401).json({ error: 'Clinician sign-in required' });
    next();
}

/** For router.param('userId'): families see only their own record, clinicians see any. */
export function ownRecordOrClinician(req, res, next, value) {
    const ownId = req.user?.id ?? DEMO_USER_ID;
    if (isClinician(req) || String(ownId) === String(value)) return next();
    res.status(403).json({ error: 'You cannot open another family\'s record' });
}

/** Whose record a request writes to: the family's own unless a clinician names another. Null when that is not allowed. */
export function recordFor(req, asked) {
    const ownId = req.user?.id ?? DEMO_USER_ID;
    if (asked == null || String(asked) === String(ownId)) return ownId;
    return isClinician(req) ? Number(asked) : null;
}

export const clinicianLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please wait 15 minutes.' }
});

const digest = (text) => crypto.createHash('sha256').update(String(text)).digest();

/** Temporary shared-code sign-in until clinicians get their own accounts. */
export function clinicianLogin(req, res) {
    if (!CLINICIAN_ACCESS_CODE) {
        return res.status(503).json({ error: 'The clinician view is switched off on this server.' });
    }
    if (!crypto.timingSafeEqual(digest(req.body?.code ?? ''), digest(CLINICIAN_ACCESS_CODE))) {
        return res.status(401).json({ error: 'That code is not right.' });
    }
    res.json({ success: true, token: jwt.sign({ role: 'clinician' }, JWT_SECRET, { expiresIn: '8h' }) });
}
