export interface User {
  id: number;
  username: string;
  email: string;
  profile_picture_url: string;
  bio: string;
  created_at: string;
  stats?: {
    posts: number;
    followers: number;
    following: number;
  };
}

export interface Post {
  id: number;
  user_id: number;
  content: string;
  image_url: string | null;
  like_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  username: string;
  profile_picture_url: string;
  has_liked: number; // 0 or 1
}

export interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  like_count: number;
  created_at: string;
  updated_at: string;
  username: string;
  profile_picture_url: string;
  has_liked: number; // 0 or 1
}

export interface Follower {
  id: number;
  username: string;
  profile_picture_url: string;
  bio: string;
}
