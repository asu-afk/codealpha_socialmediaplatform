import React, { useState, useEffect, FormEvent } from 'react';
import { Heart, MessageCircle, Share2, Trash2, Send, CornerDownRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { Post, Comment } from '../types.js';

interface PostCardProps {
  post: Post;
  loggedInUser: { id: number; username: string; profile_picture_url: string } | null;
  onDelete: (postId: number) => void;
  onUserClick: (userId: number) => void;
}

// Utility: format datetime into friendly relative string
export function formatTimeAgo(dateStr: string): string {
  try {
    const past = new Date(dateStr.replace(' ', 'T') + 'Z'); // Handle SQLite standard format
    const now = new Date();
    const diffMs = now.getTime() - past.getTime();
    if (isNaN(diffMs) || diffMs < 0) return 'Just now';

    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return past.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Some time ago';
  }
}

const PostCard: React.FC<PostCardProps> = ({ post, loggedInUser, onDelete, onUserClick }) => {
  const [isLiked, setIsLiked] = useState(post.has_liked === 1);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [likeAnimating, setLikeAnimating] = useState(false);

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsCount, setCommentsCount] = useState(post.comment_count);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentPage, setCommentPage] = useState(1);
  const [hasMoreComments, setHasMoreComments] = useState(false);
  
  const [newCommentText, setNewCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Sync state if post prop changes
  useEffect(() => {
    setIsLiked(post.has_liked === 1);
    setLikeCount(post.like_count);
    setCommentsCount(post.comment_count);
  }, [post]);

  const handleLike = async () => {
    if (!loggedInUser) {
      showToast('Please sign in to like posts!', 'info');
      return;
    }

    // Optimistic Update
    const previousLikeState = isLiked;
    const previousLikeCount = likeCount;

    setIsLiked(!previousLikeState);
    setLikeCount(previousLikeState ? previousLikeCount - 1 : previousLikeCount + 1);
    setLikeAnimating(true);

    try {
      const res = await api.togglePostLike(post.id);
      setIsLiked(res.liked);
      setLikeCount(res.like_count);
    } catch (err) {
      // Revert on error
      setIsLiked(previousLikeState);
      setLikeCount(previousLikeCount);
      showToast('Failed to like post. Please try again.', 'error');
    } finally {
      setTimeout(() => setLikeAnimating(false), 500);
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/#post-${post.id}`;
    navigator.clipboard.writeText(shareUrl).then(
      () => {
        showToast('Link copied to clipboard!', 'success');
      },
      () => {
        showToast('Failed to copy link.', 'error');
      }
    );
  };

  const handleDeletePost = async () => {
    if (!window.confirm('Are you sure you want to delete this post?')) return;
    try {
      await api.deletePost(post.id);
      onDelete(post.id);
      showToast('Post deleted successfully.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete post.', 'error');
    }
  };

  // Comments Management
  const fetchComments = async (pageToFetch: number, isLoadMore = false) => {
    setLoadingComments(true);
    try {
      const data = await api.getComments(post.id, pageToFetch);
      // Backend returns comments (paginated, e.g., max 15 per page)
      if (isLoadMore) {
        setComments((prev) => [...prev, ...data]);
      } else {
        setComments(data);
      }
      // Simple heuristic for checking if there are more
      setHasMoreComments(data.length >= 15);
      setCommentPage(pageToFetch);
    } catch (err) {
      showToast('Failed to load comments.', 'error');
    } finally {
      setLoadingComments(false);
    }
  };

  const toggleCommentsSection = () => {
    const nextShow = !showComments;
    setShowComments(nextShow);
    if (nextShow && comments.length === 0) {
      fetchComments(1, false);
    }
  };

  const loadMoreComments = () => {
    fetchComments(commentPage + 1, true);
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!loggedInUser) {
      showToast('Please sign in to add comments.', 'info');
      return;
    }
    if (!newCommentText.trim()) return;
    if (newCommentText.length > 300) {
      showToast('Comments cannot exceed 300 characters.', 'error');
      return;
    }

    setSubmittingComment(true);
    try {
      const added = await api.addComment(post.id, newCommentText);
      setComments((prev) => [added, ...prev]);
      setCommentsCount((prev) => prev + 1);
      setNewCommentText('');
      showToast('Comment posted!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to post comment.', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await api.deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentsCount((prev) => Math.max(0, prev - 1));
      showToast('Comment deleted.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete comment.', 'error');
    }
  };

  const handleCommentLike = async (commentId: number, currentLiked: boolean, currentLikes: number) => {
    if (!loggedInUser) {
      showToast('Please sign in to like comments.', 'info');
      return;
    }

    // Optimistically update comment likes
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          return {
            ...c,
            has_liked: currentLiked ? 0 : 1,
            like_count: currentLiked ? currentLikes - 1 : currentLikes + 1,
          };
        }
        return c;
      })
    );

    try {
      const res = await api.toggleCommentLike(commentId);
      // Sync with response
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            return { ...c, has_liked: res.liked ? 1 : 0, like_count: res.like_count };
          }
          return c;
        })
      );
    } catch (err) {
      // Revert back
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            return { ...c, has_liked: currentLiked ? 1 : 0, like_count: currentLikes };
          }
          return c;
        })
      );
      showToast('Failed to toggle like.', 'error');
    }
  };

  const isAuthor = loggedInUser && loggedInUser.id === post.user_id;

  return (
    <motion.article 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="bg-white rounded-2xl border border-gray-100 shadow-sm shadow-gray-50 overflow-hidden flex flex-col"
      id={`post-card-${post.id}`}
    >
      {/* Post Header */}
      <div className="p-4 sm:p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => onUserClick(post.user_id)}
            className="shrink-0 transition-transform active:scale-95 cursor-pointer"
            aria-label={`View @${post.username}'s profile`}
          >
            <img
              src={post.profile_picture_url}
              alt={post.username}
              className="h-10 w-10 sm:h-11 sm:w-11 rounded-full object-cover border border-gray-100 shadow-sm"
              referrerPolicy="no-referrer"
            />
          </button>
          <div className="min-w-0">
            <button
              onClick={() => onUserClick(post.user_id)}
              className="text-sm font-extrabold text-gray-900 hover:text-blue-600 transition-colors block text-left truncate cursor-pointer"
            >
              @{post.username}
            </button>
            <span className="text-[11px] font-semibold text-gray-400 block font-mono">
              {formatTimeAgo(post.created_at)}
            </span>
          </div>
        </div>

        {isAuthor && (
          <button
            onClick={handleDeletePost}
            className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 active:scale-95 rounded-xl transition-all cursor-pointer"
            id={`post-delete-btn-${post.id}`}
            aria-label="Delete post"
          >
            <Trash2 className="h-4.5 w-4.5" />
          </button>
        )}
      </div>

      {/* Post Content */}
      <div className="px-4 sm:px-5 pb-3">
        <p className="text-gray-800 text-sm leading-relaxed whitespace-pre-wrap select-text break-words">
          {post.content}
        </p>
      </div>

      {/* Post Image */}
      {post.image_url && (
        <div className="border-y border-gray-50 bg-gray-50 overflow-hidden relative max-h-[420px]" id={`post-image-${post.id}`}>
          <img
            src={post.image_url}
            alt="Shared asset"
            className="w-full h-full max-h-[420px] object-cover"
            loading="lazy"
          />
        </div>
      )}

      {/* Post Actions Bar */}
      <div className="px-4 py-2 flex items-center justify-between border-t border-gray-50 bg-gray-50/20 text-gray-500">
        <div className="flex items-center gap-1">
          {/* Like Button */}
          <button
            onClick={handleLike}
            className={`p-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer hover:bg-rose-50 ${
              isLiked ? 'text-rose-500 font-bold' : 'hover:text-rose-600'
            }`}
            id={`post-like-btn-${post.id}`}
            aria-label="Like post"
          >
            <motion.div
              animate={likeAnimating ? { scale: [1, 1.4, 0.9, 1.1, 1] } : {}}
              transition={{ duration: 0.4 }}
            >
              <Heart className={`h-4.5 w-4.5 ${isLiked ? 'fill-rose-500 stroke-rose-500' : ''}`} />
            </motion.div>
            <span className="text-xs font-bold font-mono">{likeCount}</span>
          </button>

          {/* Comment Button */}
          <button
            onClick={toggleCommentsSection}
            className={`p-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer hover:bg-blue-50 ${
              showComments ? 'text-blue-600 font-bold' : 'hover:text-blue-600'
            }`}
            id={`post-comment-btn-${post.id}`}
            aria-label="Comment on post"
          >
            <MessageCircle className="h-4.5 w-4.5" />
            <span className="text-xs font-bold font-mono">{commentsCount}</span>
          </button>
        </div>

        {/* Share Button */}
        <button
          onClick={handleShare}
          className="p-2.5 rounded-xl hover:bg-gray-100 hover:text-gray-900 active:scale-95 transition-all cursor-pointer"
          id={`post-share-btn-${post.id}`}
          aria-label="Share link"
        >
          <Share2 className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Comments Section */}
      <AnimatePresence>
        {showComments && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="border-t border-gray-100 bg-gray-50/50"
            id={`comments-section-${post.id}`}
          >
            <div className="p-4 flex flex-col gap-4">
              {/* Add Comment Input Form */}
              {loggedInUser ? (
                <form onSubmit={handleAddComment} className="flex gap-2.5 items-end">
                  <img
                    src={loggedInUser.profile_picture_url}
                    alt={loggedInUser.username}
                    className="h-8 w-8 rounded-full object-cover border border-gray-100 shrink-0 shadow-sm"
                    referrerPolicy="no-referrer"
                  />
                  <div className="flex-1 relative flex items-center">
                    <input
                      type="text"
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="Write a comment..."
                      maxLength={300}
                      disabled={submittingComment}
                      className="w-full text-xs bg-white border border-gray-200 outline-none rounded-xl pl-3 pr-10 py-2.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                      id={`comment-input-${post.id}`}
                    />
                    <button
                      type="submit"
                      disabled={submittingComment || !newCommentText.trim()}
                      className="absolute right-1.5 p-1.5 text-blue-500 hover:text-blue-600 disabled:text-gray-300 rounded-lg cursor-pointer"
                      aria-label="Submit comment"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              ) : (
                <div className="text-center py-2 bg-gray-100/60 rounded-xl">
                  <p className="text-xs text-gray-500 font-medium">Please sign in to post comments.</p>
                </div>
              )}

              {/* Comments List */}
              <div className="flex flex-col gap-3.5 mt-2">
                {loadingComments && comments.length === 0 ? (
                  <div className="flex justify-center py-4">
                    <svg className="animate-spin h-5 w-5 text-blue-500" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                  </div>
                ) : comments.length === 0 ? (
                  <div className="text-center py-4 text-gray-400 text-xs">
                    No comments yet. Be the first to share your thoughts!
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-3">
                      {comments.map((comment) => {
                        const isCommentAuthor = loggedInUser && loggedInUser.id === comment.user_id;
                        const hasLikedComment = comment.has_liked === 1;
                        
                        return (
                          <div 
                            key={comment.id} 
                            className="flex gap-2.5 items-start bg-white p-3 rounded-xl border border-gray-100"
                            id={`comment-${comment.id}`}
                          >
                            <button
                              type="button"
                              onClick={() => onUserClick(comment.user_id)}
                              className="shrink-0 cursor-pointer"
                            >
                              <img
                                src={comment.profile_picture_url}
                                alt={comment.username}
                                className="h-7 w-7 rounded-full object-cover border border-gray-100 shadow-sm"
                                referrerPolicy="no-referrer"
                              />
                            </button>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <button
                                  onClick={() => onUserClick(comment.user_id)}
                                  className="text-xs font-extrabold text-gray-900 hover:text-blue-600 text-left truncate cursor-pointer"
                                >
                                  @{comment.username}
                                </button>
                                <span className="text-[9px] font-bold text-gray-400 font-mono">
                                  {formatTimeAgo(comment.created_at)}
                                </span>
                              </div>
                              <p className="text-xs text-gray-700 leading-normal mt-1 whitespace-pre-wrap select-text break-words">
                                {comment.content}
                              </p>

                              {/* Comment Actions */}
                              <div className="flex items-center gap-3.5 mt-2 pt-1.5 border-t border-gray-50">
                                <button
                                  onClick={() => handleCommentLike(comment.id, hasLikedComment, comment.like_count)}
                                  className={`flex items-center gap-1 text-[10px] font-bold font-mono transition-colors cursor-pointer ${
                                    hasLikedComment ? 'text-rose-500' : 'text-gray-400 hover:text-rose-500'
                                  }`}
                                  aria-label="Like comment"
                                >
                                  <Heart className={`h-3 w-3 ${hasLikedComment ? 'fill-rose-500' : ''}`} />
                                  <span>{comment.like_count}</span>
                                </button>

                                {isCommentAuthor && (
                                  <button
                                    onClick={() => handleDeleteComment(comment.id)}
                                    className="text-[10px] text-gray-400 hover:text-rose-600 transition-colors font-bold cursor-pointer"
                                    aria-label="Delete comment"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Load More Button */}
                    {hasMoreComments && (
                      <button
                        onClick={loadMoreComments}
                        disabled={loadingComments}
                        className="w-full text-center py-2 bg-white hover:bg-gray-100 rounded-xl text-xs font-bold text-blue-600 transition-all border border-gray-100 cursor-pointer disabled:opacity-50"
                        id={`load-more-comments-btn-${post.id}`}
                      >
                        {loadingComments ? 'Loading...' : 'Load more comments'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
};

export default PostCard;
