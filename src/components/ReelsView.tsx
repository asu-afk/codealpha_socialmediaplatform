import React, { useState, useEffect, useRef } from 'react';
import { 
  Film, Heart, MessageCircle, Share2, Play, Pause, Volume2, VolumeX, 
  Plus, X, Send, Eye, RefreshCw, Music, Sparkles, ChevronUp, ChevronDown 
} from 'lucide-react';
import { api } from '../api.js';
import { showToast } from './Toast.js';
import { motion, AnimatePresence } from 'motion/react';

interface ReelsViewProps {
  loggedInUser: { id: number; username: string; profile_picture_url: string } | null;
  onUserClick: (userId: number) => void;
}

interface Reel {
  id: number;
  user_id: number;
  content: string;
  image_url?: string;
  video_url: string;
  is_reel: boolean;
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
}

interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  username: string;
  profile_picture_url: string;
}

export default function ReelsView({ loggedInUser, onUserClick }: ReelsViewProps) {
  const [reels, setReels] = useState<Reel[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  // Interactions
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  // Upload Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [duration, setDuration] = useState(15);
  const [tagsInput, setTagsInput] = useState('');
  const [uploading, setUploading] = useState(false);

  // Video and Canvas references
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewLoggedRefs = useRef<Set<number>>(new Set());
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animationFrameId = useRef<number | null>(null);

  // Load random reels
  const fetchReels = async () => {
    setLoading(true);
    try {
      const data = await api.getDiscoverReels(12);
      setReels(data);
      setCurrentIndex(0);
    } catch (err) {
      console.error('Error fetching reels:', err);
      showToast('Failed to load reels.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReels();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, []);

  const activeReel = reels[currentIndex];

  // Track and increment view duration
  useEffect(() => {
    if (!activeReel) return;
    
    // Reset play state
    setIsPlaying(true);

    // Track views: log view to API after 3 seconds of continuous focus
    if (timerRef.current) clearTimeout(timerRef.current);
    
    if (!viewLoggedRefs.current.has(activeReel.id)) {
      timerRef.current = setTimeout(async () => {
        try {
          const res = await api.recordReelView(activeReel.id, 3);
          viewLoggedRefs.current.add(activeReel.id);
          // Sync state with updated view count
          setReels(prev => prev.map((r, idx) => {
            if (idx === currentIndex) {
              return { ...r, view_count: res.current_view_count };
            }
            return r;
          }));
        } catch (err) {
          console.error('Failed to log reel view:', err);
        }
      }, 3000);
    }

    // Load comments for active reel in background
    if (showComments) {
      loadActiveReelComments();
    }
  }, [currentIndex, reels.length]);

  // Abstract Generative Particle Visualizer for mock or failed video urls
  useEffect(() => {
    if (loading || !activeReel) return;

    // Set up canvas visualizer loop
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.width = canvas.parentElement?.clientWidth || 400;
    let height = canvas.height = canvas.parentElement?.clientHeight || 650;

    // Handle resizing
    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.parentElement?.clientWidth || 400;
      height = canvas.height = canvas.parentElement?.clientHeight || 650;
    };
    window.addEventListener('resize', handleResize);

    // Generate random fluid particles
    const particlesCount = 45;
    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      color: string;
      alpha: number;
      pulseSpeed: number;
    }> = [];

    const vibrantPalette = [
      'rgba(255, 0, 128, ',  // Neon Rose
      'rgba(0, 102, 255, ',  // Vibrant Cobalt
      'rgba(0, 240, 255, ',  // Cyber Cyan
      'rgba(128, 0, 255, ',  // Electric Indigo
      'rgba(255, 215, 0, ',  // Bright Gold
    ];

    for (let i = 0; i < particlesCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 1.8,
        vy: (Math.random() - 0.5) * 1.8,
        radius: Math.random() * 40 + 10,
        color: vibrantPalette[i % vibrantPalette.length],
        alpha: Math.random() * 0.4 + 0.1,
        pulseSpeed: 0.01 + Math.random() * 0.02,
      });
    }

    let angle = 0;

    const draw = () => {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, width, height);

      // Ambient dark space background with neon radial gradients
      const bgGrad = ctx.createRadialGradient(width/2, height/2, 10, width/2, height/2, Math.max(width, height));
      bgGrad.addColorStop(0, '#0d0f19');
      bgGrad.addColorStop(1, '#05060a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Background mesh grid lines (Tech vibe)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw moving atmospheric ambient light particles
      particles.forEach((p, idx) => {
        p.x += p.vx;
        p.y += p.vy;

        // Bounce walls
        if (p.x - p.radius < 0 || p.x + p.radius > width) p.vx *= -1;
        if (p.y - p.radius < 0 || p.y + p.radius > height) p.vy *= -1;

        // Pulse size and glow
        const currentAlpha = p.alpha * (0.6 + Math.sin(angle + idx) * 0.3);
        
        ctx.beginPath();
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
        grad.addColorStop(0, p.color + currentAlpha + ')');
        grad.addColorStop(0.5, p.color + (currentAlpha * 0.4) + ')');
        grad.addColorStop(1, p.color + '0)');
        
        ctx.fillStyle = grad;
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Animated wave frequencies corresponding to "mock audio"
      angle += 0.02;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(0, 102, 255, 0.25)';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < width; i++) {
        const y = height/2 + Math.sin(i * 0.01 + angle * 1.5) * 45 * Math.sin(angle * 0.7);
        if (i === 0) ctx.moveTo(i, y);
        else ctx.lineTo(i, y);
      }
      ctx.stroke();

      // Mirror wave
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255, 0, 128, 0.18)';
      ctx.lineWidth = 2;
      for (let i = 0; i < width; i++) {
        const y = height/2 + Math.cos(i * 0.012 + angle * 1.1) * 35 * Math.cos(angle * 0.4);
        if (i === 0) ctx.moveTo(i, y);
        else ctx.lineTo(i, y);
      }
      ctx.stroke();

      // Draw reel visual metrics overlays on canvas (e.g. rotating logo)
      ctx.save();
      ctx.translate(width - 50, 60);
      ctx.rotate(angle * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      animationFrameId.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, [currentIndex, reels.length, loading]);

  const loadActiveReelComments = async () => {
    if (!activeReel) return;
    setLoadingComments(true);
    try {
      const data = await api.getReelComments(activeReel.id);
      setComments(data);
    } catch (err) {
      console.error('Error fetching reel comments:', err);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleCommentClick = () => {
    setShowComments(!showComments);
    if (!showComments) {
      loadActiveReelComments();
    }
  };

  const handleLikeToggle = async () => {
    if (!activeReel) return;
    if (!loggedInUser) {
      showToast('Please sign in to like reels!', 'info');
      return;
    }

    const previouslyLiked = activeReel.has_liked === 1;
    
    // Optimistic UI Update
    setReels(prev => prev.map((r, idx) => {
      if (idx === currentIndex) {
        return {
          ...r,
          has_liked: previouslyLiked ? 0 : 1,
          like_count: previouslyLiked ? r.like_count - 1 : r.like_count + 1
        };
      }
      return r;
    }));

    try {
      const res = await api.toggleReelLike(activeReel.id);
      // Sync back with real data
      setReels(prev => prev.map((r, idx) => {
        if (idx === currentIndex) {
          return {
            ...r,
            has_liked: res.liked ? 1 : 0,
            like_count: res.like_count
          };
        }
        return r;
      }));
    } catch (err) {
      // Revert optimism on failure
      setReels(prev => prev.map((r, idx) => {
        if (idx === currentIndex) {
          return {
            ...r,
            has_liked: previouslyLiked ? 1 : 0,
            like_count: r.like_count + (previouslyLiked ? 1 : -1)
          };
        }
        return r;
      }));
      showToast('Failed to save like state.', 'error');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReel || !newCommentText.trim()) return;
    if (!loggedInUser) {
      showToast('Please sign in to comment.', 'info');
      return;
    }

    const text = newCommentText.trim();
    setNewCommentText('');

    try {
      const newComment = await api.addReelComment(activeReel.id, text);
      setComments(prev => [newComment, ...prev]);
      
      // Update comment count on parent reel list
      setReels(prev => prev.map((r, idx) => {
        if (idx === currentIndex) {
          return { ...r, comment_count: r.comment_count + 1 };
        }
        return r;
      }));
    } catch (err) {
      showToast('Failed to add comment.', 'error');
    }
  };

  const handleShareClick = async () => {
    if (!activeReel) return;
    try {
      await api.recordReelShare(activeReel.id);
      
      // Copy simulated reel link
      const simulatedUrl = `${window.location.origin}/reels/${activeReel.id}`;
      await navigator.clipboard.writeText(simulatedUrl);
      
      showToast('Reel URL copied to clipboard!', 'success');

      setReels(prev => prev.map((r, idx) => {
        if (idx === currentIndex) {
          return { ...r, share_count: r.share_count + 1 };
        }
        return r;
      }));
    } catch (err) {
      showToast('Failed to copy link.', 'error');
    }
  };

  const handlePrevReel = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setShowComments(false);
    }
  };

  const handleNextReel = () => {
    if (currentIndex < reels.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setShowComments(false);
    } else {
      showToast("You've viewed all current reels! Fetching more...", 'info');
      fetchReels();
    }
  };

  // Video Action Click (Toggle Play/Pause)
  const handleVideoClick = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else {
      // Toggle play for generative particle animation
      setIsPlaying(!isPlaying);
    }
  };

  const handleCreateReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !videoUrl.trim()) {
      showToast('Title and Video URL are required.', 'info');
      return;
    }

    setUploading(true);
    try {
      const tags = tagsInput
        .split(',')
        .map(t => t.trim().replace('#', ''))
        .filter(t => t.length > 0);

      const newReel = await api.uploadReel(
        title.trim(),
        description.trim(),
        videoUrl.trim(),
        null, // thumbnail
        duration,
        tags
      );

      showToast('Reel uploaded successfully!', 'success');
      
      // Append new reel on top
      setReels(prev => [newReel, ...prev]);
      setCurrentIndex(0);
      setShowUploadModal(false);

      // Reset Form
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setDuration(15);
      setTagsInput('');
    } catch (err) {
      showToast('Failed to publish reel.', 'error');
    } finally {
      setUploading(false);
    }
  };

  if (loading && reels.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[70vh] gap-4">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
          <Film className="absolute inset-0 m-auto h-6 w-6 text-blue-600 animate-pulse" />
        </div>
        <p className="text-sm font-bold text-gray-500 animate-pulse">Launching Reels Theater...</p>
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[70vh] gap-6 text-center px-4">
        <div className="w-20 h-20 bg-blue-50 rounded-3xl flex items-center justify-center text-blue-600 shadow-xl shadow-blue-100">
          <Film className="h-10 w-10" />
        </div>
        <div className="max-w-md">
          <h2 className="text-xl font-black text-gray-900 tracking-tight font-sans">No Reels Found</h2>
          <p className="text-xs text-gray-400 mt-2 font-medium">Be the first to share a vertical masterpiece and kickstart the cinematic feed!</p>
        </div>
        <button
          onClick={() => setShowUploadModal(true)}
          className="flex items-center gap-2 px-5 py-3 bg-[#0066FF] text-white text-xs font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Upload First Reel</span>
        </button>
        {showUploadModal && renderUploadModal()}
      </div>
    );
  }

  const isGenerative = !activeReel.video_url || 
                       activeReel.video_url.includes('placeholder') || 
                       activeReel.video_url.includes('example.com') ||
                       activeReel.video_url.startsWith('mock_');

  return (
    <div className="relative flex-1 flex flex-col max-w-4xl mx-auto h-[calc(100vh-130px)] md:h-[calc(100vh-80px)] select-none" id="reels-root">
      
      {/* 1. Header with Title & Upload trigger */}
      <div className="flex items-center justify-between pb-4 border-b border-gray-150 select-none">
        <div className="flex items-center gap-2">
          <Film className="h-6 w-6 text-blue-600" />
          <h2 className="text-lg font-black text-gray-900 tracking-tight font-sans">
            Cinematic Reels
          </h2>
          <span className="px-2 py-0.5 text-[9px] bg-red-100 text-red-600 font-extrabold rounded-md uppercase font-mono tracking-wider animate-pulse">
            Live
          </span>
        </div>

        <button
          onClick={() => setShowUploadModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold rounded-2xl hover:shadow-lg hover:shadow-blue-100 transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Upload Reel</span>
        </button>
      </div>

      {/* 2. Reels Active Viewport container */}
      <div className="flex-1 flex justify-center items-center py-4 relative min-h-0">
        
        {/* Navigation Arrow buttons on desktop */}
        <div className="hidden lg:flex flex-col gap-4 absolute left-4 xl:-left-16 z-20">
          <button 
            disabled={currentIndex === 0}
            onClick={handlePrevReel}
            className="p-3 bg-white/90 hover:bg-white text-gray-700 rounded-full border border-gray-150 shadow-md transition-all cursor-pointer disabled:opacity-45"
          >
            <ChevronUp className="h-5 w-5 stroke-[2.5]" />
          </button>
          <button 
            onClick={handleNextReel}
            className="p-3 bg-white/90 hover:bg-white text-gray-700 rounded-full border border-gray-150 shadow-md transition-all cursor-pointer"
          >
            <ChevronDown className="h-5 w-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Cinematic Smartphone Shell */}
        <div 
          className="relative w-full max-w-[390px] h-full aspect-[9/16] bg-black rounded-[32px] overflow-hidden shadow-2xl shadow-gray-400 border-[6px] border-gray-950 flex flex-col z-10"
          id="reels-viewport-shell"
        >
          {/* Audio Mute state Floating Badge */}
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="absolute top-4 right-4 p-2.5 bg-black/40 hover:bg-black/60 text-white rounded-full backdrop-blur-md z-30 transition-all cursor-pointer border border-white/10"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {/* Active Reel Type Indicator (Generative vs Live) */}
          <div className="absolute top-4 left-4 flex gap-1.5 z-30 pointer-events-none">
            {isGenerative ? (
              <span className="flex items-center gap-1 px-2.5 py-1 bg-black/40 text-white text-[9px] font-bold rounded-full backdrop-blur-md border border-white/10 shadow-sm">
                <Sparkles className="h-3 w-3 text-cyan-400" />
                AI Art Mode
              </span>
            ) : (
              <span className="flex items-center gap-1 px-2.5 py-1 bg-black/40 text-white text-[9px] font-bold rounded-full backdrop-blur-md border border-white/10 shadow-sm">
                <Music className="h-3 w-3 text-blue-400" />
                Video Feed
              </span>
            )}
          </div>

          {/* Interactive Player Screen Canvas/Video */}
          <div 
            onClick={handleVideoClick}
            className="absolute inset-0 w-full h-full cursor-pointer overflow-hidden flex items-center justify-center bg-black"
          >
            {isGenerative ? (
              <canvas 
                ref={canvasRef} 
                className={`w-full h-full object-cover transition-transform duration-500 ${isPlaying ? 'scale-100' : 'scale-[1.01] brightness-75'}`}
              />
            ) : (
              <video
                ref={videoRef}
                src={activeReel.video_url}
                autoPlay
                loop
                muted={isMuted}
                playsInline
                className="w-full h-full object-cover"
              />
            )}

            {/* Tap Feedback Animation Overlays */}
            <AnimatePresence>
              {!isPlaying && (
                <motion.div 
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 1.5, opacity: 0 }}
                  className="absolute p-5 bg-black/50 text-white rounded-full backdrop-blur-sm z-20 pointer-events-none"
                >
                  <Play className="h-8 w-8 fill-white ml-0.5" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Vertical Reels Interactions Floating Right Bar */}
          <div className="absolute right-3 bottom-24 flex flex-col items-center gap-4.5 z-20 select-none">
            {/* 1. Creator Profile Avatar (Spinning) */}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onUserClick(activeReel.user_id);
              }}
              className="group flex flex-col items-center gap-0.5 cursor-pointer relative"
            >
              <div className="relative">
                <img
                  src={activeReel.profile_picture_url}
                  alt={activeReel.username}
                  className="h-11 w-11 rounded-full object-cover border-2 border-blue-500 shadow-md"
                  referrerPolicy="no-referrer"
                />
                <span className="absolute -bottom-1 -right-1 bg-blue-500 text-white p-0.5 rounded-full border-2 border-black">
                  <Plus className="h-2 w-2 stroke-[4]" />
                </span>
              </div>
            </button>

            {/* 2. Like Toggle Action */}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleLikeToggle();
              }}
              className="flex flex-col items-center gap-1 text-white hover:scale-105 transition-all cursor-pointer"
            >
              <div className="p-2.5 bg-black/40 text-white rounded-full backdrop-blur-md border border-white/10 hover:bg-black/60 transition-colors">
                <Heart className={`h-5 w-5 ${activeReel.has_liked ? 'fill-red-500 stroke-red-500 animate-pulse' : ''}`} />
              </div>
              <span className="text-[10px] font-black tracking-wider text-white shadow-sm font-mono">
                {activeReel.like_count}
              </span>
            </button>

            {/* 3. Comment Toggle Action */}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleCommentClick();
              }}
              className="flex flex-col items-center gap-1 text-white hover:scale-105 transition-all cursor-pointer"
            >
              <div className="p-2.5 bg-black/40 text-white rounded-full backdrop-blur-md border border-white/10 hover:bg-black/60 transition-colors">
                <MessageCircle className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black tracking-wider text-white shadow-sm font-mono">
                {activeReel.comment_count}
              </span>
            </button>

            {/* 4. Share Action */}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleShareClick();
              }}
              className="flex flex-col items-center gap-1 text-white hover:scale-105 transition-all cursor-pointer"
            >
              <div className="p-2.5 bg-black/40 text-white rounded-full backdrop-blur-md border border-white/10 hover:bg-black/60 transition-colors">
                <Share2 className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black tracking-wider text-white shadow-sm font-mono">
                {activeReel.share_count}
              </span>
            </button>

            {/* 5. View count badge */}
            <div className="flex flex-col items-center gap-1 text-white">
              <div className="p-2.5 bg-black/40 text-white rounded-full backdrop-blur-md border border-white/10">
                <Eye className="h-5 w-5 text-gray-200" />
              </div>
              <span className="text-[10px] font-black tracking-wider text-white shadow-sm font-mono">
                {activeReel.view_count}
              </span>
            </div>
          </div>

          {/* Bottom Caption & Bio Bar */}
          <div className="absolute left-0 right-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-4 pt-10 flex flex-col gap-1.5 z-20">
            <div className="flex items-center gap-2">
              <p 
                onClick={(e) => {
                  e.stopPropagation();
                  onUserClick(activeReel.user_id);
                }}
                className="text-xs font-black text-white hover:underline cursor-pointer tracking-tight"
              >
                @{activeReel.username}
              </p>
              <span className="px-1.5 py-0.5 bg-blue-500/80 text-white text-[8px] font-black rounded font-mono uppercase">
                Creator
              </span>
            </div>

            <p className="text-[10px] text-gray-200 line-clamp-2 leading-relaxed">
              {activeReel.content}
            </p>

            {/* Live Scrolling hashtags list */}
            {activeReel.hashtags.length > 0 && (
              <div className="flex gap-1.5 flex-wrap mt-1">
                {activeReel.hashtags.map((tag, idx) => (
                  <span key={idx} className="text-[9px] font-bold text-cyan-400">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Interactive Progress Scrollbar */}
            <div className="w-full bg-white/20 h-0.5 rounded-full overflow-hidden mt-3.5">
              <motion.div 
                animate={{ width: isPlaying ? '100%' : '0%' }}
                transition={{ duration: activeReel.reel_duration || 15, ease: 'linear', repeat: Infinity }}
                className="bg-[#0066FF] h-full"
              />
            </div>
          </div>

          {/* Sliding interactive comment drawer inside phone viewport */}
          <AnimatePresence>
            {showComments && (
              <motion.div 
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 24 }}
                className="absolute inset-x-0 bottom-0 h-4/5 bg-white rounded-t-3xl z-40 flex flex-col border-t border-gray-150 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Comments Header */}
                <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-150 shrink-0">
                  <span className="text-xs font-black text-gray-900 flex items-center gap-1.5 font-mono">
                    <MessageCircle className="h-4 w-4 text-blue-500" />
                    Comments ({activeReel.comment_count})
                  </span>
                  <button 
                    onClick={() => setShowComments(false)}
                    className="p-1 hover:bg-gray-100 text-gray-400 hover:text-gray-900 rounded-full cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Comments Scroll area */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
                  {loadingComments ? (
                    <div className="flex justify-center py-10">
                      <div className="w-6 h-6 border-2 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
                    </div>
                  ) : comments.length === 0 ? (
                    <div className="text-center py-12 text-xs text-gray-400 font-medium">
                      Be the first to share your thoughts on this reel!
                    </div>
                  ) : (
                    comments.map((comment) => (
                      <div key={comment.id} className="flex gap-2.5">
                        <img
                          src={comment.profile_picture_url}
                          alt={comment.username}
                          className="h-7 w-7 rounded-full object-cover border border-gray-200 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="flex-1 min-w-0 bg-gray-50/70 p-2.5 rounded-2xl border border-gray-100">
                          <div className="flex items-center justify-between mb-0.5">
                            <span 
                              onClick={() => {
                                setShowComments(false);
                                onUserClick(comment.user_id);
                              }}
                              className="text-[10px] font-black text-gray-900 hover:underline cursor-pointer"
                            >
                              @{comment.username}
                            </span>
                            <span className="text-[8px] text-gray-400 font-medium font-mono">
                              {new Date(comment.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-700 leading-relaxed break-words">
                            {comment.content}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Submitting form */}
                <form 
                  onSubmit={handleAddComment}
                  className="p-3 border-t border-gray-150 flex items-center gap-2 bg-gray-50 shrink-0"
                >
                  <input
                    type="text"
                    placeholder="Express your reaction..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="flex-1 text-xs px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
                  />
                  <button
                    type="submit"
                    disabled={!newCommentText.trim()}
                    className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Swipe / Next buttons right on layout */}
        <div className="hidden lg:flex flex-col gap-4 absolute right-4 xl:-right-16 z-20">
          <button 
            onClick={fetchReels}
            className="p-3 bg-white/90 hover:bg-white text-gray-700 rounded-full border border-gray-150 shadow-md transition-all cursor-pointer flex items-center justify-center"
            title="Refresh list"
          >
            <RefreshCw className="h-5 w-5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* 3. Render Upload Modal */}
      {showUploadModal && renderUploadModal()}
    </div>
  );

  function renderUploadModal() {
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm select-none" id="upload-reel-modal">
        <div className="bg-white rounded-3xl w-full max-w-md p-6 border border-gray-100 shadow-2xl flex flex-col gap-5">
          
          <div className="flex items-center justify-between pb-3 border-b border-gray-150">
            <span className="text-sm font-black text-gray-900 flex items-center gap-2">
              <Film className="h-5 w-5 text-blue-600" />
              Publish Cinematic Reel
            </span>
            <button 
              onClick={() => setShowUploadModal(false)}
              className="p-1 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-900 cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <form onSubmit={handleCreateReel} className="flex flex-col gap-4">
            
            {/* Title */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider font-mono">Reel Title</label>
              <input
                type="text"
                required
                placeholder="E.g., Abstract Particle Symphony"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="text-xs px-3.5 py-3 border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
              />
            </div>

            {/* Description */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider font-mono">Description / Caption</label>
              <textarea
                placeholder="Tell your viewers what makes this reel special..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="text-xs px-3.5 py-3 border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium min-h-[70px] resize-none"
              />
            </div>

            {/* Video Link */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider font-mono">Video Clip URL</label>
                <button
                  type="button"
                  onClick={() => setVideoUrl('mock_generative_art')}
                  className="text-[9px] font-bold text-cyan-600 hover:underline"
                >
                  Use Generative Particle Art Fallback
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="URL to your vertical MP4 video (or type mock_generative_art)"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="text-xs px-3.5 py-3 border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Duration */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider font-mono">Duration (seconds)</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  required
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="text-xs px-3.5 py-3 border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>

              {/* Tags */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider font-mono">Hashtags</label>
                <input
                  type="text"
                  placeholder="tech, fun, design"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  className="text-xs px-3.5 py-3 border border-gray-200 rounded-xl outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>
            </div>

            {/* Submit button */}
            <button
              type="submit"
              disabled={uploading}
              className="mt-2 w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black rounded-xl hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer shadow-lg shadow-blue-100"
            >
              {uploading ? 'Processing & Tagging Reel...' : 'Publish Reel Now'}
            </button>
          </form>

        </div>
      </div>
    );
  }
}
