const API_BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem('social_app_token');
}

export function setToken(token: string) {
  localStorage.setItem('social_app_token', token);
}

export function removeToken() {
  localStorage.removeItem('social_app_token');
}

export function getStoredUser(): any | null {
  const user = localStorage.getItem('social_app_user');
  if (user) {
    try {
      return JSON.parse(user);
    } catch {
      return null;
    }
  }
  return null;
}

export function setStoredUser(user: any) {
  localStorage.setItem('social_app_user', JSON.stringify(user));
}

export function removeStoredUser() {
  localStorage.removeItem('social_app_user');
}

// Generic fetch wrapper
async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    // If unauthorized, clear token and refresh or log out
    removeToken();
    removeStoredUser();
    // Dispatch custom event to let the UI know session expired
    window.dispatchEvent(new Event('auth_expired'));
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP error! Status: ${response.status}`);
  }

  return response.json();
}

export const api = {
  // Auth
  register: async (username: string, email: string, password: string) => {
    return apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
  },

  login: async (loginIdentifier: string, password: string) => {
    return apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ loginIdentifier, password }),
    });
  },

  logout: async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {}
    removeToken();
    removeStoredUser();
  },

  // Users
  getUserProfile: async (id: number | 'me') => {
    return apiFetch(`/users/${id}`);
  },

  updateUserProfile: async (id: number, bio: string, profilePictureUrl: string) => {
    return apiFetch(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ bio, profile_picture_url: profilePictureUrl }),
    });
  },

  getUserPosts: async (userId: number, page: number = 1) => {
    return apiFetch(`/users/${userId}/posts?page=${page}`);
  },

  getFollowers: async (userId: number) => {
    return apiFetch(`/users/${userId}/followers`);
  },

  getFollowing: async (userId: number) => {
    return apiFetch(`/users/${userId}/following`);
  },

  checkIsFollowing: async (userId: number) => {
    return apiFetch(`/users/${userId}/is-following`);
  },

  toggleFollow: async (userId: number) => {
    return apiFetch(`/users/${userId}/follow`, { method: 'POST' });
  },

  getDiscoverUsers: async () => {
    return apiFetch('/discover/users');
  },

  // Posts
  createPost: async (content: string, imageUrl: string | null) => {
    return apiFetch('/posts', {
      method: 'POST',
      body: JSON.stringify({ content, image_url: imageUrl }),
    });
  },

  getFeed: async (page: number = 1) => {
    return apiFetch(`/posts?page=${page}`);
  },

  getPost: async (id: number) => {
    return apiFetch(`/posts/${id}`);
  },

  updatePost: async (id: number, content: string, imageUrl: string | null) => {
    return apiFetch(`/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content, image_url: imageUrl }),
    });
  },

  deletePost: async (id: number) => {
    return apiFetch(`/posts/${id}`, { method: 'DELETE' });
  },

  // Comments
  addComment: async (postId: number, content: string) => {
    return apiFetch(`/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  getComments: async (postId: number, page: number = 1) => {
    return apiFetch(`/posts/${postId}/comments?page=${page}`);
  },

  editComment: async (id: number, content: string) => {
    return apiFetch(`/comments/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  },

  deleteComment: async (id: number) => {
    return apiFetch(`/comments/${id}`, { method: 'DELETE' });
  },

  // Likes
  togglePostLike: async (postId: number) => {
    return apiFetch(`/posts/${postId}/like`, { method: 'POST' });
  },

  toggleCommentLike: async (commentId: number) => {
    return apiFetch(`/comments/${commentId}/like`, { method: 'POST' });
  },

  getPostLikes: async (postId: number) => {
    return apiFetch(`/posts/${postId}/likes`);
  },

  // File Upload
  uploadFile: async (filename: string, base64Content: string) => {
    return apiFetch('/upload', {
      method: 'POST',
      body: JSON.stringify({ filename, base64Content }),
    });
  },

  // Discover & Explore Feed
  getDiscoverFeed: async (page: number = 1, limit: number = 10, type: string = 'all', sort: string = 'random', tag?: string) => {
    const tagQuery = tag ? `&tag=${encodeURIComponent(tag)}` : '';
    return apiFetch(`/discover?page=${page}&limit=${limit}&type=${type}&sort=${sort}${tagQuery}`);
  },

  getDiscoverReels: async (limit: number = 10) => {
    return apiFetch(`/discover/reels?limit=${limit}`);
  },

  getDiscoverPosts: async (limit: number = 10) => {
    return apiFetch(`/discover/posts?limit=${limit}`);
  },

  getTrendingFeed: async (limit: number = 10) => {
    return apiFetch(`/discover/trending?limit=${limit}`);
  },

  getTrendingTags: async () => {
    return apiFetch('/discover/trending-tags');
  },

  // Reels Management
  uploadReel: async (title: string, description: string, videoUrl: string, thumbnailUrl: string | null, duration: number, hashtags?: string[]) => {
    return apiFetch('/reels', {
      method: 'POST',
      body: JSON.stringify({ title, description, video_url: videoUrl, thumbnail_url: thumbnailUrl, duration, hashtags }),
    });
  },

  getReel: async (id: number) => {
    return apiFetch(`/reels/${id}`);
  },

  editReel: async (id: number, title: string, description: string) => {
    return apiFetch(`/reels/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ title, description }),
    });
  },

  deleteReel: async (id: number) => {
    return apiFetch(`/reels/${id}`, { method: 'DELETE' });
  },

  getUserReels: async (userId: number) => {
    return apiFetch(`/reels/user/${userId}`);
  },

  // Reel Interactions
  recordReelView: async (id: number, viewDuration: number = 0) => {
    return apiFetch(`/reels/${id}/view`, {
      method: 'POST',
      body: JSON.stringify({ view_duration: viewDuration }),
    });
  },

  recordReelShare: async (id: number) => {
    return apiFetch(`/reels/${id}/share`, { method: 'POST' });
  },

  toggleReelLike: async (id: number) => {
    return apiFetch(`/reels/${id}/like`, { method: 'POST' });
  },

  getReelComments: async (id: number, page: number = 1) => {
    return apiFetch(`/reels/${id}/comments?page=${page}`);
  },

  addReelComment: async (id: number, content: string) => {
    return apiFetch(`/reels/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  // Recommendations
  getRecommendations: async () => {
    return apiFetch('/recommendations');
  },

  getRecommendationsForYou: async () => {
    return apiFetch('/recommendations/for-you');
  },

  // Search Hashtags
  searchHashtags: async (query: string) => {
    return apiFetch(`/search/hashtags?q=${encodeURIComponent(query)}`);
  },

  // Combined Trending Tab
  getCombinedTrending: async () => {
    return apiFetch('/trending');
  },

  getTrendingHashtags: async () => {
    return apiFetch('/trending/hashtags');
  },

  getTrendingCreators: async () => {
    return apiFetch('/trending/users');
  },
};
