import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, 'neurobridge.db');

const db = new Database(dbPath, { verbose: console.log });
db.pragma('journal_mode = WAL');

// Initialize Schema
function initDb() {
  // Users Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      age_string TEXT,
      parent_email TEXT,
      password_hash TEXT
    )
  `);

  // Screenings Table — Extended for structured metrics
  db.exec(`
    CREATE TABLE IF NOT EXISTS screenings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      overall_score REAL,
      risk_level TEXT,
      vision_score REAL,
      vision_probability REAL,
      eeg_score REAL,
      attention_metric REAL,
      motor_metric REAL,
      notes TEXT,
      -- V2 structured metrics columns
      session_duration REAL,
      face_presence REAL,
      engagement REAL,
      fixation_avg REAL,
      quality_score REAL,
      quality_label TEXT,
      is_reliable INTEGER DEFAULT 1,
      fusion_mode TEXT DEFAULT 'vision_only',
      behavioral_score REAL,
      component_scores_json TEXT,
      temporal_features_json TEXT,
      explanations_json TEXT,
      triage_level TEXT,
      triage_color TEXT,
      heatmap_image TEXT,
      attention_series_json TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Behavioral Questionnaire Responses Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS questionnaire_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      screening_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      responses_json TEXT,
      behavior_score REAL,
      risk_level TEXT,
      domain_severity_json TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(screening_id) REFERENCES screenings(id)
    )
  `);

  // Consent Audit Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS consent_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      consent_type TEXT,
      consent_given INTEGER,
      ip_address TEXT,
      user_agent TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // ============================================
  // CLINICIAN INTELLIGENCE TABLES (Phase 9)
  // ============================================

  // Patient Analytics — longitudinal trend tracking
  db.exec(`
    CREATE TABLE IF NOT EXISTS patient_analytics (
      user_id INTEGER PRIMARY KEY,
      total_sessions INTEGER DEFAULT 0,
      baseline_risk REAL DEFAULT 0,
      current_risk REAL DEFAULT 0,
      risk_trend_slope REAL DEFAULT 0,
      engagement_trend REAL DEFAULT 0,
      gaze_variance_trend REAL DEFAULT 0,
      improvement_rate REAL DEFAULT 0,
      regression_flag INTEGER DEFAULT 0,
      predicted_risk_30d REAL DEFAULT 0,
      stability_index REAL DEFAULT 0,
      last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Therapy Outcomes — effectiveness tracking per module
  db.exec(`
    CREATE TABLE IF NOT EXISTS therapy_outcomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      therapy_module TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      risk_change REAL DEFAULT 0,
      engagement_change REAL DEFAULT 0,
      status TEXT DEFAULT 'no_change',
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Clinician Performance — aggregate clinician metrics
  db.exec(`
    CREATE TABLE IF NOT EXISTS clinician_performance (
      clinician_id INTEGER PRIMARY KEY,
      patients_handled INTEGER DEFAULT 0,
      avg_risk_reduction REAL DEFAULT 0,
      avg_engagement_improvement REAL DEFAULT 0,
      regression_rate REAL DEFAULT 0,
      therapy_success_rate REAL DEFAULT 0,
      effectiveness_score REAL DEFAULT 0,
      last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // ============================================
  // PRODUCT WORKFLOW TABLES (Phases 1, 2, 6)
  // ============================================

  // Phase 1: Therapy Completion — daily caregiver task tracking
  db.exec(`
    CREATE TABLE IF NOT EXISTS therapy_completion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      task_id TEXT NOT NULL,
      task_name TEXT,
      date TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      duration_minutes INTEGER DEFAULT 0,
      UNIQUE(user_id, task_id, date),
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Phase 2: Alerts — clinician notification system
  db.exec(`
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      type TEXT NOT NULL,
      severity TEXT DEFAULT 'low',
      message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Phase 6: Reminders — engagement & retention tracking
  db.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      last_session_date TEXT,
      next_reminder_date TEXT,
      sent INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // ============================================
  // TELECONSULTATION TABLES (New Module)
  // ============================================

  // Appointments: scheduling system
  db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      clinician_id INTEGER NOT NULL,
      scheduled_at DATETIME NOT NULL,
      duration_minutes INTEGER DEFAULT 30,
      status TEXT DEFAULT 'scheduled',
      meeting_room_id TEXT,
      type TEXT DEFAULT 'consultation',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES users(id),
      FOREIGN KEY(clinician_id) REFERENCES users(id)
    )
  `);

  // Session notes linked to patient timeline
  db.exec(`
    CREATE TABLE IF NOT EXISTS session_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      clinician_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      content TEXT,
      follow_up_actions TEXT,
      linked_screening_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(appointment_id) REFERENCES appointments(id),
      FOREIGN KEY(clinician_id) REFERENCES users(id),
      FOREIGN KEY(patient_id) REFERENCES users(id)
    )
  `);

  // ============================================
  // THERAPY GAMES TABLES (New Module)
  // ============================================

  // Game definitions (static config)
  db.exec(`
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      target_skill TEXT,
      description TEXT,
      min_age INTEGER DEFAULT 3,
      max_age INTEGER DEFAULT 12,
      max_level INTEGER DEFAULT 5,
      is_active INTEGER DEFAULT 1
    )
  `);

  // Per-user game progress
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      game_id TEXT NOT NULL,
      current_level INTEGER DEFAULT 1,
      total_sessions INTEGER DEFAULT 0,
      best_accuracy REAL DEFAULT 0,
      avg_accuracy REAL DEFAULT 0,
      total_play_time_seconds INTEGER DEFAULT 0,
      last_played_at DATETIME,
      streak_days INTEGER DEFAULT 0,
      badges_json TEXT DEFAULT '[]',
      UNIQUE(user_id, game_id),
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(game_id) REFERENCES games(id)
    )
  `);

  // Individual game sessions (detailed logs)
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      game_id TEXT NOT NULL,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      duration_seconds REAL,
      level INTEGER,
      accuracy_score REAL,
      completion_rate REAL,
      avg_response_time_ms REAL,
      error_count INTEGER DEFAULT 0,
      hint_usage INTEGER DEFAULT 0,
      engagement_score REAL,
      difficulty_adjustment TEXT DEFAULT 'hold',
      gaze_metrics_json TEXT,
      raw_events_json TEXT,
      caregiver_notes_json TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(game_id) REFERENCES games(id)
    )
  `);

  // Adaptive recommendations
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      game_id TEXT NOT NULL,
      reason TEXT,
      priority INTEGER DEFAULT 5,
      source TEXT DEFAULT 'system',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      dismissed INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(game_id) REFERENCES games(id)
    )
  `);

  // ============================================
  // COMMUNITY PLATFORM TABLES (New Module)
  // ============================================

  // Topic categories
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      icon TEXT,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1
    )
  `);

  // Posts
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL,
      category_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      is_pinned INTEGER DEFAULT 0,
      is_verified INTEGER DEFAULT 0,
      verified_by INTEGER,
      like_count INTEGER DEFAULT 0,
      comment_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(author_id) REFERENCES users(id),
      FOREIGN KEY(category_id) REFERENCES community_categories(id)
    )
  `);

  // Comments (single-level threading)
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      parent_comment_id INTEGER,
      content TEXT NOT NULL,
      like_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(post_id) REFERENCES community_posts(id),
      FOREIGN KEY(author_id) REFERENCES users(id)
    )
  `);

  // Likes (polymorphic)
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, target_type, target_id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Content reports / abuse flags
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      reviewed_by INTEGER,
      reviewed_at DATETIME,
      action_taken TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(reporter_id) REFERENCES users(id)
    )
  `);

  // Community bookmarks
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, post_id),
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(post_id) REFERENCES community_posts(id)
    )
  `);

  // ============================================
  // UNIFIED NOTIFICATION CENTER
  // ============================================

  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      source_module TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      link TEXT,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // ============================================
  // USER PREFERENCES
  // ============================================

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY,
      sensory_mode INTEGER DEFAULT 0,
      dark_mode INTEGER DEFAULT 0,
      onboarding_completed INTEGER DEFAULT 0,
      preferences_json TEXT DEFAULT '{}',
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // ============================================
  // THERAPY GOALS
  // ============================================

  db.exec(`
    CREATE TABLE IF NOT EXISTS therapy_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      created_by INTEGER,
      title TEXT NOT NULL,
      description TEXT,
      domain TEXT DEFAULT 'general',
      target_metric TEXT,
      target_value REAL,
      current_value REAL DEFAULT 0,
      status TEXT DEFAULT 'active',
      priority TEXT DEFAULT 'medium',
      due_date TEXT,
      completed_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(created_by) REFERENCES users(id)
    )
  `);

  // ============================================
  // MIGRATIONS for existing databases
  // ============================================
  const migrations = [
    { column: 'vision_probability', type: 'REAL' },
    { column: 'session_duration', type: 'REAL' },
    { column: 'face_presence', type: 'REAL' },
    { column: 'engagement', type: 'REAL' },
    { column: 'fixation_avg', type: 'REAL' },
    { column: 'quality_score', type: 'REAL' },
    { column: 'quality_label', type: 'TEXT' },
    { column: 'is_reliable', type: 'INTEGER DEFAULT 1' },
    { column: 'fusion_mode', type: 'TEXT' },
    { column: 'behavioral_score', type: 'REAL' },
    { column: 'component_scores_json', type: 'TEXT' },
    { column: 'temporal_features_json', type: 'TEXT' },
    { column: 'explanations_json', type: 'TEXT' },
    { column: 'triage_level', type: 'TEXT' },
    { column: 'triage_color', type: 'TEXT' },
    { column: 'heatmap_image', type: 'TEXT' },
    { column: 'attention_series_json', type: 'TEXT' }
  ];

  // Migration for users table (Phase 8 + new role system)
  try {
    const userCols = db.prepare('PRAGMA table_info(users)').all();
    const existingUserCols = new Set(userCols.map(c => c.name));

    const userMigrations = [
      { column: 'password_hash', type: 'TEXT' },
      { column: 'role', type: "TEXT DEFAULT 'parent'" },
      { column: 'display_name', type: 'TEXT' },
      { column: 'account_status', type: "TEXT DEFAULT 'active'" }
    ];

    for (const { column, type } of userMigrations) {
      if (!existingUserCols.has(column)) {
        console.log(`Migrating DB: Adding ${column} to users...`);
        db.exec(`ALTER TABLE users ADD COLUMN ${column} ${type}`);
      }
    }
  } catch (e) {
    console.warn('User migration failed:', e.message);
  }

  try {
    const columns = db.prepare('PRAGMA table_info(screenings)').all();
    const existingCols = new Set(columns.map(c => c.name));

    for (const { column, type } of migrations) {
      if (!existingCols.has(column)) {
        console.log(`Migrating DB: Adding ${column}...`);
        db.exec(`ALTER TABLE screenings ADD COLUMN ${column} ${type}`);
      }
    }
  } catch (e) {
    console.warn('Migration check failed:', e.message);
  }

  // Older versions mixed unvalidated camera numbers into the score. Those scores must not
  // be compared with today's questionnaire results, so they are moved into the notes.
  db.exec(`
    UPDATE screenings
    SET notes = COALESCE(notes || ' | ', '') || 'old score: ' || overall_score || ', ' || COALESCE(risk_level, ''),
        overall_score = NULL, risk_level = 'Not assessed', triage_level = 'incomplete', triage_color = 'gray',
        explanations_json = NULL
    WHERE overall_score IS NOT NULL AND (fusion_mode IS NULL OR fusion_mode <> 'questionnaire')
  `);

  // Seed default user if not exists
  const stmt = db.prepare('SELECT count(*) as count FROM users');
  const result = stmt.get();
  if (result.count === 0) {
    console.log('Seeding default user...');
    db.prepare('INSERT INTO users (name, age_string, parent_email, role) VALUES (?, ?, ?, ?)')
      .run('Alex', '3 years, 2 months', 'parent@example.com', 'parent');
  }

  // ============================================
  // SEED DATA — Games & Community Categories
  // ============================================
  seedGames();
  seedCommunityCategories();
  seedCommunityPosts();
}

function seedGames() {
  // Also refreshes the wording and level count in databases made by older versions
  const insert = db.prepare(`
    INSERT INTO games (id, name, category, target_skill, description, min_age, max_age, max_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      target_skill = excluded.target_skill,
      description = excluded.description,
      max_level = excluded.max_level
  `);

  const games = [
    ['gaze_garden', 'Grow a Flower', 'attention', 'Steady touch & patience',
      'Press and hold each seed until it blooms.', 3, 10, 4],
    ['emotion_mirror', 'Emotion Mirror', 'emotion', 'Practising facial expressions',
      'See a feeling, then try to show it on your face. This game does not give a score.', 4, 12, 4],
    ['day_builder', 'Day Builder', 'daily_living', 'ADL skills & sequencing',
      'Put the daily activities in the right order. Build your perfect day!', 3, 8, 4],
    ['memory_match', 'Memory Match', 'memory', 'Visual memory & pattern recognition',
      'Find the matching pairs! Flip cards and remember where each picture is.', 3, 12, 4]
  ];

  const insertMany = db.transaction(() => {
    for (const g of games) {
      insert.run(...g);
    }
  });
  insertMany();
  db.exec('UPDATE game_progress SET current_level = 4 WHERE current_level > 4');
}

function seedCommunityCategories() {
  const catCount = db.prepare('SELECT count(*) as count FROM community_categories').get();
  if (catCount.count > 0) return;

  console.log('Seeding community categories...');
  const insert = db.prepare(`
    INSERT INTO community_categories (id, name, description, icon, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);

  const categories = [
    ['parenting_tips', 'Parenting Tips', 'Share strategies that work for your family', '💡', 1],
    ['therapy_wins', 'Therapy Wins', 'Celebrate progress, big or small', '🎉', 2],
    ['daily_challenges', 'Daily Challenges', 'Discuss everyday hurdles and solutions', '💪', 3],
    ['sensory_tools', 'Sensory Tools', 'Recommendations for sensory-friendly products and environments', '🎧', 4],
    ['school_tips', 'School & Education', 'IEP advice, school accommodations, and learning support', '📚', 5],
    ['teen_life', 'Teen & Adult Life', 'Topics for older children, teens and adults', '🌟', 6],
    ['research_corner', 'Research Corner', 'Share and discuss research, with a link to the source', '🔬', 7],
    ['ask_clinician', 'Ask a Clinician', 'Not staffed in this demo. Please ask your child\'s doctor.', '⚕️', 8]
  ];

  const insertMany = db.transaction(() => {
    for (const c of categories) {
      insert.run(...c);
    }
  });
  insertMany();
}

// Earlier versions seeded invented parent stories, a fictional clinician and an unsourced
// study as if they were real. Hide them in any database that still has them.
const INVENTED_POSTS = [
  '📌 How "Ask a Clinician" Works',
  'Morning routine visual schedule that changed our lives',
  'Grocery store strategies for sensory-sensitive kids',
  '🎉 First time my daughter said "I love you"',
  'Memory Match game streak — 5 days and counting!',
  'Meltdown at the park — what I learned',
  'Sleep struggles — what actually works?',
  'Our top 5 sensory tools under $20',
  'IEP meeting tips from a parent who\'s been through 12 of them',
  'New study: Early intervention outcomes at 5-year follow-up',
  'Is it normal for progress to "plateau" after initial gains?'
];

function seedCommunityPosts() {
  const hide = db.prepare("UPDATE community_posts SET status = 'removed' WHERE title = ? AND status <> 'removed'");
  for (const title of INVENTED_POSTS) hide.run(title);

  const postCount = db.prepare('SELECT count(*) as count FROM community_posts').get();
  if (postCount.count > 0) return;

  console.log('Seeding community posts...');

  // Ensure we have a system user for seed posts
  const systemUser = db.prepare('SELECT id FROM users WHERE name = ?').get('NeuroBridge Team');
  let systemUserId = systemUser?.id;
  if (!systemUserId) {
    const result = db.prepare('INSERT INTO users (name, age_string, parent_email, role, display_name) VALUES (?, ?, ?, ?, ?)').run(
      'NeuroBridge Team', '', 'team@neurobridge.ai', 'admin', 'NeuroBridge Team'
    );
    systemUserId = result.lastInsertRowid;
  }

  const insertPost = db.prepare(`
    INSERT INTO community_posts (author_id, category_id, title, content, is_pinned, is_verified, verified_by, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
  `);

  const seedPosts = [
    [systemUserId, 'parenting_tips', '📌 Welcome to NeuroBridge Community!',
      'This is a demo community. Nobody checks these posts, and no clinicians answer here.\n\n**Please:**\n- Be kind and respectful.\n- Do not share a child\'s name, photo, school or medical details.\n- Use the flag button on anything that feels unsafe.\n\nFor medical questions, talk to your child\'s doctor.', 1, 0, null],

    [systemUserId, 'parenting_tips', 'Example post: a picture schedule for mornings',
      'This is an example written by the NeuroBridge team, not a real family\'s story.\n\nSome families put pictures of the morning steps in order, such as wake up, get dressed, eat breakfast and pack the bag. The Day Builder game practises the same idea.\n\nWhat would you like to ask other families?', 0, 0, null]
  ];

  const insertMany = db.transaction(() => {
    for (const p of seedPosts) {
      insertPost.run(...p);
    }
  });
  insertMany();
  console.log(`Seeded ${seedPosts.length} community posts.`);
}

initDb();

export default db;

