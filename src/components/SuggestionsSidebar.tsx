import { useState, useEffect } from 'react';
import { Search, UserPlus, UserMinus, TrendingUp, Sparkles, Hash } from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { User } from '../types.js';

interface SuggestionsSidebarProps {
  onUserClick: (userId: number) => void;
  loggedInUser: { id: number; username: string } | null;
}

export default function SuggestionsSidebar({ onUserClick, loggedInUser }: SuggestionsSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestedUsers, setSuggestedUsers] = useState<User[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [followStates, setFollowStates] = useState<Record<number, boolean>>({});

  const fetchSuggestions = async () => {
    if (!loggedInUser) return;
    setLoadingSuggestions(true);
    try {
      const data = await api.getDiscoverUsers();
      setSuggestedUsers(data);
      
      // Initially, all suggested users are NOT followed (by API query definition)
      const initialStates: Record<number, boolean> = {};
      data.forEach((u: User) => {
        initialStates[u.id] = false;
      });
      setFollowStates(initialStates);
    } catch (err) {
      console.error('Error fetching suggestions:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  useEffect(() => {
    fetchSuggestions();

    // Listen to custom follow updates to keep sidebar states in sync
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
      showToast('Please sign in to follow users!', 'info');
      return;
    }

    const currentFollowingState = !!followStates[userId];
    
    // Optimistic UI Update
    setFollowStates((prev) => ({ ...prev, [userId]: !currentFollowingState }));

    try {
      const res = await api.toggleFollow(userId);
      setFollowStates((prev) => ({ ...prev, [userId]: res.following }));
      showToast(
        res.following ? `You followed @${username}` : `You unfollowed @${username}`,
        'success'
      );

      // Dispatch global follow update event to sync feed / profiles
      window.dispatchEvent(
        new CustomEvent('user-follow-update', {
          detail: { userId, following: res.following },
        })
      );
    } catch (err: any) {
      // Revert on error
      setFollowStates((prev) => ({ ...prev, [userId]: currentFollowingState }));
      showToast(err.message || 'Failed to update follow relationship.', 'error');
    }
  };

  // Mock static trending topics for social richness
  const TRENDING_TOPICS = [
    { tag: 'AIStudio', posts: '12.4K posts', category: 'Technology' },
    { tag: 'FullStackDev', posts: '8.2K posts', category: 'Software' },
    { tag: 'ConnectMini', posts: '4.1K posts', category: 'Social MVP' },
    { tag: 'TailwindCSS_V4', posts: '1.8K posts', category: 'Styling' },
    { tag: 'SQLiteFast', posts: '940 posts', category: 'Databases' },
  ];

  return (
    <aside 
      className="hidden lg:flex flex-col gap-6 w-80 h-screen sticky top-0 bg-[#F0F2F5] p-6 shrink-0 border-l border-gray-200 overflow-y-auto"
      id="right-suggestions-sidebar"
    >
      {/* 1. Global Search Box */}
      <div className="relative flex items-center" id="global-search-container">
        <Search className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
        <input
          type="text"
          placeholder="Search creators..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full text-xs pl-10 pr-4 py-3 bg-white border border-gray-200 hover:border-gray-300 rounded-2xl outline-none focus:border-[#0066FF] focus:ring-1 focus:ring-blue-500/20 shadow-sm transition-all font-medium placeholder-gray-400"
          id="global-search-input"
        />
      </div>

      {/* 2. Suggested Creators Section */}
      {loggedInUser && (
        <div className="flex flex-col gap-4 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm" id="suggested-users-section">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-950 tracking-wide uppercase flex items-center gap-1.5 font-display">
              <Sparkles className="h-4 w-4 text-[#0066FF]" />
              Who to Follow
            </h3>
            <button 
              onClick={fetchSuggestions}
              className="text-[10px] font-extrabold text-[#0066FF] hover:text-[#0052CC] transition-colors cursor-pointer"
            >
              Refresh
            </button>
          </div>

          <div className="flex flex-col gap-3.5">
            {loadingSuggestions && suggestedUsers.length === 0 ? (
              <div className="flex justify-center py-4">
                <svg className="animate-spin h-5 w-5 text-[#0066FF]" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
            ) : suggestedUsers.length === 0 ? (
              <p className="text-center py-2 text-xs text-gray-400 font-medium">No active users found.</p>
            ) : (
              suggestedUsers
                .filter(u => u.username.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((user) => {
                  const isFollowing = !!followStates[user.id];
                  return (
                    <div key={user.id} className="flex items-center justify-between gap-2.5" id={`suggested-user-row-${user.id}`}>
                      <button
                        type="button"
                        onClick={() => onUserClick(user.id)}
                        className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer active:scale-98 transition-transform"
                      >
                        <img
                          src={user.profile_picture_url}
                          alt={user.username}
                          className="h-9 w-9 rounded-full object-cover shrink-0 border border-gray-150 shadow-sm"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-gray-900 truncate">@{user.username}</p>
                          <p className="text-[10px] text-gray-400 truncate max-w-[130px]">{user.bio || 'Developer user'}</p>
                        </div>
                      </button>

                      <button
                        onClick={() => handleFollowToggle(user.id, user.username)}
                        className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                          isFollowing
                            ? 'bg-white border-gray-200 hover:bg-rose-50 text-gray-500 hover:text-rose-600'
                            : 'bg-[#0066FF] border-[#0066FF] hover:bg-[#0052CC] text-white shadow-sm shadow-blue-100'
                        }`}
                        aria-label={isFollowing ? `Unfollow @${user.username}` : `Follow @${user.username}`}
                      >
                        {isFollowing ? (
                          <UserMinus className="h-4.5 w-4.5 stroke-[2.5]" />
                        ) : (
                          <UserPlus className="h-4.5 w-4.5 stroke-[2.5]" />
                        )}
                      </button>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      )}

      {/* 3. Trending Topics Section */}
      <div className="flex flex-col gap-4 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm" id="trending-topics-section">
        <h3 className="text-xs font-black text-gray-950 tracking-wide uppercase flex items-center gap-1.5 font-display">
          <TrendingUp className="h-4 w-4 text-emerald-500" />
          Popular Trends
        </h3>

        <div className="flex flex-col gap-3.5">
          {TRENDING_TOPICS.map((topic, i) => (
            <div key={i} className="flex items-start gap-2.5" id={`trending-topic-row-${topic.tag}`}>
              <div className="bg-gray-50 p-2 rounded-xl border border-gray-150 text-gray-500 shrink-0 shadow-sm">
                <Hash className="h-4.5 w-4.5 text-[#0066FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-gray-900 truncate hover:text-[#0066FF] transition-colors cursor-pointer">
                  #{topic.tag}
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-0.5">
                  <span className="font-bold">{topic.category}</span>
                  <span>•</span>
                  <span className="font-medium font-mono">{topic.posts}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
