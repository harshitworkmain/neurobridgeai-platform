/** Short emails without any detail about a child, because email can be read along the way. */
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';

export type SendEmail = (to: string, subject: string, text: string) => Promise<unknown>;
/** The login service holds the addresses, not our tables. */
export type EmailOf = (accountId: string) => Promise<string | null>;

export const canEmail = () => Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM && process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

export function smtp(env = process.env): SendEmail {
    const secure = env.SMTP_SECURE === 'true';
    const transport = nodemailer.createTransport({
        host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure, requireTLS: !secure, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
    });
    return (to, subject, text) => transport.sendMail({ from: env.EMAIL_FROM, to, subject, text });
}

export function supabaseEmails(url: string, secretKey: string): EmailOf {
    const { auth } = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    return async id => {
        const { data, error } = await auth.admin.getUserById(id);
        if (error) throw error;
        return data.user.email ?? null;
    };
}
