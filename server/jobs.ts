/** Work the server does by itself. Every job may run twice or on two servers at once without harm. */
import { sql } from 'drizzle-orm';
import { deleteOldRecordings, deleteRequestedRecords } from './database/cleanup.ts';
import type { Database } from './database/session.ts';
import { canEmail, smtp, supabaseEmails, type EmailOf, type SendEmail } from './email.ts';
import type { FileStore } from './files.ts';
import { scoreNew, type Scorer } from './models/score.ts';

const texts = {
    en: (when: string) => ['Reminder: a visit on Neurobridge', `You have a visit on ${when}.\n\nSign in to Neurobridge to see it.\n\nTo stop these emails, open your Account page.`],
    hi: (when: string) => ['याद दिलाना: Neurobridge पर एक मुलाक़ात', `आपकी मुलाक़ात ${when} को है।\n\nइसे देखने के लिए Neurobridge में साइन इन करें।\n\nये ईमेल बंद करने के लिए अपना खाता पेज खोलें।`]
};
type Due = { visit: string; person: string; startsAt: string; locale: 'en' | 'hi' };

/** One email to each person who asked for it, within the day before a visit. */
export async function sendVisitReminders(db: Database, emailOf: EmailOf, send: SendEmail) {
    const { rows } = await db.execute(sql`
        select v.id as visit, a.id as person, v.starts_at as "startsAt", a.locale
        from app.appointments v
        join app.children c on c.id = v.child_id and c.delete_requested_at is null and c.archived_at is null
        join app.accounts a on a.email_reminders and a.disabled_at is null and (
            exists (select 1 from app.guardians g where g.child_id = v.child_id and g.account_id = a.id and g.ended_at is null)
            or a.id = v.account_id)
        where v.cancelled_at is null and v.starts_at between now() + interval '1 hour' and now() + interval '24 hours'
            -- no reminder once the family ended the professional's access
            and exists (select 1 from app.care_links l where l.child_id = v.child_id and l.account_id = v.account_id and l.ended_at is null)
            and not exists (select 1 from app.visit_reminders r where r.appointment_id = v.id and r.account_id = a.id)`) as unknown as { rows: Due[] };
    let sent = 0;
    for (const { visit, person, startsAt, locale } of rows) {
        // Whoever writes the row sends the email, so two servers cannot both send it
        const claimed = await db.execute(sql`insert into app.visit_reminders (appointment_id, account_id) values (${visit}, ${person}) on conflict do nothing returning account_id`) as unknown as { rows: unknown[] };
        if (!claimed.rows.length) continue;
        try {
            const address = await emailOf(person);
            if (!address) continue;
            const when = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: process.env.TIME_ZONE || 'Asia/Kolkata', timeZoneName: 'short' }).format(new Date(startsAt));
            const [subject, text] = (texts[locale] ?? texts.en)(when);
            await send(address, subject, text);
            sent++;
        } catch (err) {
            // Give the claim back, so the next run tries again
            await db.execute(sql`delete from app.visit_reminders where appointment_id = ${visit} and account_id = ${person}`);
            console.error('Could not send a reminder:', (err as { code?: string }).code ?? (err as Error).name);
        }
    }
    return sent;
}

export function startJobs(db: Database, files: FileStore, scorer?: Scorer) {
    const every = (minutes: number, what: string, job: () => Promise<unknown>) => {
        let busy = false;
        const run = async () => {
            if (busy) return;
            busy = true;
            await job().catch(err => console.error(`Could not ${what}:`, err.message));
            busy = false;
        };
        void run();
        setInterval(run, minutes * 60_000).unref();
    };
    every(24 * 60, 'delete old recordings', () => deleteOldRecordings(db, files));
    every(24 * 60, 'delete a record', () => deleteRequestedRecords(db, files));
    // Catches what the quick run after each save missed, and reads everything again when a model file changes
    if (scorer) every(10, 'write model notes', () => scoreNew(db, files, scorer));
    if (canEmail()) {
        const [emailOf, send] = [supabaseEmails(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!), smtp()];
        every(15, 'send reminders', () => sendVisitReminders(db, emailOf, send));
    }
}
