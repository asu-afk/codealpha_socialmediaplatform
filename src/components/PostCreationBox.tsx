import { useState, useRef, DragEvent, ChangeEvent, FormEvent } from 'react';
import { Image, X, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { Post } from '../types.js';

interface PostCreationBoxProps {
  onPostCreated: (newPost: Post) => void;
  user: { username: string; profile_picture_url: string } | null;
}

export default function PostCreationBox({ onPostCreated, user }: PostCreationBoxProps) {
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!user) return null;

  // Convert File to Base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const processImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size exceeds 5MB.', 'error');
      return;
    }

    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processImage(e.target.files[0]);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processImage(e.dataTransfer.files[0]);
    }
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !imageFile) {
      showToast('Please add some text or an image to post.', 'error');
      return;
    }
    if (content.length > 500) {
      showToast('Post length exceeds the 500 character limit.', 'error');
      return;
    }

    setIsUploading(true);
    try {
      let imageUrl: string | null = null;

      // 1. Upload image if exists
      if (imageFile && imagePreview) {
        const cleanBase64 = imagePreview.replace(/^data:image\/\w+;base64,/, "");
        const uploadResult = await api.uploadFile(imageFile.name, cleanBase64);
        imageUrl = uploadResult.url;
      }

      // 2. Create Post
      const newPost = await api.createPost(content, imageUrl);
      
      onPostCreated(newPost);
      setContent('');
      clearImage();
      showToast('Your post has been shared!', 'success');
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Failed to publish post. Please try again.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const remainingChars = 500 - content.length;

  return (
    <div 
      className={`bg-white rounded-2xl border transition-all duration-300 p-5 ${
        isDragging 
          ? 'border-blue-500 bg-blue-50/20 scale-[0.99] shadow-inner' 
          : 'border-gray-100 shadow-sm shadow-gray-50'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      id="post-creation-box"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex gap-3 items-start">
          <img
            src={user.profile_picture_url}
            alt={user.username}
            className="h-10 w-10 rounded-full object-cover shrink-0 border border-gray-100"
            referrerPolicy="no-referrer"
          />
          <div className="flex-1">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={`What's on your mind, @${user.username}?`}
              className="w-full text-sm text-gray-800 placeholder-gray-400 bg-transparent border-0 outline-0 resize-none min-h-[80px] py-1.5 focus:ring-0 focus:outline-none"
              maxLength={520}
              disabled={isUploading}
              id="post-input-textarea"
            />
          </div>
        </div>

        {/* Image Preview Area */}
        {imagePreview && (
          <div className="relative rounded-xl overflow-hidden bg-gray-50 border border-gray-100 max-h-[300px]" id="post-image-preview-container">
            <img
              src={imagePreview}
              alt="Uploaded staging preview"
              className="w-full h-full max-h-[300px] object-cover"
            />
            <button
              type="button"
              onClick={clearImage}
              className="absolute top-3 right-3 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors cursor-pointer"
              aria-label="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 pt-3.5 mt-1">
          {/* Action buttons */}
          <div className="flex items-center gap-1.5">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
              id="post-image-file-input"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="flex items-center gap-2 px-3.5 py-2 hover:bg-gray-50 active:bg-gray-100 text-gray-500 hover:text-blue-600 rounded-xl text-xs font-semibold transition-all cursor-pointer"
              id="post-add-image-btn"
            >
              <Image className="h-4.5 w-4.5 text-blue-500" />
              <span>Add Photo</span>
            </button>
          </div>

          {/* Char counter and Publish button */}
          <div className="flex items-center gap-4">
            <span 
              className={`text-xs font-bold font-mono transition-colors ${
                remainingChars < 0 
                  ? 'text-rose-500' 
                  : remainingChars < 50 
                  ? 'text-amber-500' 
                  : 'text-gray-400'
              }`}
              id="char-counter"
            >
              {remainingChars}
            </span>
            <button
              type="submit"
              disabled={isUploading || (!content.trim() && !imageFile) || remainingChars < 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold tracking-wide transition-all flex items-center gap-1.5 cursor-pointer ${
                isUploading || (!content.trim() && !imageFile) || remainingChars < 0
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 active:scale-98 text-white shadow-md shadow-blue-100'
              }`}
              id="post-publish-submit-btn"
            >
              {isUploading ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-current" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Sharing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Share Post</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
