import { useState, FormEvent } from 'react';
import { Mail, Lock, UserPlus, Heart, Eye, EyeOff, User } from 'lucide-react';
import { api, setToken, setStoredUser } from '../api.js';
import { showToast } from './Toast.js';
import { User as UserType } from '../types.js';

interface RegisterViewProps {
  onRegisterSuccess: (user: UserType) => void;
  onSwitchToLogin: () => void;
}

export default function RegisterView({ onRegisterSuccess, onSwitchToLogin }: RegisterViewProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Simple username alphanumeric + underscore validation
  const isValidUsername = (uname: string): boolean => {
    return /^[a-zA-Z0-9_]{3,20}$/.test(uname);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      showToast('Please fill out all fields.', 'error');
      return;
    }

    if (!isValidUsername(username.trim())) {
      showToast('Username must be 3-20 chars and contain only letters, numbers, or underscores.', 'error');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    if (password.length < 8) {
      showToast('Password must be at least 8 characters long.', 'error');
      return;
    }

    if (password !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.register(username.trim(), email.trim(), password);
      
      // Store token and user
      setToken(response.token);
      setStoredUser(response.user);
      
      showToast(response.message || 'Account created successfully!', 'success');
      onRegisterSuccess(response.user);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Registration failed. Username or email might be taken.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center p-4" id="register-container">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col gap-6" id="register-card">
        {/* App Logo */}
        <div className="flex flex-col items-center gap-3 text-center select-none">
          <div className="w-12 h-12 bg-[#0066FF] rounded-2xl flex items-center justify-center text-white font-black text-3xl shadow-lg shadow-blue-200">
            C
          </div>
          <h1 className="font-black text-2xl tracking-tight text-gray-900 mt-2 font-display">
            Connect<span className="text-[#0066FF]">Mini</span>
          </h1>
          <p className="text-xs text-gray-400 font-semibold max-w-[280px]">
            Create a free account to start connecting with other developers
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Username */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-username-input" className="text-xs font-extrabold text-gray-800">Username</label>
            <div className="relative flex items-center">
              <User className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="reg-username-input"
                type="text"
                placeholder="username (e.g., coder_bob)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400"
              />
            </div>
          </div>

          {/* Email */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-email-input" className="text-xs font-extrabold text-gray-800">Email Address</label>
            <div className="relative flex items-center">
              <Mail className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="reg-email-input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400"
              />
            </div>
          </div>

          {/* Password */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-password-input" className="text-xs font-extrabold text-gray-800">Password</label>
            <div className="relative flex items-center">
              <Lock className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="reg-password-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="•••••••• (min 8 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-11 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400 font-sans"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-confirm-password-input" className="text-xs font-extrabold text-gray-800">Confirm Password</label>
            <div className="relative flex items-center">
              <Lock className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="reg-confirm-password-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400 font-sans"
              />
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-100 disabled:text-gray-400 active:scale-98 text-white rounded-2xl text-xs font-bold tracking-wide shadow-md shadow-blue-100 flex items-center justify-center gap-2 cursor-pointer transition-all"
            id="register-submit-btn"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                <span>Create Account</span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative flex items-center justify-center border-t border-gray-100 pt-5 mt-2">
          <p className="text-xs text-gray-400 font-semibold">
            Already have an account?{' '}
            <button
              onClick={onSwitchToLogin}
              disabled={isSubmitting}
              className="text-blue-600 hover:text-blue-700 hover:underline font-extrabold cursor-pointer transition-colors"
              id="switch-to-login-btn"
            >
              Sign In
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
