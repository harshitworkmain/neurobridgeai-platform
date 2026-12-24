<div align="center">
  <h1>NeuroBridge AI</h1>
  <p><strong>A Full Remote Autism Care Ecosystem</strong></p>
  <p>A demo of support for families of children with developmental differences. Not a medical tool.</p>
</div>

![Landing Page](docs/assets/landing-page.png)

---

NeuroBridge AI has evolved from a screening tool into a **comprehensive Continuous Remote Care Ecosystem**. Designed for caregivers and clinicians, it combines real-time computer vision, interactive therapy games, and clinical intelligence tools into a cohesive web platform to assist in early ASD screening and therapy planning.

## 🌐 Live Deployments

- **Frontend Application:** [https://neurobridge-app.onrender.com](https://neurobridge-app.onrender.com)
- **Backend API:** [https://neurobridge-api.onrender.com](https://neurobridge-api.onrender.com)

*(Note: Initial load may take up to 50 seconds on the free tier of Render).*

---

## ✨ Key Features & Modules

### 🧠 1. Screening
Ten questions for a caregiver, with an optional camera experiment.
- **The result uses only the caregiver's answers.** Three or more concerning answers always give "See a clinician".
- **Not validated:** the questions were written for this demo and the cut-off is a cautious placeholder.
- **Camera measurements (experimental):** MediaPipe measures face visibility and direction. They are shown but never change the result.

![AI Screening](docs/assets/screening-model.png)

### 🎮 2. Therapy Games
Four short games to play together. They have not been tested as a treatment.
- **Memory Match:** Visual memory training with OpenMoji emoji cards, animations, and tiered difficulty.
- **Day Builder:** ADL (Activities of Daily Living) sequencing using drag-and-drop mechanics to build daily routines.
- **Emotion Mirror:** Practise facial expressions with the camera as a mirror. It gives no score.
- **Grow a Flower** (once Gaze Garden): Press and hold seeds until they bloom. It does not track gaze.
- **Past sessions:** Lists saved results. Move-by-move replay is not available yet.

![Games Hub](docs/assets/games.png)

### 📊 3. Clinician Intelligence & Analytics
A worklist showing which families' answers raised concerns.
- **Alerts:** Flags families whose answers advise seeing a clinician, or who report more concerns than before.
- **Therapy Goal Management:** Set, track, and update domain-based therapy goals.
- **Recharts-powered Dashboards:** Comprehensive line, area, bar, and radar charts.

![Dashboard Preview](docs/assets/dashboard.png)

![Clinician Worklist](docs/assets/clinician-login-worklist.png)

### 👥 4. Community Platform
A safe, supportive forum for caregivers to share experiences, ask questions, and build a network.
- **ML Content Moderation:** Integration with TensorFlow.js Toxicity model for automated moderation and profanity filtering.
- **"Ask a Clinician" Section:** Not staffed in this demo.
- **Community Features:** Pinned posts, bookmarks, likes, nested comments, and post reporting.

![Community Platform](docs/assets/community.png)

### 📹 5. Teleconsultation
Integrated video calls for remote consultations and therapy sessions.
- **WebRTC Video Calls:** Uses Socket.IO for signaling and an optional TURN server set in `.env`.
- **Appointment Management:** Weekly calendar grid views for easy scheduling.
- **Session Notes & Summaries:** Pre-visit clinical snapshots and post-session note keeping.

![Teleconsultation](docs/assets/teleconsult.png)

### 🔔 6. Engagement & Notifications
Proactive tools to keep caregivers and patients engaged.
- **Visual Schedule with Voice Readback:** Daily routines using the Web Speech API.
- **Automated Push Notifications:** Web Push and VAPID powered reminders for therapy and appointments.
- **Email Reports:** Weekly progress email digests using Nodemailer.
- **Automated Scheduler:** Cron jobs for daily reminders, notification cleanup, and streak tracking.

![Therapy Plan](docs/assets/therapy-plan.png)

---

## 🛠️ Architecture & Tech Stack

This project is built with a modern, decoupled architecture capable of seamless scaling:

| Layer           | Technologies                                                                 |
|-----------------|------------------------------------------------------------------------------|
| **Frontend**    | React 19, Vite 7, Tailwind CSS 4, Recharts, Phaser 3, Framer Motion         |
| **Backend**     | Node.js 22, Express 5, Socket.IO, Nodemailer, web-push                      |
| **Database**    | SQLite (via `better-sqlite3`) — *Designed to be PostgreSQL migration-ready* |
| **AI / ML**     | MediaPipe Face Mesh, TensorFlow.js Toxicity Model, Web Speech API           |
| **Testing**     | Playwright (E2E Suites)                                                     |

### Architectural Highlights
- **Sensory-Safe / Calm Mode:** Disables harsh animations, mutes gradients, and reduces cognitive load at the flip of a switch.
- **Age-Adaptive UI:** Automatically scales typography and spacing based on user age profiles.
- **API Versioning Prefix:** Future-proofed under `/api/v1` with a centralized API configuration utility.

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- [Node.js](https://nodejs.org/en/) 22.0.0 or higher
- npm 10.0.0 or higher

### Setup Instructions

1. **Clone the Repository**
   ```bash
   git clone https://github.com/harshitworkmain/Neurobridge.git
   cd Neurobridge
   git checkout neurobridge-v2
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp .env.example .env
   ```
   *(Set `CLINICIAN_ACCESS_CODE` to open the clinician view. Push notifications, email and TURN stay off until you add their settings).*

4. **Start the Backend Server (Port 3001)**
   ```bash
   node server/index.js
   ```

5. **Start the Frontend Application (Port 5173)**
   ```bash
   # Open a new terminal instance
   npm run dev
   ```

6. **View the Application**
   Open your browser and navigate to [http://localhost:5173](http://localhost:5173).

---

## ☁️ Hosting on Render

1. **Backend settings:** add `JWT_SECRET` and `CLINICIAN_ACCESS_CODE`. Add the VAPID and TURN settings from `.env.example` if you use them.
2. **Frontend page refresh:** in the static site's **Redirects/Rewrites** tab, add a **Rewrite** from `/*` to `/index.html`. Without it, opening or refreshing a page such as `/screening` gives a 404 ([Render docs](https://render.com/docs/redirects-rewrites)).
3. **Signed-in app:** above that rule, add **Rewrites** from `/app` and `/app/*` to `/app.html`. This page has a strict Content Security Policy, so set `SUPABASE_URL` and `VITE_API_URL` when building: it may talk only to those two addresses. In the **Headers** tab, add `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` for `/*`.

Run all tests with `npm test`. They need no database: the access tests start Postgres in memory.

## 🔐 The new database and API

The demo still uses SQLite. Its replacement is being built beside it:

- `server/database/schema.ts` holds the tables. `migrations/0001_access_rules.sql` holds the rules for who may see what. Postgres enforces them on every query.
- `server/api/routes.ts` lists every signed-in route under `/api/v2`. A new route must also work in `tests/api/routes.test.ts`, which calls each one as every role.
- `src/portal/` is the signed-in app for families and clinics, at `/app`. Its texts are in `en.ts` and `hi.ts`. The Hindi, the consent texts and the questions are drafts that experts must review.
- Community posts stay hidden until a moderator approves them. Choose a moderator with `npm run moderator:add -- THEIRCODE`; they must turn on two-step sign-in.
- The attention, learning and movement areas are drafts (`src/portal/pages/Areas.tsx`). A family can follow one only after its row in `condition_packs` is set to `active`, which needs a specialist's approval first.
- Voice recordings go to private file storage (`server/files.ts`), only while the family agrees, and are deleted after 180 days.
- A parent can delete a child's whole record. It closes at once and is removed after 14 days by a daily job (`server/database/cleanup.ts`), unless a guardian stops it. A new table with a `child_id` must be added to that job; a test fails until it is.
- `src/portal/games/` holds the games. Each one is worked out only from a seed, a level and a list of events, so a saved round can be replayed exactly. Raise a game's `version` when a change could alter a result.
- `npm run test:browser` tests that app in a real browser, with a pretend login service. Set `PLAYWRIGHT_CHANNEL=msedge` to use Edge.
- To try it by hand without the internet database, set `LOCAL_DATABASE=.local-db` in `.env`, then start the server and `npm run dev`.
- `npm run clinic:create -- "Name" CODE` makes a clinic and its first admin.
- A video visit goes straight between the two devices (`src/portal/call.ts`). The server only introduces them (`server/api/calls.ts`) and keeps that in memory, so run one server process.
- `server/jobs.ts` holds the work the server does by itself: deleting old sounds and records, and email reminders.
- `docs/openapi.json` describes the API. `npm run docs:api` makes it from the routes, and a test fails when it is out of date.
- [docs/safety/running.md](docs/safety/running.md) explains backups, monitoring, email, video relays and research exports. Beside it are the [risk file](docs/safety/risks.md) and the [plan for a data breach](docs/safety/breach-plan.md).
- `npm run db:generate` writes a migration after a table change, and `npm run db:migrate` applies new ones.

---

## 🛡️ License & Disclaimer

This project is part of academic research. All rights reserved.

> ⚠️ **Disclaimer:** This is a demo. Do not enter a real child's details. It is **not** a diagnostic instrument. All screening and assessment results are intended to assist caregivers and should be reviewed by a qualified healthcare professional.
