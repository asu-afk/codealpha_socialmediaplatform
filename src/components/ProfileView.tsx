import { useState, useEffect } from 'react';
import { Settings, UserPlus, UserMinus, Grid, Users, UserCheck, Calendar } from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import PostCard from './PostCard.js';
import EditProfileModal from './EditProfileModal.js';
import { User, Post, Follower } from '../types.js';
import { AnimatePresence } from 'motion/react';

interface ProfileViewProps {
  userId: number | 'me';
  loggedInUser: User | null;
  onProfileUpdated: (updatedUser: User) => void;
  onUserClick: (userId: number) => void;
}

export default function ProfileView({ userId, loggedInUser, onProfileUpdated, onUserClick }: ProfileViewProps) {
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'posts' | 'followers' | 'following'>('posts');
  
  // Tab states
  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [loadingFollowers, setLoadingFollowers] = useState(false);
  const [following, setFollowing] = useState<Follower[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);

  const [isFollowing, setIsFollowing] = useState(false);
  const [loadingFollowAction, setLoadingFollowAction] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const targetId = userId === 'me' ? loggedInUser?.id : userId;
      if (!targetId) return;

      const userProfile = await api.getUserProfile(targetId);
      setProfile(userProfile);

      // Check if logged-in user follows this user
      if (loggedInUser && targetId !== loggedInUser.id) {
        const followStatus = await api.checkIsFollowing(targetId);
        setIsFollowing(followStatus.is_following);
      }
    } catch (err: any) {
      showToast('User profile not found.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchPosts = async () => {
    const targetId = userId === 'me' ? loggedInUser?.id : userId;
    if (!targetId) return;
    setLoadingPosts(true);
    try {
      const data = await api.getUserPosts(targetId, 1);
      setPosts(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPosts(false);
    }
  };

  const fetchFollowersList = async () => {
    const targetId = userId === 'me' ? loggedInUser?.id : userId;
    if (!targetId) return;
    setLoadingFollowers(true);
    try {
      const data = await api.getFollowers(targetId);
      setFollowers(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingFollowers(false);
    }
  };

  const fetchFollowingList = async () => {
    const targetId = userId === 'me' ? loggedInUser?.id : userId;
    if (!targetId) return;
    setLoadingFollowing(true);
    try {
      const data = await api.getFollowing(targetId);
      setFollowing(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingFollowing(false);
    }
  };

  // Trigger loading when userId changes
  useEffect(() => {
    fetchProfile();
    setActiveTab('posts');
  }, [userId, loggedInUser]);

  // Trigger tab data fetching
  useEffect(() => {
    if (!profile) return;
    if (activeTab === 'posts') {
      fetchPosts();
    } else if (activeTab === 'followers') {
      fetchFollowersList();
    } else if (activeTab === 'following') {
      fetchFollowingList();
    }
  }, [activeTab, profile]);

  const handleFollowToggle = async () => {
    if (!loggedInUser || !profile) {
      showToast('Please login to follow creators.', 'info');
      return;
    }

    setLoadingFollowAction(true);
    const originalFollowingState = isFollowing;
    const originalFollowersCount = profile.stats?.followers || 0;

    // Optimistic state updates
    setIsFollowing(!originalFollowingState);
    setProfile((prev) => {
      if (!prev || !prev.stats) return prev;
      return {
        ...prev,
        stats: {
          ...prev.stats,
          followers: originalFollowingState ? originalFollowersCount - 1 : originalFollowersCount + 1,
        },
      };
    });

    try {
      const res = await api.toggleFollow(profile.id);
      setIsFollowing(res.following);
      
      // Update follow state on backend results
      setProfile((prev) => {
        if (!prev || !prev.stats) return prev;
        return {
          ...prev,
          stats: {
            ...prev.stats,
            followers: res.following ? originalFollowersCount + 1 : Math.max(0, originalFollowersCount - 1),
          },
        };
      });

      showToast(
        res.following ? `Followed @${profile.username}` : `Unfollowed @${profile.username}`,
        'success'
      );

      // Dispatch global follow synchronizer
      window.dispatchEvent(
        new CustomEvent('user-follow-update', {
          detail: { userId: profile.id, following: res.following },
        })
      );
    } catch (err: any) {
      // Revert on error
      setIsFollowing(originalFollowingState);
      setProfile((prev) => {
        if (!prev || !prev.stats) return prev;
        return {
          ...prev,
          stats: { ...prev.stats, followers: originalFollowersCount },
        };
      });
      showToast(err.message || 'Failed to update follow status.', 'error');
    } finally {
      setLoadingFollowAction(false);
    }
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    // Decrement posts stat count
    setProfile((prev) => {
      if (!prev || !prev.stats) return prev;
      return {
        ...prev,
        stats: { ...prev.stats, posts: Math.max(0, prev.stats.posts - 1) },
      };
    });
  };

  const handleLocalProfileUpdated = (updatedUser: User) => {
    // 1. Sync React context user state
    onProfileUpdated(updatedUser);
    // 2. Sync local profile states
    setProfile((prev) => {
      if (!prev) return updatedUser;
      return {
        ...prev,
        bio: updatedUser.bio,
        profile_picture_url: updatedUser.profile_picture_url,
      };
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-6" id="profile-view-loading">
        <div className="h-44 bg-gray-100 rounded-3xl animate-pulse" />
        <div className="flex flex-col gap-4 px-4 sm:px-0">
          <div className="h-6 bg-gray-100 rounded w-1/4 animate-pulse" />
          <div className="h-4 bg-gray-150 rounded w-1/3 animate-pulse" />
          <div className="h-10 bg-gray-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white border border-gray-150 rounded-3xl p-10 text-center text-gray-500" id="profile-not-found">
        <p className="text-sm font-bold">User profile not found or does not exist.</p>
      </div>
    );
  }

  const isOwnProfile = loggedInUser && loggedInUser.id === profile.id;
  
  // Format joining date
  const joinDate = profile.created_at
    ? new Date(profile.created_at.replace(' ', 'T') + 'Z').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : 'Unknown date';

  return (
    <div className="flex flex-col gap-6" id={`profile-view-${profile.id}`}>
      {/* 1. Header Card (Covers and overlapping avatar) */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm shadow-gray-50 overflow-hidden flex flex-col">
        {/* Cover Splash */}
        <div 
          className="h-36 sm:h-44 bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 relative"
          id="profile-cover-background"
        >
          {/* Subtle design elements */}
          <div className="absolute inset-0 bg-black/10" />
          <div className="absolute bottom-3 right-4 bg-white/20 backdrop-blur-md px-3 py-1 text-[10px] font-bold text-white rounded-full flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            <span>Joined {joinDate}</span>
          </div>
        </div>

        {/* User Info Block */}
        <div className="px-5 pb-5 pt-4 flex flex-col gap-4 relative">
          {/* Overlapping Avatar */}
          <div className="absolute -top-12 left-5 shrink-0">
            <img
              src={profile.profile_picture_url}
              alt={profile.username}
              className="h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover border-4 border-white shadow-md bg-white"
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Action Row */}
          <div className="flex justify-end h-8">
            {isOwnProfile ? (
              <button
                onClick={() => setShowEditModal(true)}
                className="px-4 py-2 hover:bg-gray-50 border border-gray-150 text-gray-600 hover:text-gray-900 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm active:scale-98"
                id="profile-edit-trigger-btn"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Edit Profile</span>
              </button>
            ) : (
              <button
                onClick={handleFollowToggle}
                disabled={loadingFollowAction}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm active:scale-98 ${
                  isFollowing
                    ? 'bg-white hover:bg-rose-50 border border-gray-200 text-gray-500 hover:text-rose-600'
                    : 'bg-blue-600 border-blue-600 hover:bg-blue-700 text-white shadow-blue-100'
                }`}
                id="profile-follow-toggle-btn"
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Follow</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Bio text */}
          <div className="mt-2.5 min-w-0">
            <h2 className="text-lg font-black text-gray-900 tracking-tight leading-none">@{profile.username}</h2>
            <p className="text-xs text-gray-400 mt-1 truncate">{profile.email}</p>
            <p className="text-sm text-gray-700 leading-relaxed mt-3 whitespace-pre-wrap select-text break-words">
              {profile.bio || "Hello, I am using ConnectMini social platform!"}
            </p>
          </div>

          {/* Stats Bar (Post/Follower/Following counts) */}
          <div className="grid grid-cols-3 border-t border-gray-50 pt-4 text-center mt-1">
            <button
              onClick={() => setActiveTab('posts')}
              className={`flex flex-col items-center py-1 transition-colors rounded-xl cursor-pointer ${
                activeTab === 'posts' ? 'bg-gray-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50/50'
              }`}
            >
              <span className="text-sm font-black font-mono">{profile.stats?.posts || 0}</span>
              <span className="text-[10px] font-bold tracking-wide uppercase text-gray-400">Posts</span>
            </button>
            <button
              onClick={() => setActiveTab('followers')}
              className={`flex flex-col items-center py-1 transition-colors rounded-xl cursor-pointer ${
                activeTab === 'followers' ? 'bg-gray-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50/50'
              }`}
            >
              <span className="text-sm font-black font-mono">{profile.stats?.followers || 0}</span>
              <span className="text-[10px] font-bold tracking-wide uppercase text-gray-400">Followers</span>
            </button>
            <button
              onClick={() => setActiveTab('following')}
              className={`flex flex-col items-center py-1 transition-colors rounded-xl cursor-pointer ${
                activeTab === 'following' ? 'bg-gray-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50/50'
              }`}
            >
              <span className="text-sm font-black font-mono">{profile.stats?.following || 0}</span>
              <span className="text-[10px] font-bold tracking-wide uppercase text-gray-400">Following</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Sub-tab Content Feed lists */}
      <div className="flex flex-col gap-4" id="profile-subtab-contents">
        {/* Posts Tab */}
        {activeTab === 'posts' && (
          <div className="flex flex-col gap-5">
            <h3 className="text-xs font-extrabold text-gray-400 tracking-wider uppercase flex items-center gap-1.5 px-1 font-mono">
              <Grid className="h-4 w-4 text-blue-500" />
              Timeline Posts
            </h3>

            {loadingPosts && posts.length === 0 ? (
              <div className="flex justify-center py-10">
                <svg className="animate-spin h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white p-12 text-center text-gray-400 border border-gray-100 rounded-3xl">
                <p className="text-xs font-bold">This timeline is empty.</p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  loggedInUser={loggedInUser}
                  onDelete={handlePostDeleted}
                  onUserClick={onUserClick}
                />
              ))
            )}
          </div>
        )}

        {/* Followers Tab */}
        {activeTab === 'followers' && (
          <div className="flex flex-col gap-4">
            <h3 className="text-xs font-extrabold text-gray-400 tracking-wider uppercase flex items-center gap-1.5 px-1 font-mono">
              <Users className="h-4 w-4 text-emerald-500" />
              Followers
            </h3>

            {loadingFollowers ? (
              <div className="flex justify-center py-10">
                <svg className="animate-spin h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
            ) : followers.length === 0 ? (
              <div className="bg-white p-10 text-center text-gray-400 border border-gray-100 rounded-3xl">
                <p className="text-xs font-bold">No followers yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {followers.map((follower) => (
                  <div
                    key={follower.id}
                    onClick={() => onUserClick(follower.id)}
                    className="flex items-center gap-3 bg-white p-4 rounded-2xl border border-gray-100 cursor-pointer hover:border-blue-200 transition-all active:scale-99"
                  >
                    <img
                      src={follower.profile_picture_url}
                      alt={follower.username}
                      className="h-10 w-10 rounded-full object-cover shadow-sm border border-gray-100"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-gray-900">@{follower.username}</p>
                      <p className="text-[10px] text-gray-400 truncate max-w-[150px]">{follower.bio || 'Developer account'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Following Tab */}
        {activeTab === 'following' && (
          <div className="flex flex-col gap-4">
            <h3 className="text-xs font-extrabold text-gray-400 tracking-wider uppercase flex items-center gap-1.5 px-1 font-mono">
              <UserCheck className="h-4 w-4 text-purple-500" />
              Following
            </h3>

            {loadingFollowing ? (
              <div className="flex justify-center py-10">
                <svg className="animate-spin h-6 w-6 text-blue-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
            ) : following.length === 0 ? (
              <div className="bg-white p-10 text-center text-gray-400 border border-gray-100 rounded-3xl">
                <p className="text-xs font-bold">Not following anyone yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {following.map((followed) => (
                  <div
                    key={followed.id}
                    onClick={() => onUserClick(followed.id)}
                    className="flex items-center gap-3 bg-white p-4 rounded-2xl border border-gray-100 cursor-pointer hover:border-blue-200 transition-all active:scale-99"
                  >
                    <img
                      src={followed.profile_picture_url}
                      alt={followed.username}
                      className="h-10 w-10 rounded-full object-cover shadow-sm border border-gray-100"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-gray-900">@{followed.username}</p>
                      <p className="text-[10px] text-gray-400 truncate max-w-[150px]">{followed.bio || 'Developer account'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Render Edit Profile Dialog */}
      <AnimatePresence>
        {showEditModal && (
          <EditProfileModal
            user={profile}
            onClose={() => setShowEditModal(false)}
            onProfileUpdated={handleLocalProfileUpdated}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
