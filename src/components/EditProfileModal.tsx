import { useState, useRef, ChangeEvent, FormEvent } from 'react';
import { motion } from 'motion/react';
import { X, Upload, Check, Link2 } from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { User } from '../types.js';

interface EditProfileModalProps {
  user: User;
  onClose: () => void;
  onProfileUpdated: (updatedUser: User) => void;
}

// Creative preset avatars for users to quickly choose from
const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
];

export default function EditProfileModal({ user, onClose, onProfileUpdated }: EditProfileModalProps) {
  const [bio, setBio] = useState(user.bio || '');
  const [pfpUrl, setPfpUrl] = useState(user.profile_picture_url || '');
  const [pfpMethod, setPfpMethod] = useState<'preset' | 'upload' | 'url'>('preset');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith('image/')) {
        showToast('Only image files are allowed.', 'error');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast('Image must be under 5MB.', 'error');
        return;
      }

      setIsSaving(true);
      try {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async () => {
          const base64 = reader.result as string;
          const cleanBase64 = base64.replace(/^data:image\/\w+;base64,/, "");
          const res = await api.uploadFile(file.name, cleanBase64);
          setPfpUrl(res.url);
          showToast('Image uploaded successfully!', 'success');
        };
      } catch (err: any) {
        showToast('Failed to upload image.', 'error');
      } finally {
        setIsSaving(false);
      }
    }
  };

  const applyCustomUrl = () => {
    if (!customUrlInput.trim()) return;
    if (!customUrlInput.startsWith('http://') && !customUrlInput.startsWith('https://')) {
      showToast('Please enter a valid HTTP/HTTPS URL.', 'error');
      return;
    }
    setPfpUrl(customUrlInput.trim());
    showToast('Profile image URL applied!', 'success');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (bio.length > 256) {
      showToast('Bio exceeds 256 characters.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await api.updateUserProfile(user.id, bio.trim(), pfpUrl);
      onProfileUpdated({
        ...user,
        bio: updated.user.bio,
        profile_picture_url: updated.user.profile_picture_url,
      });
      showToast('Profile updated successfully!', 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const remainingChars = 256 - bio.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        id="modal-backdrop"
      />

      {/* Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ type: 'spring', duration: 0.3 }}
        className="relative bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-100 overflow-hidden z-10"
        id="edit-profile-modal"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900">Edit Profile</h2>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-900 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 flex flex-col gap-6">
          {/* Avatar Edit Area */}
          <div className="flex flex-col gap-3">
            <span className="text-xs font-extrabold text-gray-900">Profile Picture</span>
            
            <div className="flex items-center gap-5">
              <img
                src={pfpUrl}
                alt="Profile staging avatar"
                className="h-16 w-16 rounded-full object-cover border border-gray-200 shadow-md bg-gray-50 shrink-0"
                referrerPolicy="no-referrer"
              />
              
              {/* Profile Pic Selection Methods */}
              <div className="flex bg-gray-50 border border-gray-100 p-0.5 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setPfpMethod('preset')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    pfpMethod === 'preset' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Gallery
                </button>
                <button
                  type="button"
                  onClick={() => setPfpMethod('upload')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    pfpMethod === 'upload' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Upload
                </button>
                <button
                  type="button"
                  onClick={() => setPfpMethod('url')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    pfpMethod === 'url' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  URL
                </button>
              </div>
            </div>

            {/* Presets Gallery */}
            {pfpMethod === 'preset' && (
              <div className="grid grid-cols-6 gap-3.5 mt-2 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                {PRESET_AVATARS.map((url, i) => {
                  const isSelected = pfpUrl === url;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPfpUrl(url)}
                      className="relative rounded-full overflow-hidden h-10 w-10 border border-white hover:border-blue-500 transition-all cursor-pointer group"
                    >
                      <img src={url} alt={`Preset avatar ${i + 1}`} className="h-full w-full object-cover" />
                      {isSelected && (
                        <div className="absolute inset-0 bg-blue-600/60 flex items-center justify-center">
                          <Check className="h-3.5 w-3.5 text-white stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom File Upload */}
            {pfpMethod === 'upload' && (
              <div className="mt-2 bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-5 flex flex-col items-center justify-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSaving}
                  className="px-4 py-2 bg-white hover:bg-gray-100 border border-gray-150 rounded-xl text-xs font-bold text-gray-700 flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>Choose Image File</span>
                </button>
                <span className="text-[10px] text-gray-400">Supports JPG, PNG, WebP (Max 5MB)</span>
              </div>
            )}

            {/* Image URL Input */}
            {pfpMethod === 'url' && (
              <div className="mt-2 flex gap-2">
                <div className="relative flex-1 flex items-center">
                  <Link2 className="absolute left-3 h-4 w-4 text-gray-400" />
                  <input
                    type="url"
                    placeholder="https://example.com/avatar.png"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    className="w-full text-xs pl-10 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={applyCustomUrl}
                  className="px-4 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0 transition-transform"
                >
                  Apply
                </button>
              </div>
            )}
          </div>

          {/* Bio Text Input Area */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="modal-bio-textarea" className="text-xs font-extrabold text-gray-900">Bio Description</label>
              <span 
                className={`text-[10px] font-bold font-mono ${
                  remainingChars < 0 ? 'text-rose-500' : 'text-gray-400'
                }`}
              >
                {remainingChars} characters left
              </span>
            </div>
            <textarea
              id="modal-bio-textarea"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell other users a bit about yourself..."
              className="w-full text-sm p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 h-28 resize-none"
              maxLength={256}
              disabled={isSaving}
            />
          </div>

          {/* Save/Cancel Buttons */}
          <div className="flex items-center justify-end gap-3.5 border-t border-gray-100 pt-5 mt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 hover:bg-gray-100 text-gray-600 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || remainingChars < 0}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-100 disabled:text-gray-400 active:scale-98 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-100"
            >
              {isSaving ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-current" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
