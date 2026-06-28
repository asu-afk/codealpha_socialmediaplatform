import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, UserPlus, UserMinus, Hash, TrendingUp, Sparkles, Compass, 
  Flame, Award, Eye, Calendar, Shuffle, Film, MessageCircle, Heart,
  BookOpen, Filter, ArrowRight, ArrowLeft, RefreshCw, Layers, X
} from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { User } from '../types.js';
import { motion, AnimatePresence } from 'motion/react';

interface ExploreViewProps {
  onUserClick: (userId: number) => void;
  loggedInUser: { id: number; username: string } | null;
}

interface FeedItem {
  id: number;
  user_id: number;
  content: string;
  image_url?: string;
  video_url?: string;
  is_reel: number | boolean;
  reel_duration?: number;
  view_count: number;
  like_count: number;
  comment_count: number;
  share_count: number;
  engagement_score: number;
  created_at: string;
  username: string;
  profile_picture_url: string;
  has_liked: number;
  hashtags: string[];
  recommendation_reason?: string;
}

interface TrendingTag {
  tag: string;
  posts_count: number;
  posts_24h: number;
  rank: number;
  trending_badge: string;
}

export default function ExploreView({ onUserClick, loggedInUser }: ExploreViewProps) {
  // Feed List State
  const [items, setItems] = useState<FeedItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loadingFeed, setLoadingFeed] = useState(false);

  // Filter & Sort Settings
  const [selectedType, setSelectedType] = useState<'all' | 'posts' | 'reels' | 'recommended'>('all');
  const [selectedSort, setSelectedSort] = useState<'trending' | 'recent' | 'random'>('trending');
  const [selectedHashtag, setSelectedHashtag] = useState<string | null>(null);
  
  // Search state (Supports both hashtags and usernames)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'creators' | 'hashtags'>('creators');
  const [suggestedUsers, setSuggestedUsers] = useState<User[]>([]);
  const [suggestedTags, setSuggestedTags] = useState<TrendingTag[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [followStates, setFollowStates] = useState<Record<number, boolean>>({});

  // Active Lightbox for quick viewing of posts/reels
  const [activeItemDetails, setActiveItemDetails] = useState<FeedItem | null>(null);
  const [lightboxComments, setLightboxComments] = useState<any[]>([]);
  const [loadingLightboxComments, setLoadingLightboxComments] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');

  // Fetch Discover Feed
  const fetchDiscoverFeed = async (reset: boolean = false) => {
    const targetPage = reset ? 1 : page;
    setLoadingFeed(true);
    try {
      if (selectedType === 'recommended') {
        // Fetch recommendations endpoint
        const data = await api.getRecommendations();
        setItems(data);
        setTotalPages(1);
        setPage(1);
      } else {
        // Fetch paginated discover endpoint
        const res = await api.getDiscoverFeed(
          targetPage,
          12,
          selectedType,
          selectedSort,
          selectedHashtag || undefined
        );

        if (reset) {
          setItems(res.items);
        } else {
          setItems(prev => [...prev, ...res.items]);
        }
        setTotalPages(res.totalPages);
        setTotalItems(res.totalItems);
        setPage(targetPage);
      }
    } catch (err) {
      console.error('Error fetching discover feed:', err);
      showToast('Failed to load discovery feed.', 'error');
    } finally {
      setLoadingFeed(false);
    }
  };

  // Fetch Metadata & Suggestions
  const fetchMetadata = async () => {
    setLoadingSuggestions(true);
    try {
      // 1. Fetch creators
      const users = await api.getDiscoverUsers();
      setSuggestedUsers(users);

      const initialStates: Record<number, boolean> = {};
      users.forEach((u: User) => {
        initialStates[u.id] = false;
      });
      setFollowStates(initialStates);

      // 2. Fetch trending hashtags
      const tags = await api.getTrendingTags();
      setSuggestedTags(tags);
    } catch (err) {
      console.error('Error fetching discover metadata:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Trigger feed loading on setting change
  useEffect(() => {
    fetchDiscoverFeed(true);
  }, [selectedType, selectedSort, selectedHashtag]);

  // Initial load
  useEffect(() => {
    fetchMetadata();

    const handleFollowSync = (e: Event) => {
      const customEvent = e as CustomEvent<{ userId: number; following: boolean }>;
      const { userId, following } = customEvent.detail;
      setFollowStates((prev) => ({ ...prev, [userId]: following }));
    };

    window.addEventListener('user-follow-update', handleFollowSync);
    return () => {
      window.removeEventListener('user-follow-update', handleFollowSync);
    };
  }, [loggedInUser]);

  const handleFollowToggle = async (userId: number, username: string) => {
    if (!loggedInUser) {
      showToast('Please sign in to follow creators!', 'info');
      return;
    }

    const currentFollowingState = !!followStates[userId];
    setFollowStates((prev) => ({ ...prev, [userId]: !currentFollowingState }));

    try {
      const res = await api.toggleFollow(userId);
      setFollowStates((prev) => ({ ...prev, [userId]: res.following }));
      showToast(
        res.following ? `You followed @${username}` : `You unfollowed @${username}`,
        'success'
      );

      // Dispatch global sync event
      window.dispatchEvent(
        new CustomEvent('user-follow-update', {
          detail: { userId, following: res.following },
        })
      );
    } catch (err: any) {
      setFollowStates((prev) => ({ ...prev, [userId]: currentFollowingState }));
      showToast(err.message || 'Failed to update follow relationship.', 'error');
    }
  };

  const handleTagClick = (tag: string) => {
    if (selectedHashtag === tag) {
      // Toggle off
      setSelectedHashtag(null);
    } else {
      setSelectedHashtag(tag);
      setSelectedType('all'); // Go to feed mode to view filtered items
      showToast(`Filtering by hashtag: #${tag}`, 'success');
    }
  };

  const loadMoreItems = () => {
    if (page < totalPages) {
      setPage(prev => prev + 1);
      // Fetch discover feed for next page
      setTimeout(() => {
        fetchDiscoverFeed(false);
      }, 50);
    }
  };

  // Lightbox view actions
  const openItemDetails = async (item: FeedItem) => {
    setActiveItemDetails(item);
    setLoadingLightboxComments(true);
    try {
      let commentsData = [];
      if (item.is_reel) {
        commentsData = await api.getReelComments(item.id);
      } else {
        const postDetails = await api.getComments(item.id);
        commentsData = postDetails;
      }
      setLightboxComments(commentsData);
    } catch (err) {
      console.error('Failed to load comments for item:', err);
    } finally {
      setLoadingLightboxComments(false);
    }
  };

  const handleLightboxLike = async () => {
    if (!activeItemDetails) return;
    if (!loggedInUser) {
      showToast('Please sign in to like content.', 'info');
      return;
    }

    const wasLiked = activeItemDetails.has_liked === 1;

    // Local state change
    setActiveItemDetails(prev => {
      if (!prev) return null;
      return {
        ...prev,
        has_liked: wasLiked ? 0 : 1,
        like_count: wasLiked ? prev.like_count - 1 : prev.like_count + 1
      };
    });

    try {
      if (activeItemDetails.is_reel) {
        const res = await api.toggleReelLike(activeItemDetails.id);
        setItems(prev => prev.map(item => item.id === activeItemDetails.id ? { ...item, has_liked: res.liked ? 1 : 0, like_count: res.like_count } : item));
      } else {
        const res = await api.togglePostLike(activeItemDetails.id);
        setItems(prev => prev.map(item => item.id === activeItemDetails.id ? { ...item, has_liked: res.liked ? 1 : 0, like_count: res.like_count } : item));
      }
    } catch (err) {
      showToast('Action failed.', 'error');
    }
  };

  const handleLightboxAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItemDetails || !newCommentText.trim()) return;
    if (!loggedInUser) {
      showToast('Please sign in to comment.', 'info');
      return;
    }

    const text = newCommentText.trim();
    setNewCommentText('');

    try {
      let newComment;
      if (activeItemDetails.is_reel) {
        newComment = await api.addReelComment(activeItemDetails.id, text);
      } else {
        newComment = await api.addComment(activeItemDetails.id, text);
      }

      setLightboxComments(prev => [newComment, ...prev]);
      setActiveItemDetails(prev => prev ? { ...prev, comment_count: prev.comment_count + 1 } : null);
      
      // Update count in discover grid list
      setItems(prev => prev.map(item => item.id === activeItemDetails.id ? { ...item, comment_count: item.comment_count + 1 } : item));
    } catch (err) {
      showToast('Failed to add comment.', 'error');
    }
  };

  // Searching filter lists
  const filteredUsers = suggestedUsers.filter((u) =>
    u.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredTags = suggestedTags.filter((t) =>
    t.tag.toLowerCase().includes(searchQuery.toLowerCase().replace('#', ''))
  );

  return (
    <div className="flex flex-col gap-6 select-none" id="discover-bento-dashboard">
      
      {/* 1. Header with custom tagline */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-150 pb-5">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-blue-50 text-[#0066FF] rounded-2xl shadow-inner">
            <Compass className="h-6.5 w-6.5 animate-spin-slow" />
          </div>
          <div>
            <h2 className="text-xl font-black text-gray-900 tracking-tight font-sans">
              Discover Center
            </h2>
            <p className="text-[10px] font-semibold text-gray-400 font-mono tracking-wide mt-0.5">
              EXPLORE REELS, HASHTAGS, AND PERSONALIZED SUGGESTIONS
            </p>
          </div>
        </div>

        {/* Dynamic refresh triggers */}
        <button
          onClick={() => {
            fetchDiscoverFeed(true);
            fetchMetadata();
          }}
          className="flex items-center gap-2 px-3.5 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-600 rounded-xl transition-all cursor-pointer"
        >
          <RefreshCw className="h-4 w-4 text-gray-400" />
          <span>Refresh All</span>
        </button>
      </div>

      {/* 2. Double-mode Autocomplete Autofilter bar */}
      <div className="bg-white border border-gray-150 rounded-[24px] p-4.5 shadow-sm shadow-gray-50 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Dual Toggle Selectors */}
          <div className="flex bg-gray-100 rounded-xl p-1 shrink-0">
            <button
              onClick={() => setSearchType('creators')}
              className={`px-4 py-2 text-[11px] font-black rounded-lg transition-all cursor-pointer ${
                searchType === 'creators' 
                  ? 'bg-white text-gray-900 shadow-sm' 
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Search Creators 👤
            </button>
            <button
              onClick={() => setSearchType('hashtags')}
              className={`px-4 py-2 text-[11px] font-black rounded-lg transition-all cursor-pointer ${
                searchType === 'hashtags' 
                  ? 'bg-white text-gray-900 shadow-sm' 
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Search Tags 🏷️
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 flex items-center">
            <Search className="absolute left-4 h-4.5 w-4.5 text-gray-400" />
            <input
              type="text"
              placeholder={searchType === 'creators' ? 'Type creator username (e.g. alice)...' : 'Type hashtag tag name...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-11 pr-4 py-3.5 bg-gray-50/50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/10 transition-all font-medium"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-4 text-[10px] font-bold text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Instant Filter Suggestion Popdown */}
        {searchQuery && (
          <div className="border-t border-gray-100 pt-3 mt-1 max-h-[220px] overflow-y-auto">
            {searchType === 'creators' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {filteredUsers.length === 0 ? (
                  <p className="text-[11px] font-medium text-gray-400 px-2 py-1">No creators matching "{searchQuery}"</p>
                ) : (
                  filteredUsers.map(user => (
                    <div 
                      key={user.id} 
                      className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-xl border border-gray-100 transition-all"
                    >
                      <button
                        onClick={() => onUserClick(user.id)}
                        className="flex items-center gap-2 text-left min-w-0"
                      >
                        <img 
                          src={user.profile_picture_url} 
                          className="w-7 h-7 rounded-full object-cover border border-gray-200" 
                          referrerPolicy="no-referrer"
                        />
                        <span className="text-[10px] font-black text-gray-900 truncate">@{user.username}</span>
                      </button>
                      
                      <button
                        onClick={() => handleFollowToggle(user.id, user.username)}
                        className={`px-2 py-1 rounded-lg text-[9px] font-black border transition-all ${
                          followStates[user.id]
                            ? 'bg-white text-gray-500 border-gray-200'
                            : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        {followStates[user.id] ? 'Unfollow' : 'Follow'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredTags.length === 0 ? (
                  <p className="text-[11px] font-medium text-gray-400 px-2 py-1">No hashtags matching "{searchQuery}"</p>
                ) : (
                  filteredTags.map(tag => (
                    <button
                      key={tag.tag}
                      onClick={() => {
                        handleTagClick(tag.tag);
                        setSearchQuery('');
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-50/50 hover:bg-blue-50 text-blue-600 text-[10px] font-bold rounded-lg border border-blue-100/40 transition-all cursor-pointer"
                    >
                      <Hash className="w-3.5 h-3.5" />
                      <span>{tag.tag}</span>
                      <span className="text-[8px] font-semibold text-blue-400 bg-white px-1 rounded-md">({tag.posts_count})</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Horizontal Trending Hashtag Slider Row */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between select-none">
          <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider font-mono flex items-center gap-1">
            <TrendingUp className="h-4 w-4 text-emerald-500" />
            Trending Tags Worldwide
          </span>
          {selectedHashtag && (
            <button
              onClick={() => setSelectedHashtag(null)}
              className="text-[10px] font-extrabold text-rose-500 hover:underline"
            >
              Reset Tag Filter [#{selectedHashtag}] ×
            </button>
          )}
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-none snap-x">
          {suggestedTags.map((tag) => {
            const isActive = selectedHashtag === tag.tag;
            return (
              <button
                key={tag.tag}
                onClick={() => handleTagClick(tag.tag)}
                className={`snap-start shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-600 shadow-md shadow-blue-100 scale-105'
                    : 'bg-white hover:bg-gray-50 text-gray-700 border-gray-150 hover:border-gray-300'
                }`}
              >
                <div className={`p-1 rounded-lg ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>
                  <Hash className="h-3.5 h-3.5" />
                </div>
                <div className="text-left">
                  <p className="leading-none text-[10px] font-black">#{tag.tag}</p>
                  <p className={`text-[8px] font-semibold mt-0.5 ${isActive ? 'text-blue-100' : 'text-gray-400'}`}>
                    {tag.posts_count} posts
                  </p>
                </div>
                {tag.trending_badge && (
                  <span className="text-[9px]">{tag.trending_badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Controls, Pills & Navigation Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-150">
        
        {/* Navigation Pills (Mix vs posts vs reels vs recommended) */}
        <div className="flex flex-wrap gap-1.5" id="explore-pills">
          <button
            onClick={() => setSelectedType('all')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              selectedType === 'all'
                ? 'bg-white text-blue-600 shadow-sm border border-gray-200'
                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100/50'
            }`}
          >
            All Mix 🌐
          </button>
          <button
            onClick={() => setSelectedType('posts')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              selectedType === 'posts'
                ? 'bg-white text-blue-600 shadow-sm border border-gray-200'
                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100/50'
            }`}
          >
            Text Posts 📝
          </button>
          <button
            onClick={() => setSelectedType('reels')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              selectedType === 'reels'
                ? 'bg-white text-blue-600 shadow-sm border border-gray-200'
                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100/50'
            }`}
          >
            Reels 🎬
          </button>
          <button
            onClick={() => setSelectedType('recommended')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
              selectedType === 'recommended'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100/50'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Recommended For You 🎯</span>
          </button>
        </div>

        {/* Sorting Buttons (Trending vs Recent vs Random) - Disabled for recommendations tab */}
        {selectedType !== 'recommended' && (
          <div className="flex bg-gray-200/60 p-1 rounded-xl items-center shrink-0">
            <button
              onClick={() => setSelectedSort('trending')}
              className={`p-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 cursor-pointer ${
                selectedSort === 'trending' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
              title="Sort by Popularity Score"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Trending</span>
            </button>
            <button
              onClick={() => setSelectedSort('recent')}
              className={`p-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 cursor-pointer ${
                selectedSort === 'recent' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
              title="Sort by Newest"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Recent</span>
            </button>
            <button
              onClick={() => setSelectedSort('random')}
              className={`p-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 cursor-pointer ${
                selectedSort === 'random' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
              title="Discover randomly"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Shuffle</span>
            </button>
          </div>
        )}
      </div>

      {/* 5. Main Bento Feed Grid */}
      {loadingFeed && items.length === 0 ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-gray-150 rounded-3xl p-12 text-center flex flex-col items-center gap-4">
          <Layers className="h-12 w-12 text-gray-300 animate-bounce" />
          <p className="text-xs font-bold text-gray-400">No content matches current discover filter settings.</p>
          <button 
            onClick={() => {
              setSelectedType('all');
              setSelectedSort('trending');
              setSelectedHashtag(null);
            }} 
            className="text-[11px] font-extrabold text-blue-600 hover:underline"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5" id="explore-bento-grid">
          {items.map((item) => {
            const isReel = !!item.is_reel;
            return (
              <div
                key={item.id}
                onClick={() => openItemDetails(item)}
                className="group relative bg-white border border-gray-150 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-50/50 rounded-3xl overflow-hidden transition-all duration-300 cursor-pointer flex flex-col justify-between"
                id={`discover-card-${item.id}`}
              >
                {/* Image/Video Media Visual Section */}
                <div className="relative aspect-[4/3] bg-gray-50 border-b border-gray-100 flex items-center justify-center overflow-hidden">
                  
                  {isReel ? (
                    // Reels Visual Card Layout
                    <div className="absolute inset-0 bg-gradient-to-br from-[#0c0f1d] to-[#040609] w-full h-full flex flex-col justify-between p-4 text-white">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-600/80 text-white text-[8px] font-black uppercase rounded-lg tracking-wider backdrop-blur-md">
                          <Film className="h-3 w-3" />
                          Reel
                        </span>
                        <span className="text-[9px] font-extrabold font-mono text-gray-300">
                          {item.reel_duration || 15}s
                        </span>
                      </div>

                      {/* Generative mesh wave mockup */}
                      <div className="w-full h-10 flex gap-0.5 items-end justify-center opacity-30">
                        <div className="w-1 bg-cyan-400 h-1/2 animate-pulse" />
                        <div className="w-1 bg-cyan-400 h-3/4 animate-pulse" />
                        <div className="w-1 bg-cyan-400 h-2/3 animate-pulse" />
                        <div className="w-1 bg-cyan-400 h-full animate-pulse" />
                        <div className="w-1 bg-cyan-400 h-1/3 animate-pulse" />
                      </div>

                      <div>
                        <p className="text-[10px] font-semibold text-gray-300 line-clamp-1">@{item.username}</p>
                        <p className="text-xs font-black text-white line-clamp-2 mt-0.5">{item.content}</p>
                      </div>
                    </div>
                  ) : (
                    // Regular Post Card Layout
                    <>
                      {item.image_url ? (
                        <img 
                          src={item.image_url} 
                          alt="Post Media"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="p-4 flex flex-col justify-between w-full h-full bg-gradient-to-br from-gray-50/50 to-blue-50/10">
                          <BookOpen className="h-6 w-6 text-blue-100" />
                          <p className="text-xs font-medium text-gray-600 line-clamp-4 leading-relaxed italic">
                            "{item.content}"
                          </p>
                          <div />
                        </div>
                      )}
                    </>
                  )}

                  {/* Recommendation Reason overlay if applied */}
                  {item.recommendation_reason && (
                    <span className="absolute top-3 left-3 flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-[8px] font-black uppercase rounded-lg tracking-wider shadow-md backdrop-blur-sm">
                      <Sparkles className="h-2.5 w-2.5 text-yellow-300 animate-pulse" />
                      {item.recommendation_reason}
                    </span>
                  )}

                  {/* On-hover interactive details curtain */}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-6 z-10 text-white">
                    <div className="flex items-center gap-1.5">
                      <Heart className="h-5 w-5 fill-white text-white" />
                      <span className="text-xs font-black font-mono">{item.like_count}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MessageCircle className="h-5 w-5 fill-white text-white" />
                      <span className="text-xs font-black font-mono">{item.comment_count}</span>
                    </div>
                    {item.view_count > 0 && (
                      <div className="flex items-center gap-1.5">
                        <Eye className="h-5 w-5 text-white" />
                        <span className="text-xs font-black font-mono">{item.view_count}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Details */}
                <div className="p-4 flex flex-col gap-2 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onUserClick(item.user_id);
                      }}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <img 
                        src={item.profile_picture_url} 
                        className="w-6 h-6 rounded-full object-cover border border-gray-200 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <span className="text-[10px] font-black text-gray-800 truncate hover:underline">@{item.username}</span>
                    </button>

                    <span className="text-[8px] font-bold font-mono text-gray-400">
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Content Preview */}
                  {!isReel && (
                    <p className="text-[11px] text-gray-500 font-medium line-clamp-1">
                      {item.content}
                    </p>
                  )}

                  {/* Hashtags list inline */}
                  {item.hashtags.length > 0 && (
                    <div className="flex gap-1.5 overflow-hidden text-[9px] font-bold text-blue-500 flex-wrap">
                      {item.hashtags.map((h, idx) => (
                        <span key={idx}>#{h}</span>
                      ))}
                    </div>
                  )}

                  {/* engagement score line */}
                  <div className="flex items-center justify-between pt-2 mt-1 border-t border-gray-50 select-none">
                    <span className="text-[8px] text-gray-400 font-semibold font-mono uppercase">Engagement</span>
                    <div className="flex items-center gap-1 text-[8px] font-black font-mono text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                      <TrendingUp className="w-2.5 h-2.5" />
                      <span>Score: {item.engagement_score.toFixed(1)}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. Load More / Infinite Scroll Controller */}
      {page < totalPages && (
        <div className="flex justify-center pt-4 select-none">
          <button
            onClick={loadMoreItems}
            disabled={loadingFeed}
            className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-xs font-black rounded-2xl transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {loadingFeed ? (
              <>
                <div className="w-4 h-4 border-2 border-gray-200 border-t-gray-700 rounded-full animate-spin" />
                <span>Loading Discovery board...</span>
              </>
            ) : (
              <>
                <span>Load More Discovery Content</span>
                <ArrowRight className="h-4 w-4 text-gray-400" />
              </>
            )}
          </button>
        </div>
      )}

      {/* 7. Lightbox Modal Overlay (Quick Preview Details) */}
      <AnimatePresence>
        {activeItemDetails && (
          <div 
            className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
            onClick={() => setActiveItemDetails(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[28px] w-full max-w-2xl overflow-hidden border border-gray-150 shadow-2xl flex flex-col md:flex-row max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Media Section */}
              <div className="md:w-1/2 bg-black flex items-center justify-center relative min-h-[220px] md:min-h-0">
                {activeItemDetails.is_reel ? (
                  // Mock reels visualization
                  <div className="absolute inset-0 bg-gradient-to-br from-[#0b0c16] to-[#040507] p-6 text-white flex flex-col justify-between">
                    <span className="self-start px-2.5 py-1 bg-blue-600 text-white text-[8px] font-black rounded-lg uppercase tracking-wider">
                      🎬 Cinematic Reel Playing
                    </span>
                    
                    <div className="flex flex-col gap-2 items-center justify-center flex-1">
                      <Compass className="w-12 h-12 text-blue-500 animate-spin-slow" />
                      <p className="text-xs font-black tracking-widest text-blue-400 animate-pulse uppercase">AI GENERATIVE STREAM</p>
                    </div>

                    <div>
                      <p className="text-[10px] font-bold text-gray-400">Duration: {activeItemDetails.reel_duration || 15} seconds</p>
                      <p className="text-[10px] font-bold text-gray-400 mt-1">Total views tracked: {activeItemDetails.view_count}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    {activeItemDetails.image_url ? (
                      <img 
                        src={activeItemDetails.image_url} 
                        className="w-full h-full object-contain" 
                        alt="Post Detail"
                      />
                    ) : (
                      <div className="p-6 text-white text-xs font-medium italic text-center text-gray-400">
                        "{activeItemDetails.content}"
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Information & Comments Column */}
              <div className="md:w-1/2 flex flex-col h-[50vh] md:h-auto">
                {/* Header */}
                <div className="p-4 border-b border-gray-150 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <img 
                      src={activeItemDetails.profile_picture_url} 
                      className="w-8 h-8 rounded-full object-cover border border-gray-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p 
                        onClick={() => {
                          setActiveItemDetails(null);
                          onUserClick(activeItemDetails.user_id);
                        }}
                        className="text-xs font-black text-gray-900 hover:underline cursor-pointer"
                      >
                        @{activeItemDetails.username}
                      </p>
                      <p className="text-[8px] text-gray-400 font-semibold font-mono">
                        {new Date(activeItemDetails.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  
                  <button 
                    onClick={() => setActiveItemDetails(null)}
                    className="p-1 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-900"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>

                {/* Content */}
                <div className="p-4 border-b border-gray-100 shrink-0">
                  <p className="text-[11px] text-gray-700 leading-relaxed font-medium">
                    {activeItemDetails.content}
                  </p>
                  
                  {/* Quick Action buttons */}
                  <div className="flex items-center gap-4 mt-4">
                    <button
                      onClick={handleLightboxLike}
                      className="flex items-center gap-1.5 hover:scale-105 transition-transform"
                    >
                      <Heart className={`h-4.5 w-4.5 ${activeItemDetails.has_liked ? 'fill-red-500 stroke-red-500 animate-pulse' : 'text-gray-500'}`} />
                      <span className="text-[10px] font-black text-gray-500 font-mono">{activeItemDetails.like_count}</span>
                    </button>

                    <div className="flex items-center gap-1.5 text-gray-500">
                      <MessageCircle className="h-4.5 w-4.5" />
                      <span className="text-[10px] font-black text-gray-500 font-mono">{activeItemDetails.comment_count}</span>
                    </div>

                    <div className="flex items-center gap-1 text-[8px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md font-mono">
                      <span>ENGAGEMENT: {activeItemDetails.engagement_score.toFixed(1)}</span>
                    </div>
                  </div>
                </div>

                {/* Comments scroll list */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-0">
                  {loadingLightboxComments ? (
                    <div className="flex justify-center py-6">
                      <div className="w-5 h-5 border-2 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
                    </div>
                  ) : lightboxComments.length === 0 ? (
                    <div className="text-center py-6 text-[10px] text-gray-400 font-medium">
                      No comments yet on this discovery item.
                    </div>
                  ) : (
                    lightboxComments.map((comment) => (
                      <div key={comment.id} className="flex gap-2">
                        <img 
                          src={comment.profile_picture_url} 
                          className="w-6 h-6 rounded-full object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="flex-1 min-w-0 bg-gray-50 p-2 rounded-xl">
                          <div className="flex items-center justify-between mb-0.5">
                            <span 
                              onClick={() => {
                                setActiveItemDetails(null);
                                onUserClick(comment.user_id);
                              }}
                              className="text-[9px] font-black text-gray-900 hover:underline cursor-pointer"
                            >
                              @{comment.username}
                            </span>
                            <span className="text-[7px] text-gray-400 font-mono">
                              {new Date(comment.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-[9.5px] text-gray-600 leading-relaxed break-words">
                            {comment.content}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Post comment input form */}
                <form 
                  onSubmit={handleLightboxAddComment}
                  className="p-3 border-t border-gray-150 bg-gray-50 flex gap-2 shrink-0"
                >
                  <input
                    type="text"
                    placeholder="Write a comment..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="flex-1 text-xs px-3 py-2 bg-white border border-gray-200 rounded-lg outline-none focus:border-blue-500 font-medium"
                  />
                  <button
                    type="submit"
                    disabled={!newCommentText.trim()}
                    className="px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Send
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
