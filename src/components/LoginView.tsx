import { useState, FormEvent } from 'react';
import { Mail, Lock, LogIn, Heart, Eye, EyeOff } from 'lucide-react';
import { api, setToken, setStoredUser } from '../api.js';
import { showToast } from './Toast.js';
import { User } from '../types.js';

interface LoginViewProps {
  onLoginSuccess: (user: User) => void;
  onSwitchToRegister: () => void;
}

export default function LoginView({ onLoginSuccess, onSwitchToRegister }: LoginViewProps) {
  const [loginIdentifier, setLoginIdentifier] = useState(''); // email or username
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!loginIdentifier.trim() || !password) {
      showToast('Please fill out all fields.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.login(loginIdentifier.trim(), password);
      
      // Store token and user
      setToken(response.token);
      setStoredUser(response.user);
      
      showToast(response.message || 'Logged in successfully!', 'success');
      onLoginSuccess(response.user);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Login failed. Please check your credentials.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center p-4" id="login-container">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col gap-6" id="login-card">
        {/* App Logo */}
        <div className="flex flex-col items-center gap-3 text-center select-none">
          <div className="w-12 h-12 bg-[#0066FF] rounded-2xl flex items-center justify-center text-white font-black text-3xl shadow-lg shadow-blue-200">
            C
          </div>
          <h1 className="font-black text-2xl tracking-tight text-gray-900 mt-2 font-display">
            Connect<span className="text-[#0066FF]">Mini</span>
          </h1>
          <p className="text-xs text-gray-400 font-semibold max-w-[280px]">
            Sign in to start sharing, discovering, and connecting
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Email/Username */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-id-input" className="text-xs font-extrabold text-gray-800">Email or Username</label>
            <div className="relative flex items-center">
              <Mail className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="login-id-input"
                type="text"
                placeholder="you@example.com or username"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400"
              />
            </div>
          </div>

          {/* Password */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password-input" className="text-xs font-extrabold text-gray-800">Password</label>
            </div>
            <div className="relative flex items-center">
              <Lock className="absolute left-3.5 h-4.5 w-4.5 text-gray-400" />
              <input
                id="login-password-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs pl-11 pr-11 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all font-semibold text-gray-800 placeholder-gray-400 font-sans"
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

          {/* Remember Me */}
          <div className="flex items-center justify-between mt-1 px-1">
            <label className="flex items-center gap-2 text-xs text-gray-500 font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isSubmitting}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500/30"
              />
              <span>Remember Me</span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-100 disabled:text-gray-400 active:scale-98 text-white rounded-2xl text-xs font-bold tracking-wide shadow-md shadow-blue-100 flex items-center justify-center gap-2 cursor-pointer transition-all"
            id="login-submit-btn"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative flex items-center justify-center border-t border-gray-100 pt-5 mt-2">
          <p className="text-xs text-gray-400 font-semibold">
            New to ConnectMini?{' '}
            <button
              onClick={onSwitchToRegister}
              disabled={isSubmitting}
              className="text-blue-600 hover:text-blue-700 hover:underline font-extrabold cursor-pointer transition-colors"
              id="switch-to-register-btn"
            >
              Create Account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
