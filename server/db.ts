import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Initialize SQLite database
const dbPath = path.join(process.cwd(), 'db.sqlite3');

const db = new Database(dbPath);

// Enable Foreign Key support in SQLite
db.pragma('foreign_keys = ON');

// Define tables
export function initDb() {
  // 1. Users Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL CHECK(length(username) >= 3 AND length(username) <= 20),
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      profile_picture_url TEXT,
      bio TEXT CHECK(length(bio) <= 256),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Posts Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL CHECK(length(content) >= 1 AND length(content) <= 500),
      image_url TEXT,
      video_url TEXT,
      is_reel INTEGER DEFAULT 0,
      reel_duration INTEGER,
      view_count INTEGER DEFAULT 0,
      like_count INTEGER DEFAULT 0,
      comment_count INTEGER DEFAULT 0,
      share_count INTEGER DEFAULT 0,
      engagement_score REAL DEFAULT 0.0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Alter posts table to add columns if they don't exist (robust for existing DBs)
  const columnsToAdd = [
    { name: 'video_url', type: 'TEXT' },
    { name: 'is_reel', type: 'INTEGER DEFAULT 0' },
    { name: 'reel_duration', type: 'INTEGER' },
    { name: 'view_count', type: 'INTEGER DEFAULT 0' },
    { name: 'share_count', type: 'INTEGER DEFAULT 0' },
    { name: 'engagement_score', type: 'REAL DEFAULT 0.0' }
  ];

  for (const col of columnsToAdd) {
    try {
      db.exec(`ALTER TABLE posts ADD COLUMN ${col.name} ${col.type};`);
    } catch (err) {
      // Column probably already exists, safe to ignore
    }
  }

  // New Tables for Discovery & Reels
  // 3. Post Tags (Hashtags) Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS post_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      tag_name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
  `);

  // 4. Trending Tags Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS trending_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag_name TEXT UNIQUE NOT NULL,
      usage_count INTEGER DEFAULT 0,
      last_24h_count INTEGER DEFAULT 0,
      trending_rank INTEGER,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 5. Views Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      view_duration INTEGER DEFAULT 0,
      viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
  `);

  // 6. Recommendations Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      recommendation_reason TEXT NOT NULL,
      confidence_score REAL DEFAULT 1.0,
      recommended_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
  `);

  // 3. Comments Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL CHECK(length(content) >= 1 AND length(content) <= 300),
      like_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // 4. Likes Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      post_id INTEGER,
      comment_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE,
      -- Constraint: (post_id XOR comment_id) - like either post OR comment, not both
      CHECK (
        (post_id IS NOT NULL AND comment_id IS NULL) OR
        (post_id IS NULL AND comment_id IS NOT NULL)
      )
    );
  `);

  // Indices to prevent duplicate likes and optimize lookup
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_likes_user_post 
    ON likes(user_id, post_id) 
    WHERE post_id IS NOT NULL;
  `);

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_likes_user_comment 
    ON likes(user_id, comment_id) 
    WHERE comment_id IS NOT NULL;
  `);

  // 5. Followers Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS followers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE,
      -- Constraint: follower_id != following_id - can't follow self
      CHECK (follower_id <> following_id),
      -- Constraint: unique follow relationship
      UNIQUE(follower_id, following_id)
    );
  `);

  // Speed up lookups using indexing
  db.exec(`CREATE INDEX IF NOT EXISTS idx_posts_user_id ON posts(user_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_comments_post_id ON comments(post_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_followers_follower ON followers(follower_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_followers_following ON followers(following_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_posts_engagement ON posts(engagement_score DESC, created_at DESC);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_post_tags_name ON post_tags(tag_name);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_post_tags_post ON post_tags(post_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_views_user ON views(user_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_views_post ON views(post_id);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_recommendations_user ON recommendations(user_id);`);

  console.log("Database initialized successfully.");
}

export default db;
