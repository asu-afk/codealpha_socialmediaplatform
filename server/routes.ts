import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import db from './db.js';
import { authenticateToken, AuthenticatedRequest } from './middleware/auth.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'fallback-mini-social-secret';

// Helper: check password strength and email format
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Helper to extract hashtags from content
function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[a-zA-Z0-9_]+/g);
  if (!matches) return [];
  return [...new Set(matches.map(tag => tag.slice(1).toLowerCase()))];
}

// Helper to associate hashtags with a post
function associateHashtags(postId: number, hashtags: string[]) {
  if (hashtags.length === 0) return;
  const insertTagStmt = db.prepare('INSERT INTO post_tags (post_id, tag_name) VALUES (?, ?)');
  const checkTrendingStmt = db.prepare('SELECT id, usage_count, last_24h_count FROM trending_tags WHERE tag_name = ?');
  const insertTrendingStmt = db.prepare('INSERT INTO trending_tags (tag_name, usage_count, last_24h_count) VALUES (?, 1, 1)');
  const updateTrendingStmt = db.prepare('UPDATE trending_tags SET usage_count = usage_count + 1, last_24h_count = last_24h_count + 1, updated_at = CURRENT_TIMESTAMP WHERE tag_name = ?');

  for (const tag of hashtags) {
    try {
      insertTagStmt.run(postId, tag);
      const existing = checkTrendingStmt.get(tag) as any;
      if (existing) {
        updateTrendingStmt.run(tag);
      } else {
        insertTrendingStmt.run(tag);
      }
    } catch (err) {
      console.error('Error associating hashtag:', tag, err);
    }
  }
}

// Helper to update engagement score
function updatePostEngagementScore(postId: number) {
  try {
    const post = db.prepare('SELECT id, view_count, share_count FROM posts WHERE id = ?').get(postId) as any;
    if (!post) return;

    const likesCountResult = db.prepare('SELECT COUNT(*) as count FROM likes WHERE post_id = ?').get(postId) as any;
    const commentsCountResult = db.prepare('SELECT COUNT(*) as count FROM comments WHERE post_id = ?').get(postId) as any;

    const likes = likesCountResult ? likesCountResult.count : 0;
    const comments = commentsCountResult ? commentsCountResult.count : 0;
    const shares = post.share_count || 0;
    const views = post.view_count || 0;

    const engagementScore = (likes * 0.4) + (comments * 0.3) + (shares * 0.2) + (views * 0.1);

    db.prepare('UPDATE posts SET like_count = ?, comment_count = ?, engagement_score = ? WHERE id = ?')
      .run(likes, comments, engagementScore, postId);
  } catch (err) {
    console.error('Error updating engagement score:', err);
  }
}

// -----------------------------------------------------------------------------
// 1. Authentication Routes
// -----------------------------------------------------------------------------

// POST /api/auth/register - Register new user
router.post('/auth/register', (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      res.status(400).json({ error: 'Username, email, and password are required.' });
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedUsername.length < 3 || trimmedUsername.length > 20) {
      res.status(400).json({ error: 'Username must be between 3 and 20 characters.' });
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      res.status(400).json({ error: 'Invalid email format.' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    // Check if user already exists
    const existingUser = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(trimmedUsername, trimmedEmail) as any;
    if (existingUser) {
      res.status(409).json({ error: 'Username or email already registered.' });
      return;
    }

    // Hash password
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    // Default profile picture using UI-Avatars service
    const defaultPfp = `https://ui-avatars.com/api/?name=${encodeURIComponent(trimmedUsername)}&background=007AFF&color=fff`;

    // Insert user
    const insertStmt = db.prepare(`
      INSERT INTO users (username, email, password_hash, profile_picture_url, bio)
      VALUES (?, ?, ?, ?, ?)
    `);
    const result = insertStmt.run(trimmedUsername, trimmedEmail, passwordHash, defaultPfp, 'Hello! I am new here.');
    const newUserId = result.lastInsertRowid;

    // Create Token
    const token = jwt.sign(
      { id: newUserId, username: trimmedUsername, email: trimmedEmail },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully!',
      token,
      user: {
        id: Number(newUserId),
        username: trimmedUsername,
        email: trimmedEmail,
        profile_picture_url: defaultPfp,
        bio: 'Hello! I am new here.'
      }
    });
  } catch (error: any) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: 'Internal server error during registration.' });
  }
});

// POST /api/auth/login - Login and receive JWT
router.post('/auth/login', (req, res) => {
  try {
    const { loginIdentifier, password } = req.body; // Can be email or username

    if (!loginIdentifier || !password) {
      res.status(400).json({ error: 'Email/Username and password are required.' });
      return;
    }

    const identifier = loginIdentifier.trim();

    // Find user
    const user = db.prepare('SELECT * FROM users WHERE email = ? OR username = ?').get(identifier, identifier) as any;
    if (!user) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    // Check password
    const isMatch = bcrypt.compareSync(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    // Issue token
    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        profile_picture_url: user.profile_picture_url,
        bio: user.bio
      }
    });
  } catch (error: any) {
    console.error('Login Error:', error);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// POST /api/auth/logout - Logout (Confirm token clear)
router.post('/auth/logout', (req, res) => {
  res.json({ message: 'Logged out successfully. Please discard the token on the client.' });
});


// -----------------------------------------------------------------------------
// 2. User Management Routes
// -----------------------------------------------------------------------------

// GET /api/users/:id - Get user profile + stats
router.get('/users/:id', (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (isNaN(userId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    const user = db.prepare('SELECT id, username, email, profile_picture_url, bio, created_at FROM users WHERE id = ?').get(userId) as any;
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Calculate Stats
    const postCount = (db.prepare('SELECT COUNT(*) as count FROM posts WHERE user_id = ?').get(userId) as any).count;
    const followerCount = (db.prepare('SELECT COUNT(*) as count FROM followers WHERE following_id = ?').get(userId) as any).count;
    const followingCount = (db.prepare('SELECT COUNT(*) as count FROM followers WHERE follower_id = ?').get(userId) as any).count;

    res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      profile_picture_url: user.profile_picture_url,
      bio: user.bio,
      created_at: user.created_at,
      stats: {
        posts: postCount,
        followers: followerCount,
        following: followingCount
      }
    });
  } catch (error: any) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// PUT /api/users/:id - Update profile (bio, profile picture)
router.put('/users/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const userId = Number(req.params.id);
    if (isNaN(userId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    if (req.user?.id !== userId) {
      res.status(403).json({ error: 'Forbidden. You can only update your own profile.' });
      return;
    }

    const { bio, profile_picture_url } = req.body;

    if (bio !== undefined && bio.length > 256) {
      res.status(400).json({ error: 'Bio must be at most 256 characters.' });
      return;
    }

    const existingUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!existingUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const newBio = bio !== undefined ? bio.trim() : existingUser.bio;
    const newPfp = profile_picture_url !== undefined ? profile_picture_url.trim() : existingUser.profile_picture_url;

    db.prepare(`
      UPDATE users 
      SET bio = ?, profile_picture_url = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(newBio, newPfp, userId);

    res.json({
      message: 'Profile updated successfully!',
      user: {
        id: userId,
        username: existingUser.username,
        email: existingUser.email,
        bio: newBio,
        profile_picture_url: newPfp
      }
    });
  } catch (error: any) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/users/:id/posts - Get user's posts (paginated)
router.get('/users/:id/posts', (req, res) => {
  try {
    const userId = Number(req.params.id);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = 10;
    const offset = (page - 1) * limit;

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const posts = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
             CASE WHEN ? IS NOT NULL AND EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `).all(loggedInUserId, loggedInUserId, userId, limit, offset) as any[];

    res.json(posts);
  } catch (error: any) {
    console.error('Error fetching user posts:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/users/:id/followers - Get followers list
router.get('/users/:id/followers', (req, res) => {
  try {
    const userId = Number(req.params.id);
    const followers = db.prepare(`
      SELECT u.id, u.username, u.profile_picture_url, u.bio
      FROM followers f
      JOIN users u ON f.follower_id = u.id
      WHERE f.following_id = ?
    `).all(userId) as any[];

    res.json(followers);
  } catch (error: any) {
    console.error('Error fetching followers:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/users/:id/following - Get following list
router.get('/users/:id/following', (req, res) => {
  try {
    const userId = Number(req.params.id);
    const following = db.prepare(`
      SELECT u.id, u.username, u.profile_picture_url, u.bio
      FROM followers f
      JOIN users u ON f.following_id = u.id
      WHERE f.follower_id = ?
    `).all(userId) as any[];

    res.json(following);
  } catch (error: any) {
    console.error('Error fetching following:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});


// -----------------------------------------------------------------------------
// 3. Posts Routes
// -----------------------------------------------------------------------------

// POST /api/posts - Create post
router.post('/posts', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const { content, image_url } = req.body;
    const userId = req.user?.id;

    if (!content || content.trim().length === 0) {
      res.status(400).json({ error: 'Post content cannot be empty.' });
      return;
    }

    if (content.length > 500) {
      res.status(400).json({ error: 'Post content exceeds 500 characters.' });
      return;
    }

    const result = db.prepare(`
      INSERT INTO posts (user_id, content, image_url)
      VALUES (?, ?, ?)
    `).run(userId, content.trim(), image_url ? image_url.trim() : null);

    const newPostId = Number(result.lastInsertRowid);
    const hashtags = extractHashtags(content);
    associateHashtags(newPostId, hashtags);
    updatePostEngagementScore(newPostId);

    const post = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url, p.like_count, p.comment_count, 0 as has_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `).get(newPostId) as any;

    res.status(201).json(post);
  } catch (error: any) {
    console.error('Error creating post:', error);
    res.status(500).json({ error: 'Failed to create post.' });
  }
});

// GET /api/posts - Feed (posts from followed users + own, paginated)
router.get('/posts', (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = 10;
    const offset = (page - 1) * limit;

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    let posts: any[] = [];

    if (loggedInUserId) {
      // Feed query: followed users + own posts
      posts = db.prepare(`
        SELECT p.*, u.username, u.profile_picture_url,
               (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
               CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.user_id = ? OR p.user_id IN (SELECT following_id FROM followers WHERE follower_id = ?)
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?
      `).all(loggedInUserId, loggedInUserId, loggedInUserId, limit, offset) as any[];

      // If feed is empty, let's gracefully fall back to Discover Feed (all posts)
      if (posts.length === 0 && page === 1) {
        posts = db.prepare(`
          SELECT p.*, u.username, u.profile_picture_url,
                 (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                 (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
                 CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
          FROM posts p
          JOIN users u ON p.user_id = u.id
          ORDER BY p.created_at DESC
          LIMIT ? OFFSET ?
        `).all(loggedInUserId, limit, offset) as any[];
      }
    } else {
      // Public / Guest feed: get all posts
      posts = db.prepare(`
        SELECT p.*, u.username, u.profile_picture_url,
               (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
               0 as has_liked
        FROM posts p
        JOIN users u ON p.user_id = u.id
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?
      `).all(limit, offset) as any[];
    }

    res.json(posts);
  } catch (error: any) {
    console.error('Error fetching feed posts:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/posts/user/:userId - Get all posts by a specific user (fallback/convenience)
router.get('/posts/user/:userId', (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const posts = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
    `).all(userId) as any[];
    res.json(posts);
  } catch (error: any) {
    console.error('Error fetching user posts:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// GET /api/posts/:id - Get single post with author details & like indicators
router.get('/posts/:id', (req, res) => {
  try {
    const postId = Number(req.params.id);
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const post = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
             CASE WHEN ? IS NOT NULL AND EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `).get(loggedInUserId, loggedInUserId, postId) as any;

    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    res.json(post);
  } catch (error: any) {
    console.error('Error fetching post:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// PUT /api/posts/:id - Edit post (only by author)
router.put('/posts/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const userId = req.user?.id;
    const { content, image_url } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({ error: 'Post content cannot be empty.' });
      return;
    }

    if (content.length > 500) {
      res.status(400).json({ error: 'Post content exceeds 500 characters.' });
      return;
    }

    // Check ownership
    const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(postId) as any;
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    if (post.user_id !== userId) {
      res.status(403).json({ error: 'Forbidden. You are not the author of this post.' });
      return;
    }

    db.prepare(`
      UPDATE posts 
      SET content = ?, image_url = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(content.trim(), image_url ? image_url.trim() : null, postId);

    const updatedPost = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `).get(userId, postId) as any;

    res.json(updatedPost);
  } catch (error: any) {
    console.error('Error updating post:', error);
    res.status(500).json({ error: 'Failed to update post.' });
  }
});

// DELETE /api/posts/:id - Delete post (only by author)
router.delete('/posts/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const userId = req.user?.id;

    const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(postId) as any;
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    if (post.user_id !== userId) {
      res.status(403).json({ error: 'Forbidden. You are not authorized to delete this post.' });
      return;
    }

    db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
    res.json({ message: 'Post deleted successfully.', id: postId });
  } catch (error: any) {
    console.error('Error deleting post:', error);
    res.status(500).json({ error: 'Failed to delete post.' });
  }
});


// -----------------------------------------------------------------------------
// 4. Comments Routes
// -----------------------------------------------------------------------------

// POST /api/posts/:postId/comments - Add comment
router.post('/posts/:postId/comments', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.postId);
    const userId = req.user?.id;
    const { content } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({ error: 'Comment content cannot be empty.' });
      return;
    }

    if (content.length > 300) {
      res.status(400).json({ error: 'Comment content exceeds 300 characters.' });
      return;
    }

    const postExists = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!postExists) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const result = db.prepare(`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (?, ?, ?)
    `).run(postId, userId, content.trim());

    updatePostEngagementScore(postId);

    const newComment = db.prepare(`
      SELECT c.*, u.username, u.profile_picture_url, 0 as like_count, 0 as has_liked
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `).get(result.lastInsertRowid) as any;

    res.status(201).json(newComment);
  } catch (error: any) {
    console.error('Error adding comment:', error);
    res.status(500).json({ error: 'Failed to add comment.' });
  }
});

// GET /api/posts/:postId/comments - Get comments on post (paginated)
router.get('/posts/:postId/comments', (req, res) => {
  try {
    const postId = Number(req.params.postId);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = 15;
    const offset = (page - 1) * limit;

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const comments = db.prepare(`
      SELECT c.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.comment_id = c.id) as like_count,
             CASE WHEN ? IS NOT NULL AND EXISTS(SELECT 1 FROM likes l WHERE l.comment_id = c.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
      LIMIT ? OFFSET ?
    `).all(loggedInUserId, loggedInUserId, postId, limit, offset) as any[];

    res.json(comments);
  } catch (error: any) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// PUT /api/comments/:id - Edit comment (only by author)
router.put('/comments/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const commentId = Number(req.params.id);
    const userId = req.user?.id;
    const { content } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({ error: 'Comment content cannot be empty.' });
      return;
    }

    if (content.length > 300) {
      res.status(400).json({ error: 'Comment content exceeds 300 characters.' });
      return;
    }

    const comment = db.prepare('SELECT user_id FROM comments WHERE id = ?').get(commentId) as any;
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }

    if (comment.user_id !== userId) {
      res.status(403).json({ error: 'Forbidden. You are not authorized to edit this comment.' });
      return;
    }

    db.prepare('UPDATE comments SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(content.trim(), commentId);

    const updatedComment = db.prepare(`
      SELECT c.*, u.username, u.profile_picture_url,
             (SELECT COUNT(*) FROM likes l WHERE l.comment_id = c.id) as like_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.comment_id = c.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `).get(userId, commentId) as any;

    res.json(updatedComment);
  } catch (error: any) {
    console.error('Error editing comment:', error);
    res.status(500).json({ error: 'Failed to update comment.' });
  }
});

// DELETE /api/comments/:id - Delete comment (only by author)
router.delete('/comments/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const commentId = Number(req.params.id);
    const userId = req.user?.id;

    const comment = db.prepare('SELECT user_id, post_id FROM comments WHERE id = ?').get(commentId) as any;
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }

    if (comment.user_id !== userId) {
      res.status(403).json({ error: 'Forbidden. You are not authorized to delete this comment.' });
      return;
    }

    db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
    updatePostEngagementScore(comment.post_id);
    res.json({ message: 'Comment deleted successfully.', id: commentId, post_id: comment.post_id });
  } catch (error: any) {
    console.error('Error deleting comment:', error);
    res.status(500).json({ error: 'Failed to delete comment.' });
  }
});


// -----------------------------------------------------------------------------
// 5. Likes System Routes (Toggles)
// -----------------------------------------------------------------------------

// POST /api/posts/:postId/like - Like/unlike post (toggle)
router.post('/posts/:postId/like', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.postId);
    const userId = req.user?.id;

    // Check if post exists
    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    // Check if already liked
    const existingLike = db.prepare('SELECT id FROM likes WHERE user_id = ? AND post_id = ?').get(userId, postId) as any;

    if (existingLike) {
      // Unlike: Delete from likes
      db.prepare('DELETE FROM likes WHERE id = ?').run(existingLike.id);
      
      updatePostEngagementScore(postId);
      const postUpdated = db.prepare('SELECT like_count FROM posts WHERE id = ?').get(postId) as any;

      res.json({ liked: false, like_count: postUpdated.like_count });
    } else {
      // Like: Insert into likes
      db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)').run(userId, postId);

      updatePostEngagementScore(postId);
      const postUpdated = db.prepare('SELECT like_count FROM posts WHERE id = ?').get(postId) as any;

      res.json({ liked: true, like_count: postUpdated.like_count });
    }
  } catch (error: any) {
    console.error('Error toggling post like:', error);
    res.status(500).json({ error: 'Failed to toggle like on post.' });
  }
});

// POST /api/comments/:commentId/like - Like/unlike comment (toggle)
router.post('/comments/:commentId/like', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const userId = req.user?.id;

    // Check if comment exists
    const comment = db.prepare('SELECT id FROM comments WHERE id = ?').get(commentId);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }

    // Check if already liked
    const existingLike = db.prepare('SELECT id FROM likes WHERE user_id = ? AND comment_id = ?').get(userId, commentId) as any;

    if (existingLike) {
      // Unlike
      db.prepare('DELETE FROM likes WHERE id = ?').run(existingLike.id);
      
      const likeCount = (db.prepare('SELECT COUNT(*) as count FROM likes WHERE comment_id = ?').get(commentId) as any).count;
      db.prepare('UPDATE comments SET like_count = ? WHERE id = ?').run(likeCount, commentId);

      res.json({ liked: false, like_count: likeCount });
    } else {
      // Like
      db.prepare('INSERT INTO likes (user_id, comment_id) VALUES (?, ?)').run(userId, commentId);

      const likeCount = (db.prepare('SELECT COUNT(*) as count FROM likes WHERE comment_id = ?').get(commentId) as any).count;
      db.prepare('UPDATE comments SET like_count = ? WHERE id = ?').run(likeCount, commentId);

      res.json({ liked: true, like_count: likeCount });
    }
  } catch (error: any) {
    console.error('Error toggling comment like:', error);
    res.status(500).json({ error: 'Failed to toggle like on comment.' });
  }
});

// GET /api/posts/:postId/likes - Get users who liked post
router.get('/posts/:postId/likes', (req, res) => {
  try {
    const postId = Number(req.params.postId);
    const users = db.prepare(`
      SELECT u.id, u.username, u.profile_picture_url
      FROM likes l
      JOIN users u ON l.user_id = u.id
      WHERE l.post_id = ?
    `).all(postId) as any[];

    res.json(users);
  } catch (error: any) {
    console.error('Error fetching post likes:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});


// -----------------------------------------------------------------------------
// 6. Follow System Routes
// -----------------------------------------------------------------------------

// POST /api/users/:id/follow - Follow/unfollow user (toggle)
router.post('/users/:id/follow', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const followingId = Number(req.params.id);
    const followerId = req.user?.id;

    if (followerId === followingId) {
      res.status(400).json({ error: "You cannot follow yourself." });
      return;
    }

    // Check if target user exists
    const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(followingId);
    if (!targetUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Check if relationship already exists
    const existingFollow = db.prepare(`
      SELECT id FROM followers WHERE follower_id = ? AND following_id = ?
    `).get(followerId, followingId) as any;

    if (existingFollow) {
      // Unfollow
      db.prepare('DELETE FROM followers WHERE id = ?').run(existingFollow.id);
      res.json({ following: false });
    } else {
      // Follow
      db.prepare(`
        INSERT INTO followers (follower_id, following_id) VALUES (?, ?)
      `).run(followerId, followingId);
      res.json({ following: true });
    }
  } catch (error: any) {
    console.error('Error toggling follow:', error);
    res.status(500).json({ error: 'Failed to toggle follow status.' });
  }
});

// GET /api/users/:id/is-following - Check if logged-in user follows this user
router.get('/users/:id/is-following', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const followingId = Number(req.params.id);
    const followerId = req.user?.id;

    const relationship = db.prepare(`
      SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?
    `).get(followerId, followingId);

    res.json({ is_following: !!relationship });
  } catch (error: any) {
    console.error('Error checking follow state:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});


// -----------------------------------------------------------------------------
// 7. Base64 File Upload Route
// -----------------------------------------------------------------------------
router.post('/upload', authenticateToken, (req, res) => {
  try {
    const { filename, mimeType, base64Content } = req.body;
    if (!filename || !base64Content) {
      res.status(400).json({ error: 'Filename and base64 content are required' });
      return;
    }

    // Check size limit: max 5MB (approx 5 * 1024 * 1024 bytes)
    // base64 encoded size is 4/3 of actual size
    const approxBytes = (base64Content.length * 3) / 4;
    if (approxBytes > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'File exceeds 5MB size limit.' });
      return;
    }

    const uploadsDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const extension = path.extname(filename) || '.png';
    const safeFilename = `upload_${Date.now()}_${Math.floor(Math.random() * 10000)}${extension}`;
    const filePath = path.join(uploadsDir, safeFilename);

    // Strip content headers like "data:image/png;base64," if present
    const cleanBase64 = base64Content.replace(/^data:image\/\w+;base64,/, "");

    const buffer = Buffer.from(cleanBase64, 'base64');
    fs.writeFileSync(filePath, buffer);

    res.json({ url: `/uploads/${safeFilename}` });
  } catch (error: any) {
    console.error('File Upload Error:', error);
    res.status(500).json({ error: 'Failed to write file to disk.' });
  }
});


// -----------------------------------------------------------------------------
// 8. Discover Users Recommendation & Search Endpoint (Optional Enhancements)
// -----------------------------------------------------------------------------
router.get('/discover/users', (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    // Return users to follow (excluding self and already followed users)
    let query = '';
    let params: any[] = [];

    if (loggedInUserId) {
      query = `
        SELECT id, username, profile_picture_url, bio
        FROM users
        WHERE id <> ? AND id NOT IN (SELECT following_id FROM followers WHERE follower_id = ?)
        ORDER BY RANDOM()
        LIMIT 6
      `;
      params = [loggedInUserId, loggedInUserId];
    } else {
      query = `
        SELECT id, username, profile_picture_url, bio
        FROM users
        ORDER BY RANDOM()
        LIMIT 6
      `;
    }

    const suggestions = db.prepare(query).all(...params) as any[];
    res.json(suggestions);
  } catch (error: any) {
    console.error('Discover Users Error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// -----------------------------------------------------------------------------
// 6. Discovery & Reels Endpoints (New Feature Set)
// -----------------------------------------------------------------------------

// GET /api/discover - Main paginated Discover Feed with random/trending sorting
router.get('/discover', (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const offset = (page - 1) * limit;
    const type = req.query.type || 'all'; // 'all' | 'posts' | 'reels'
    const sort = req.query.sort || 'random'; // 'random' | 'trending' | 'recent'
    const tag = req.query.tag as string; // hashtag filter

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    let whereClause = 'WHERE 1=1';
    const queryParams: any[] = [];

    if (type === 'posts') {
      whereClause += ' AND p.is_reel = 0';
    } else if (type === 'reels') {
      whereClause += ' AND p.is_reel = 1';
    }

    if (tag) {
      whereClause += ' AND p.id IN (SELECT post_id FROM post_tags WHERE tag_name = ?)';
      queryParams.push(tag.toLowerCase().trim().replace('#', ''));
    }

    let orderClause = 'ORDER BY RANDOM()';
    if (sort === 'recent') {
      orderClause = 'ORDER BY p.created_at DESC';
    } else if (sort === 'trending') {
      orderClause = 'ORDER BY p.engagement_score DESC, p.created_at DESC';
    }

    const countQuery = `
      SELECT COUNT(*) as total 
      FROM posts p 
      ${tag ? 'WHERE p.id IN (SELECT post_id FROM post_tags WHERE tag_name = ?)' : ''}
    `;
    const totalCount = (db.prepare(countQuery).get(tag ? [tag.toLowerCase().trim().replace('#', '')] : []) as any).total;
    const totalPages = Math.ceil(totalCount / limit);

    const selectQuery = `
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      ${whereClause}
      ${orderClause}
      LIMIT ? OFFSET ?
    `;

    const items = db.prepare(selectQuery).all(loggedInUserId || 0, ...queryParams, limit, offset) as any[];

    const formattedItems = items.map(item => ({
      ...item,
      type: item.is_reel ? 'reel' : 'post',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : [],
    }));

    res.json({
      success: true,
      page,
      totalPages,
      totalItems: totalCount,
      items: formattedItems
    });
  } catch (err: any) {
    console.error('Discover error:', err);
    res.status(500).json({ error: 'Failed to fetch discover feed.' });
  }
});

// GET /api/discover/reels - Get random reels only
router.get('/discover/reels', (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const items = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.is_reel = 1
      ORDER BY RANDOM()
      LIMIT ?
    `).all(loggedInUserId || 0, limit) as any[];

    const formattedItems = items.map(item => ({
      ...item,
      type: 'reel',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : [],
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch discover reels.' });
  }
});

// GET /api/discover/posts - Get random posts only
router.get('/discover/posts', (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const items = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.is_reel = 0
      ORDER BY RANDOM()
      LIMIT ?
    `).all(loggedInUserId || 0, limit) as any[];

    const formattedItems = items.map(item => ({
      ...item,
      type: 'post',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : [],
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch discover posts.' });
  }
});

// GET /api/discover/trending - Get trending posts/reels (last 7 days by engagement score)
router.get('/discover/trending', (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    let items = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.created_at >= datetime('now', '-7 days')
      ORDER BY p.engagement_score DESC, p.created_at DESC
      LIMIT ?
    `).all(loggedInUserId || 0, limit) as any[];

    if (items.length === 0) {
      items = db.prepare(`
        SELECT p.*, u.username, u.profile_picture_url,
               p.like_count, p.comment_count,
               CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
               (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
        FROM posts p
        JOIN users u ON p.user_id = u.id
        ORDER BY p.engagement_score DESC, p.created_at DESC
        LIMIT ?
      `).all(loggedInUserId || 0, limit) as any[];
    }

    const formattedItems = items.map((item, index) => ({
      ...item,
      rank: index + 1,
      trending_badge: `🔥 #${index + 1} Trending`,
      type: item.is_reel ? 'reel' : 'post',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : [],
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch trending.' });
  }
});

// GET /api/discover/trending-tags - Get trending hashtags
router.get('/discover/trending-tags', (req, res) => {
  try {
    const tags = db.prepare(`
      SELECT tag_name as tag, usage_count as posts_count, last_24h_count as posts_24h,
             ROW_NUMBER() OVER (ORDER BY usage_count DESC) as rank
      FROM trending_tags
      ORDER BY usage_count DESC
      LIMIT 12
    `).all() as any[];

    const formattedTags = tags.map(t => ({
      ...t,
      trending_badge: t.rank <= 3 ? '🔥' : ''
    }));

    res.json(formattedTags);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch trending tags.' });
  }
});

// POST /api/reels - Upload new reel
router.post('/reels', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const { title, description, video_url, thumbnail_url, duration, hashtags } = req.body;
    const userId = req.user?.id;

    if (!video_url) {
      res.status(400).json({ error: 'Video URL is required for a reel.' });
      return;
    }

    const content = `${title || 'New Reel'} ${description || ''}`.trim();

    const result = db.prepare(`
      INSERT INTO posts (user_id, content, image_url, video_url, is_reel, reel_duration)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(userId, content, thumbnail_url || null, video_url, duration || 15);

    const newPostId = Number(result.lastInsertRowid);

    // Combine tags from form and text parser
    const combinedTags = [
      ...(hashtags || []),
      ...extractHashtags(content)
    ];
    const uniqueTags = [...new Set(combinedTags.map(t => t.toLowerCase().trim().replace('#', '')))];
    associateHashtags(newPostId, uniqueTags);
    updatePostEngagementScore(newPostId);

    const reel = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url, p.like_count, p.comment_count, 0 as has_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `).get(newPostId) as any;

    res.status(201).json({
      ...reel,
      type: 'reel',
      hashtags: uniqueTags
    });
  } catch (err) {
    console.error('Error creating reel:', err);
    res.status(500).json({ error: 'Failed to upload reel.' });
  }
});

// GET /api/reels/:id - Get single reel details
router.get('/reels/:id', (req, res) => {
  try {
    const reelId = Number(req.params.id);
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const reel = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ? AND p.is_reel = 1
    `).get(loggedInUserId || 0, reelId) as any;

    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }

    res.json({
      ...reel,
      type: 'reel',
      hashtags: reel.hashtags_list ? reel.hashtags_list.split(',') : []
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch reel.' });
  }
});

// PUT /api/reels/:id - Edit reel metadata
router.put('/reels/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const reelId = Number(req.params.id);
    const userId = req.user?.id;
    const { title, description } = req.body;

    const reel = db.prepare('SELECT user_id FROM posts WHERE id = ? AND is_reel = 1').get(reelId) as any;
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }

    if (reel.user_id !== userId) {
      res.status(403).json({ error: 'Unauthorized to edit this reel.' });
      return;
    }

    const newContent = `${title || 'Reel'} ${description || ''}`.trim();

    db.prepare('UPDATE posts SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(newContent, reelId);

    // Update hashtags
    db.prepare('DELETE FROM post_tags WHERE post_id = ?').run(reelId);
    const newTags = extractHashtags(newContent);
    associateHashtags(reelId, newTags);
    updatePostEngagementScore(reelId);

    res.json({ success: true, message: 'Reel updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update reel.' });
  }
});

// DELETE /api/reels/:id - Delete reel
router.delete('/reels/:id', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const reelId = Number(req.params.id);
    const userId = req.user?.id;

    const reel = db.prepare('SELECT user_id FROM posts WHERE id = ? AND is_reel = 1').get(reelId) as any;
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }

    if (reel.user_id !== userId) {
      res.status(403).json({ error: 'Unauthorized to delete this reel.' });
      return;
    }

    db.prepare('DELETE FROM posts WHERE id = ?').run(reelId);
    res.json({ success: true, message: 'Reel deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete reel.' });
  }
});

// GET /api/reels/user/:userId - Get all reels by a user
router.get('/reels/user/:userId', (req, res) => {
  try {
    const targetUserId = Number(req.params.userId);
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const items = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ? AND p.is_reel = 1
      ORDER BY p.created_at DESC
    `).all(loggedInUserId || 0, targetUserId) as any[];

    const formattedItems = items.map(item => ({
      ...item,
      type: 'reel',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : [],
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user reels.' });
  }
});

// POST /api/reels/:id/view - Record reel view (track engagement)
router.post('/reels/:id/view', (req, res) => {
  try {
    const reelId = Number(req.params.id);
    const { view_duration } = req.body;

    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(reelId) as any;
    if (!post) {
      res.status(404).json({ error: 'Reel or post not found.' });
      return;
    }

    db.prepare('UPDATE posts SET view_count = view_count + 1 WHERE id = ?').run(reelId);

    if (loggedInUserId) {
      db.prepare('INSERT INTO views (user_id, post_id, view_duration) VALUES (?, ?, ?)')
        .run(loggedInUserId, reelId, view_duration || 0);
    }

    updatePostEngagementScore(reelId);

    const updatedPost = db.prepare('SELECT view_count FROM posts WHERE id = ?').get(reelId) as any;

    res.json({
      success: true,
      view_recorded: true,
      current_view_count: updatedPost.view_count
    });
  } catch (err) {
    console.error('Error recording view:', err);
    res.status(500).json({ error: 'Failed to record view.' });
  }
});

// POST /api/reels/:id/share - Track share count
router.post('/reels/:id/share', (req, res) => {
  try {
    const reelId = Number(req.params.id);

    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(reelId);
    if (!post) {
      res.status(404).json({ error: 'Reel or post not found.' });
      return;
    }

    db.prepare('UPDATE posts SET share_count = share_count + 1 WHERE id = ?').run(reelId);
    updatePostEngagementScore(reelId);

    const updatedPost = db.prepare('SELECT share_count FROM posts WHERE id = ?').get(reelId) as any;

    res.json({
      success: true,
      share_recorded: true,
      current_share_count: updatedPost.share_count
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to record share.' });
  }
});

// POST /api/reels/:id/like - Like/unlike reel
router.post('/reels/:id/like', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const userId = req.user?.id;
    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    const existingLike = db.prepare('SELECT id FROM likes WHERE user_id = ? AND post_id = ?').get(userId, postId) as any;
    if (existingLike) {
      db.prepare('DELETE FROM likes WHERE id = ?').run(existingLike.id);
      updatePostEngagementScore(postId);
      const postUpdated = db.prepare('SELECT like_count FROM posts WHERE id = ?').get(postId) as any;
      res.json({ liked: false, like_count: postUpdated.like_count });
    } else {
      db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)').run(userId, postId);
      updatePostEngagementScore(postId);
      const postUpdated = db.prepare('SELECT like_count FROM posts WHERE id = ?').get(postId) as any;
      res.json({ liked: true, like_count: postUpdated.like_count });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle like on reel.' });
  }
});

// GET /api/reels/:id/comments - Get comments on reel
router.get('/reels/:id/comments', (req, res) => {
  try {
    const postId = Number(req.params.id);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = 30;
    const offset = (page - 1) * limit;

    const comments = db.prepare(`
      SELECT c.*, u.username, u.profile_picture_url, 0 as has_liked
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at DESC
      LIMIT ? OFFSET ?
    `).all(postId, limit, offset) as any[];

    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get comments.' });
  }
});

// POST /api/reels/:id/comments - Add comment on reel
router.post('/reels/:id/comments', authenticateToken, (req: AuthenticatedRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const userId = req.user?.id;
    const { content } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({ error: 'Comment content cannot be empty.' });
      return;
    }

    const result = db.prepare(`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (?, ?, ?)
    `).run(postId, userId, content.trim());

    updatePostEngagementScore(postId);

    const newComment = db.prepare(`
      SELECT c.*, u.username, u.profile_picture_url, 0 as like_count, 0 as has_liked
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `).get(result.lastInsertRowid) as any;

    res.status(201).json(newComment);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add comment.' });
  }
});

// GET /api/recommendations - Personalized AI recommendations for you
router.get('/recommendations', (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    let items: any[] = [];

    if (loggedInUserId) {
      // 1. Get user's favored hashtags (from posts they liked or commented on)
      const favoredTags = db.prepare(`
        SELECT DISTINCT pt.tag_name
        FROM post_tags pt
        WHERE pt.post_id IN (
          SELECT post_id FROM likes WHERE user_id = ? AND post_id IS NOT NULL
          UNION
          SELECT post_id FROM comments WHERE user_id = ?
        )
        LIMIT 10
      `).all(loggedInUserId, loggedInUserId) as any[];

      const tagNames = favoredTags.map(t => t.tag_name);

      if (tagNames.length > 0) {
        const placeholders = tagNames.map(() => '?').join(',');
        items = db.prepare(`
          SELECT p.*, u.username, u.profile_picture_url,
                 p.like_count, p.comment_count,
                 CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
                 (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list,
                 'Based on your interest in #' || (SELECT tag_name FROM post_tags pt2 WHERE pt2.post_id = p.id AND pt2.tag_name IN (${placeholders}) LIMIT 1) as recommendation_reason
          FROM posts p
          JOIN users u ON p.user_id = u.id
          WHERE p.user_id <> ? 
            AND p.id IN (SELECT post_id FROM post_tags WHERE tag_name IN (${placeholders}))
            AND p.id NOT IN (SELECT post_id FROM likes WHERE user_id = ? AND post_id IS NOT NULL)
          ORDER BY p.engagement_score DESC, p.created_at DESC
          LIMIT 15
        `).all(loggedInUserId, ...tagNames, loggedInUserId, ...tagNames, loggedInUserId) as any[];
      }
    }

    if (items.length < 12) {
      const needed = 15 - items.length;
      const popularItems = db.prepare(`
        SELECT p.*, u.username, u.profile_picture_url,
               p.like_count, p.comment_count,
               CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
               (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list,
               'Trending now' as recommendation_reason
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.id NOT IN (${items.map(() => '?').join(',') || '0'})
        ORDER BY p.engagement_score DESC, p.created_at DESC
        LIMIT ?
      `).all(loggedInUserId || 0, ...items.map(i => i.id), needed) as any[];

      items = [...items, ...popularItems];
    }

    const formattedItems = items.map(item => ({
      ...item,
      type: item.is_reel ? 'reel' : 'post',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : []
    }));

    res.json(formattedItems);
  } catch (err) {
    console.error('Recommendations error:', err);
    res.status(500).json({ error: 'Failed to fetch recommendations.' });
  }
});

router.get('/recommendations/for-you', (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    // Direct fetch recommendations
    const items = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list,
             'Trending on ConnectMini' as recommendation_reason
      FROM posts p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.engagement_score DESC, p.created_at DESC
      LIMIT 15
    `).all(loggedInUserId || 0) as any[];

    const formattedItems = items.map(item => ({
      ...item,
      type: item.is_reel ? 'reel' : 'post',
      hashtags: item.hashtags_list ? item.hashtags_list.split(',') : []
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch For You feed.' });
  }
});

// GET /api/search/hashtags?q=term - Search hashtags
router.get('/search/hashtags', (req, res) => {
  try {
    const q = (req.query.q as string || '').toLowerCase().trim().replace('#', '');
    if (!q) {
      res.json([]);
      return;
    }

    const tags = db.prepare(`
      SELECT tag_name as tag, COUNT(post_id) as posts_count
      FROM post_tags
      WHERE tag_name LIKE ?
      GROUP BY tag_name
      ORDER BY posts_count DESC
      LIMIT 20
    `).all(`%${q}%`) as any[];

    res.json(tags);
  } catch (err) {
    res.status(500).json({ error: 'Failed to search hashtags.' });
  }
});

// GET /api/trending - Get combined trending content
router.get('/trending', (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let loggedInUserId: number | null = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        loggedInUserId = decoded.id;
      } catch (err) {}
    }

    const trendingPosts = db.prepare(`
      SELECT p.*, u.username, u.profile_picture_url,
             p.like_count, p.comment_count,
             CASE WHEN EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) THEN 1 ELSE 0 END as has_liked,
             (SELECT GROUP_CONCAT(tag_name) FROM post_tags pt WHERE pt.post_id = p.id) as hashtags_list
      FROM posts p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.engagement_score DESC, p.created_at DESC
      LIMIT 15
    `).all(loggedInUserId || 0) as any[];

    const trendingHashtags = db.prepare(`
      SELECT tag_name as tag, usage_count as posts_count, last_24h_count as posts_24h,
             ROW_NUMBER() OVER (ORDER BY usage_count DESC) as rank
      FROM trending_tags
      ORDER BY usage_count DESC
      LIMIT 12
    `).all() as any[];

    res.json({
      success: true,
      trending_posts: trendingPosts.map((p, idx) => ({
        ...p,
        rank: idx + 1,
        trending_badge: `🔥 #${idx + 1} Trending`,
        type: p.is_reel ? 'reel' : 'post',
        hashtags: p.hashtags_list ? p.hashtags_list.split(',') : []
      })),
      trending_hashtags: trendingHashtags.map(t => ({
        ...t,
        trending_badge: t.rank <= 3 ? '🔥' : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch trending.' });
  }
});

// GET /api/trending/hashtags - Get hashtags list
router.get('/trending/hashtags', (req, res) => {
  try {
    const tags = db.prepare(`
      SELECT tag_name as tag, usage_count as posts_count, last_24h_count as posts_24h,
             ROW_NUMBER() OVER (ORDER BY usage_count DESC) as rank
      FROM trending_tags
      ORDER BY usage_count DESC
      LIMIT 20
    `).all() as any[];

    res.json(tags);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch trending hashtags.' });
  }
});

// GET /api/trending/users - Get top creators by total engagement
router.get('/trending/users', (req, res) => {
  try {
    const creators = db.prepare(`
      SELECT u.id, u.username, u.profile_picture_url, u.bio,
             COALESCE(SUM(p.like_count), 0) as total_likes,
             (SELECT COUNT(*) FROM followers WHERE following_id = u.id) as follower_count
      FROM users u
      LEFT JOIN posts p ON p.user_id = u.id
      GROUP BY u.id
      ORDER BY total_likes DESC, follower_count DESC
      LIMIT 10
    `).all() as any[];

    res.json(creators);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch trending creators.' });
  }
});

export default router;
