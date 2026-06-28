import { useState, useEffect } from 'react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import PostCreationBox from './PostCreationBox.js';
import PostCard from './PostCard.js';
import { Post, User } from '../types.js';
import { RefreshCw, MessageSquare } from 'lucide-react';

interface FeedViewProps {
  loggedInUser: User | null;
  onUserClick: (userId: number) => void;
}

export default function FeedView({ loggedInUser, onUserClick }: FeedViewProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const fetchFeed = async (pageToFetch: number, isLoadMore = false) => {
    if (pageToFetch === 1) setLoading(true);
    else setLoadingMore(true);

    try {
      const data = await api.getFeed(pageToFetch);
      if (isLoadMore) {
        setPosts((prev) => [...prev, ...data]);
      } else {
        setPosts(data);
      }
      
      // If we got fewer than 10 posts, we probably reached the end
      setHasMore(data.length >= 10);
      setPage(pageToFetch);
    } catch (err: any) {
      console.error(err);
      showToast('Could not fetch feed. Please try again.', 'error');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchFeed(1, false);

    // Sync likes/follows globally if updated elsewhere (e.g., from Profile view)
    const handleFollowSync = () => {
      // Re-fetch first page to account for new follow feed posts
      fetchFeed(1, false);
    };

    window.addEventListener('user-follow-update', handleFollowSync);
    return () => {
      window.removeEventListener('user-follow-update', handleFollowSync);
    };
  }, [loggedInUser]);

  const handlePostCreated = (newPost: Post) => {
    // Add new post to top of the feed immediately
    setPosts((prev) => [newPost, ...prev]);
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleLoadMore = () => {
    fetchFeed(page + 1, true);
  };

  const handleRefresh = () => {
    fetchFeed(1, false);
  };

  return (
    <div className="flex flex-col gap-6" id="feed-view-container">
      {/* Feed Title and Refresh Button */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-gray-900 tracking-tight font-sans">
          Home Feed
        </h2>
        <button
          onClick={handleRefresh}
          disabled={loading || loadingMore}
          className="p-2 text-gray-500 hover:text-blue-600 hover:bg-gray-50 active:scale-95 rounded-xl transition-all cursor-pointer border border-gray-100 bg-white"
          id="feed-refresh-btn"
          aria-label="Refresh feed"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-500' : ''}`} />
        </button>
      </div>

      {/* Post Creation Box */}
      {loggedInUser && (
        <PostCreationBox onPostCreated={handlePostCreated} user={loggedInUser} />
      )}

      {/* Feed Timeline Stream */}
      {loading && posts.length === 0 ? (
        // Skeleton Loaders
        <div className="flex flex-col gap-5" id="feed-skeleton-loaders">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white p-5 rounded-2xl border border-gray-100 flex flex-col gap-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-gray-100 rounded-full" />
                <div className="flex-1 flex flex-col gap-1.5">
                  <div className="h-3 bg-gray-150 rounded w-1/4" />
                  <div className="h-2 bg-gray-100 rounded w-1/6" />
                </div>
              </div>
              <div className="h-3.5 bg-gray-100 rounded w-full" />
              <div className="h-3.5 bg-gray-100 rounded w-3/4" />
              <div className="h-44 bg-gray-50 rounded-xl" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        // Empty Feed State
        <div className="bg-white border border-gray-100 rounded-3xl p-12 text-center flex flex-col items-center justify-center gap-4" id="feed-empty-state">
          <div className="bg-blue-50/70 p-4 rounded-2xl text-blue-600 shadow-inner">
            <MessageSquare className="h-8 w-8" />
          </div>
          <div className="max-w-xs">
            <h3 className="text-sm font-extrabold text-gray-900">Your Feed is Quiet</h3>
            <p className="text-xs text-gray-400 leading-relaxed mt-1.5">
              Follow other creators or start sharing your own moments to liven things up!
            </p>
          </div>
          {loggedInUser && (
            <div className="text-xs font-semibold text-gray-500 border border-gray-100 rounded-xl px-4 py-2 bg-gray-50 mt-2 select-none">
              💡 Tip: Click on <strong>Explore</strong> tab to follow accounts!
            </div>
          )}
        </div>
      ) : (
        // Real Posts
        <div className="flex flex-col gap-5" id="feed-posts-stream">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              loggedInUser={loggedInUser}
              onDelete={handlePostDeleted}
              onUserClick={onUserClick}
            />
          ))}

          {/* Load More Trigger Button */}
          {hasMore && (
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="w-full text-center py-4 bg-white hover:bg-gray-50 border border-gray-100 rounded-2xl text-xs font-extrabold text-blue-600 transition-all cursor-pointer shadow-sm shadow-gray-50"
              id="feed-load-more-btn"
            >
              {loadingMore ? (
                <div className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Fetching content...</span>
                </div>
              ) : (
                <span>Load More Posts</span>
              )}
            </button>
          )}

          {!hasMore && posts.length > 0 && (
            <div className="text-center py-6 text-xs text-gray-400 font-medium font-mono border-t border-gray-100/50 mt-2">
              🎉 You've reached the very end of the feed.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
