import { useState, useEffect } from 'react';
import { api, getStoredUser, setStoredUser, removeToken, removeStoredUser } from './api.js';
import { User } from './types.js';

// Components
import Navigation from './components/Navigation.js';
import SuggestionsSidebar from './components/SuggestionsSidebar.js';
import FeedView from './components/FeedView.js';
import ExploreView from './components/ExploreView.js';
import ReelsView from './components/ReelsView.js';
import ProfileView from './components/ProfileView.js';
import LoginView from './components/LoginView.js';
import RegisterView from './components/RegisterView.js';
import { ToastContainer, showToast } from './components/Toast.js';

export default function App() {
  const [user, setUser] = useState<User | null>(getStoredUser());
  const [isRegistering, setIsRegistering] = useState(false);
  const [activeTab, setActiveTab] = useState<'feed' | 'discover' | 'reels' | 'profile'>('feed');
  const [selectedProfileId, setSelectedProfileId] = useState<number | 'me'>('me');
  const [loadingSession, setLoadingSession] = useState(false);

  // 1. Verify session on mount / token change
  useEffect(() => {
    const verifySession = async () => {
      const storedUser = getStoredUser();
      if (!storedUser) return;
      
      setLoadingSession(true);
      try {
        // Fetch current profile stats and details to confirm token validity
        const profile = await api.getUserProfile('me');
        setUser(profile);
        setStoredUser(profile);
      } catch (err) {
        // If token invalid, clean up local cache
        removeToken();
        removeStoredUser();
        setUser(null);
      } finally {
        setLoadingSession(false);
      }
    };

    verifySession();

    // Listen for authentication expired triggers (401 responses)
    const handleAuthExpired = () => {
      setUser(null);
      setIsRegistering(false);
      showToast('Your session has expired. Please sign in again.', 'info');
    };

    window.addEventListener('auth_expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth_expired', handleAuthExpired);
    };
  }, []);

  const handleLoginSuccess = (loggedInUser: User) => {
    setUser(loggedInUser);
    setActiveTab('feed');
    setSelectedProfileId('me');
  };

  const handleLogout = () => {
    api.logout();
    setUser(null);
    setIsRegistering(false);
    showToast('Signed out successfully. See you soon!', 'success');
  };

  const handleUserClick = (userId: number) => {
    if (user && userId === user.id) {
      setSelectedProfileId('me');
    } else {
      setSelectedProfileId(userId);
    }
    setActiveTab('profile');
    // Scroll window back to top on navigation
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProfileUpdate = (updatedUser: User) => {
    setUser(updatedUser);
    setStoredUser(updatedUser);
  };

  // Navigating to profile resets target profile to 'me' if selected
  const handleSetTab = (tab: 'feed' | 'discover' | 'reels' | 'profile') => {
    if (tab === 'profile') {
      setSelectedProfileId('me');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Loading indicator for token checks
  if (loadingSession) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-3" id="app-loading-state">
        <svg className="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        <span className="text-xs text-gray-500 font-semibold tracking-wide">Securing connection...</span>
      </div>
    );
  }

  // Not Logged In Layouts
  if (!user) {
    return (
      <>
        {isRegistering ? (
          <RegisterView
            onRegisterSuccess={handleLoginSuccess}
            onSwitchToLogin={() => setIsRegistering(false)}
          />
        ) : (
          <LoginView
            onLoginSuccess={handleLoginSuccess}
            onSwitchToRegister={() => setIsRegistering(true)}
          />
        )}
        <ToastContainer />
      </>
    );
  }

  // Authenticated Social Grid Layout
  return (
    <div className="bg-[#F0F2F5] min-h-screen flex text-gray-800 font-sans select-none" id="app-authenticated-root">
      {/* Container holding multi-column layout */}
      <div className="w-full max-w-7xl mx-auto flex min-h-screen">
        
        {/* 1. Left Sidebar Navigation Column */}
        <Navigation
          activeTab={activeTab}
          setActiveTab={handleSetTab}
          user={user}
          onLogout={handleLogout}
        />

        {/* 2. Main Center Timeline Column */}
        <main 
          className="flex-1 min-w-0 bg-white border-r border-gray-200 md:border-l px-4 py-6 md:p-8 pb-24 md:pb-8 overflow-y-auto min-h-screen"
          aria-label="Main content feed"
        >
          {activeTab === 'feed' && (
            <FeedView 
              loggedInUser={user} 
              onUserClick={handleUserClick} 
            />
          )}

          {activeTab === 'discover' && (
            <ExploreView 
              onUserClick={handleUserClick} 
              loggedInUser={user} 
            />
          )}

          {activeTab === 'reels' && (
            <ReelsView 
              loggedInUser={user} 
              onUserClick={handleUserClick}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              userId={selectedProfileId}
              loggedInUser={user}
              onProfileUpdated={handleProfileUpdate}
              onUserClick={handleUserClick}
            />
          )}
        </main>

        {/* 3. Right Sidebar Recommendations Column */}
        <SuggestionsSidebar
          onUserClick={handleUserClick}
          loggedInUser={user}
        />

      </div>

      {/* Global Notifications Container */}
      <ToastContainer />
    </div>
  );
}
