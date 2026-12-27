import cron from 'node-cron';
import db, { sqlTime } from './db.js';

/** Jobs that run by the clock. Each is a plain function, so the tests can run it at any time. */
const DAY = 86_400_000;
const notify = (userId, type, source, title, message, link) =>
    db.prepare('INSERT INTO notifications (user_id, type, source_module, title, message, link) VALUES (?, ?, ?, ?, ?, ?)').run(userId, type, source, title, message, link);

/** Tells every family with an activity plan, which starts with a screening, that today's activities are ready. */
export function runDailyReminders() {
    for (const { user_id } of db.prepare('SELECT DISTINCT user_id FROM screenings').all()) {
        notify(user_id, 'therapy_reminder', 'therapy', '🌟 Good Morning!', 'Your therapy activities are ready!', '/therapy');
    }
}

/** Points every family that played or did an activity this week to its progress page. */
export function runWeeklyDigest() {
    const since = sqlTime(Date.now() - 7 * DAY);
    const active = db.prepare(`
        SELECT user_id FROM game_sessions WHERE started_at >= ?
        UNION SELECT user_id FROM therapy_completion WHERE status = 'completed' AND date >= ?
    `).all(since, since.slice(0, 10));
    for (const { user_id } of active) notify(user_id, 'weekly_digest', 'progress', '📊 Weekly Summary', 'Check out your weekly progress report!', '/progress');
}

/** A round adds to the streak when it is saved. Here it ends for games not played yesterday or today. */
export function resetOldStreaks() {
    db.prepare("UPDATE game_progress SET streak_days = 0 WHERE date(last_played_at) < date('now', '-1 day')").run();
}

function deleteOldNotifications() {
    db.prepare("DELETE FROM notifications WHERE read = 1 AND created_at < datetime('now', '-30 days')").run();
}

const JOBS = [['0 7 * * *', runDailyReminders], ['0 8 * * 0', runWeeklyDigest], ['0 0 * * *', deleteOldNotifications], ['59 23 * * *', resetOldStreaks]];

export function initScheduler() {
    for (const [when, job] of JOBS) {
        cron.schedule(when, () => {
            try { job(); } catch (error) { console.error(`[Scheduler] ${job.name}:`, error.message); }
        });
    }
}
