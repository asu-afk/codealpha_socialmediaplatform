import { Home, Compass, Film, User, LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import { User as UserType } from '../types.js';

interface NavigationProps {
  activeTab: 'feed' | 'discover' | 'reels' | 'profile';
  setActiveTab: (tab: 'feed' | 'discover' | 'reels' | 'profile') => void;
  user: UserType | null;
  onLogout: () => void;
}

export default function Navigation({ activeTab, setActiveTab, user, onLogout }: NavigationProps) {
  if (!user) return null;

  const navItems = [
    { id: 'feed', label: 'Feed', icon: Home },
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'profile', label: 'Profile', icon: User },
  ] as const;

  return (
    <>
      {/* 1. Left Sidebar for Desktop and Tablet */}
      <aside 
        className="hidden md:flex flex-col justify-between w-64 h-screen sticky top-0 border-r border-gray-200 bg-white p-6 shrink-0"
        id="desktop-sidebar"
      >
        <div className="flex flex-col gap-10">
          {/* Logo */}
          <div className="flex items-center gap-3 px-1 select-none">
            <div className="w-10 h-10 bg-[#0066FF] rounded-xl flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-blue-200">
              C
            </div>
            <span className="font-black text-2xl tracking-tight text-gray-900 font-display">
              Connect<span className="text-[#0066FF]">Mini</span>
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-2.5" aria-label="Main sidebar navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-item-${item.id}`}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex items-center gap-4 px-4 py-3.5 rounded-xl text-sm font-bold transition-all duration-200 ${
                    isActive
                      ? 'text-[#0066FF]'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="active-sidebar-pill"
                      className="absolute inset-0 bg-blue-50/70 rounded-xl"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  <Icon className={`relative z-10 h-5 w-5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card & Logout */}
        <div className="flex flex-col gap-4 border-t border-gray-200 pt-6">
          <div 
            className="flex items-center gap-3 px-2 py-1 select-none cursor-pointer hover:bg-gray-50/80 rounded-xl transition-all"
            onClick={() => setActiveTab('profile')}
            id="sidebar-user-card"
          >
            <img
              src={user.profile_picture_url}
              alt={user.username}
              className="h-10 w-10 rounded-full object-cover border border-gray-150 shadow-sm"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-gray-900 truncate">@{user.username}</p>
              <p className="text-xs text-gray-400 truncate">{user.email}</p>
            </div>
          </div>

          <button
            onClick={onLogout}
            id="nav-logout-btn"
            className="flex items-center gap-4 px-4 py-3 rounded-xl text-sm font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
          >
            <LogOut className="h-5 w-5 stroke-[2.5]" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* 2. Bottom Navigation Bar for Mobile */}
      <nav 
        className="md:hidden fixed bottom-0 left-0 right-0 h-16 border-t border-gray-200 bg-white/95 backdrop-blur-md flex justify-around items-center px-4 pb-safe z-40 shadow-lg"
        id="mobile-bottom-navigation"
        aria-label="Mobile bottom navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-item-mobile-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center justify-center py-2 px-5 min-h-[48px] min-w-[48px] rounded-2xl transition-colors ${
                isActive ? 'text-[#0066FF]' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-mobile-pill"
                  className="absolute inset-x-2 inset-y-1 bg-blue-50/80 rounded-xl -z-10"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
              <Icon className={`h-5.5 w-5.5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
              <span className="text-[10px] font-bold mt-0.5 tracking-wide">{item.label}</span>
            </button>
          );
        })}
        <button
          onClick={onLogout}
          id="nav-logout-btn-mobile"
          className="flex flex-col items-center justify-center py-2 px-5 min-h-[48px] min-w-[48px] rounded-2xl text-rose-500 hover:text-rose-700"
        >
          <LogOut className="h-5.5 w-5.5 stroke-2" />
          <span className="text-[10px] font-bold mt-0.5 tracking-wide">Exit</span>
        </button>
      </nav>
    </>
  );
}
