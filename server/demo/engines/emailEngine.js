// ============================================
// EMAIL ENGINE — Automated Email Reports
// Uses Nodemailer to send weekly progress reports,
// appointment reminders, and custom notifications
// ============================================

import nodemailer from 'nodemailer';
import db, { sqlTime } from '../db.js';

// Email configuration (off until SMTP_HOST is set)
let transporter = null;
let emailReady = false;

/**
 * Initialize email transporter
 * Uses the configured SMTP server (Gmail, SendGrid, etc.). Without one, no email is sent.
 */
export async function initEmailTransporter() {
    try {
        if (process.env.SMTP_HOST) {
            // Production SMTP
            transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: parseInt(process.env.SMTP_PORT || '587'),
                secure: process.env.SMTP_SECURE === 'true',
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS
                }
            });
            console.log('📧 Email: Production SMTP configured');
        } else {
            // An outside test mailbox would get the names of children, so without a mail server nothing is sent
            console.log('📧 Email: off, because SMTP_HOST is not set');
            return;
        }

        emailReady = true;
    } catch (err) {
        console.warn('⚠️ Email initialization failed:', err.message);
        emailReady = false;
    }
}

/**
 * Send a generic email
 */
async function sendEmail({ to, subject, html, text }) {
    if (!emailReady || !transporter) {
        console.warn('Email not initialized — skipping send');
        return { sent: false, reason: 'not_initialized' };
    }

    try {
        const info = await transporter.sendMail({
            from: process.env.SMTP_FROM || '"NeuroBridge AI" <noreply@neurobridge.ai>',
            to,
            subject,
            html,
            text: text || subject
        });

        return { sent: true, messageId: info.messageId };
    } catch (err) {
        console.error('Email send failed:', err.message);
        return { sent: false, error: err.message };
    }
}

const escaped = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** What the weekly email says, or null for a family without an address. */
export function weeklyReport(userId) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user?.parent_email) return null;

    // Gather weekly data
    const oneWeekAgo = sqlTime(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const screenings = db.prepare(
        'SELECT COUNT(*) as count FROM screenings WHERE user_id = ? AND timestamp > ?'
    ).get(userId, oneWeekAgo);

    const gameSessions = db.prepare(
        'SELECT COUNT(*) as count, ROUND(AVG(accuracy_score) * 100) as avg_accuracy FROM game_sessions WHERE user_id = ? AND started_at > ?'
    ).get(userId, oneWeekAgo);

    const therapyTasks = db.prepare(
        `SELECT COUNT(*) as total, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed FROM therapy_completion WHERE user_id = ? AND date > ?`
    ).get(userId, oneWeekAgo.slice(0, 10));

    const communityPosts = db.prepare(
        'SELECT COUNT(*) as count FROM community_posts WHERE author_id = ? AND created_at > ?'
    ).get(userId, oneWeekAgo);

    const childName = user.display_name || user.name || 'your child';

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f7fa; margin: 0; padding: 20px; }
            .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 32px; text-align: center; }
            .header h1 { margin: 0; font-size: 24px; }
            .header p { margin: 8px 0 0; opacity: 0.9; }
            .metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 24px; }
            .metric { background: #f8f9ff; border-radius: 12px; padding: 20px; text-align: center; }
            .metric .number { font-size: 32px; font-weight: 700; color: #667eea; }
            .metric .label { font-size: 13px; color: #64748b; margin-top: 4px; }
            .section { padding: 0 24px 24px; }
            .section h2 { font-size: 18px; color: #1e293b; margin: 0 0 12px; }
            .progress-bar { background: #e2e8f0; border-radius: 8px; height: 12px; overflow: hidden; }
            .progress-fill { height: 100%; border-radius: 8px; background: linear-gradient(90deg, #667eea, #764ba2); transition: width 0.3s; }
            .footer { background: #f8f9ff; padding: 20px 24px; text-align: center; color: #94a3b8; font-size: 12px; }
            .cta { display: inline-block; background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; margin: 16px 0; font-weight: 600; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🧠 Weekly Progress Report</h1>
                <p>NeuroBridge AI — ${escaped(childName)}'s week in review</p>
            </div>

            <div class="metrics">
                <div class="metric">
                    <div class="number">${screenings?.count || 0}</div>
                    <div class="label">Screenings</div>
                </div>
                <div class="metric">
                    <div class="number">${gameSessions?.count || 0}</div>
                    <div class="label">Game Sessions</div>
                </div>
                <div class="metric">
                    <div class="number">${gameSessions?.avg_accuracy || 0}%</div>
                    <div class="label">Avg Accuracy</div>
                </div>
                <div class="metric">
                    <div class="number">${communityPosts?.count || 0}</div>
                    <div class="label">Community Posts</div>
                </div>
            </div>

            <div class="section">
                <h2>🎯 Therapy Completion</h2>
                <p style="color: #64748b;">${therapyTasks?.completed || 0} of ${therapyTasks?.total || 0} tasks completed this week</p>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${therapyTasks?.total ? Math.round((therapyTasks.completed / therapyTasks.total) * 100) : 0}%"></div>
                </div>
            </div>

            <div class="section" style="text-align: center;">
                <a href="${process.env.VITE_APP_URL || 'https://neurobridge-app.onrender.com'}" class="cta">
                    View Full Dashboard →
                </a>
            </div>

            <div class="footer">
                <p>This is an automated report from NeuroBridge AI.</p>
                <p>⚕️ NeuroBridge is not a substitute for professional medical advice.</p>
            </div>
        </div>
    </body>
    </html>
    `;

    return {
        to: user.parent_email,
        subject: `📊 ${childName}'s Weekly Progress — NeuroBridge AI`,
        html,
        text: `Weekly Progress Report for ${childName}: ${screenings?.count || 0} screenings, ${gameSessions?.count || 0} game sessions, ${therapyTasks?.completed || 0}/${therapyTasks?.total || 0} therapy tasks completed.`
    };
}

/** Generate and send weekly progress report email */
export async function sendWeeklyReport(userId) {
    const report = weeklyReport(userId);
    return report ? sendEmail(report) : { sent: false, reason: 'no_email' };
}

/**
 * Get email system status
 */
export function getEmailStatus() {
    return {
        ready: emailReady,
        mode: process.env.SMTP_HOST ? 'production' : 'off'
    };
}
