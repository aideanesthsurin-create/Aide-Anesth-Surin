import { useEffect } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DEPARTMENT_IMAGES } from '../data/departmentContent';
import type { WelcomePopupConfig, WelcomePopupCtaTarget } from '../types/anesthesiology';
import { ResilientImage } from './ResilientImage';

interface WelcomePrPopupModalProps {
  open: boolean;
  config: WelcomePopupConfig;
  isPreview?: boolean;
  dismissedToday: boolean;
  onToggleDismissToday: (checked: boolean) => void;
  onClose: () => void;
  onAction: (target: WelcomePopupCtaTarget, externalUrl?: string) => void;
}

const POPUP_EASE = [0.16, 1, 0.3, 1] as const;

function parseYouTubeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}?rel=0`;
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0` : null;
      }
      if (u.pathname.startsWith('/embed/')) {
        return trimmed;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function WelcomePrPopupModal({
  open,
  config,
  isPreview = false,
  dismissedToday,
  onToggleDismissToday,
  onClose,
  onAction,
}: WelcomePrPopupModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const showVideo =
    (config.mediaMode === 'video' || config.mediaMode === 'both') &&
    Boolean(config.videoUrl.trim());
  const effectiveImageUrl =
    config.imageUrl.trim() || (config.mediaMode === 'image' ? DEPARTMENT_IMAGES.heroOr : '');
  const showImage =
    (config.mediaMode === 'image' || config.mediaMode === 'both') &&
    Boolean(effectiveImageUrl);

  const youtubeEmbed = showVideo ? parseYouTubeEmbedUrl(config.videoUrl) : null;
  const hasMedia = showVideo || showImage;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 bg-[#0d051f]/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-pr-popup-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.28, ease: POPUP_EASE }}
            className="w-full max-w-4xl my-auto rounded-[28px] overflow-hidden lux-obsidian-stage p-[1.5px]"
          >
            {/* Outer Champagne-Amethyst Luminous Frame */}
            <div className="rounded-[26px] overflow-hidden bg-[#faf7ff] shadow-2xl">
              {/* Royal Obsidian Header Strip with Specular Sheen */}
              <div className="lux-obsidian-stage lux-gloss-sheen px-5 sm:px-8 py-4 sm:py-5 text-white flex items-center justify-between gap-4 border-b border-amber-300/20">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 via-amber-200 to-violet-300 text-violet-950 flex items-center justify-center shadow-lg shrink-0">
                    <Sparkles className="w-5 h-5 lux-diamond-glint" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] sm:text-xs font-semibold text-amber-200 tracking-wide truncate">
                      {config.badgeText || 'ประชาสัมพันธ์ · กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์'}
                    </p>
                    <p className="text-xs text-violet-200/90 truncate">
                      {isPreview
                        ? 'โหมดแสดงตัวอย่าง Popup ก่อนเข้าหน้าแรก'
                        : 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่างประชาสัมพันธ์"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-200/25 text-white transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Main Content Split: Media Showcase + Rich PR Copy */}
              <div
                className={`grid grid-cols-1 ${
                  hasMedia ? 'lg:grid-cols-12' : ''
                } items-stretch bg-gradient-to-br from-white via-[#faf7ff] to-[#fffcf5]`}
              >
                {hasMedia && (
                  <div className="lg:col-span-7 bg-[#120728] p-4 sm:p-6 flex flex-col justify-center gap-4 border-b lg:border-b-0 lg:border-r border-violet-200/70">
                    {showVideo && (
                      <div className="rounded-2xl overflow-hidden lux-champagne-frame bg-black aspect-video relative shadow-xl">
                        {youtubeEmbed ? (
                          <iframe
                            src={youtubeEmbed}
                            title={config.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        ) : (
                          <video
                            src={config.videoUrl}
                            poster={effectiveImageUrl || undefined}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-contain bg-black"
                          />
                        )}
                      </div>
                    )}

                    {showImage && (
                      <div
                        className={`rounded-2xl overflow-hidden lux-champagne-frame bg-violet-950 relative shadow-xl ${
                          showVideo ? 'aspect-[21/9]' : 'aspect-[16/10] sm:aspect-[16/11]'
                        }`}
                      >
                        <ResilientImage
                          src={effectiveImageUrl}
                          alt={config.title}
                          fallbackTitle={config.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#120728]/55 via-transparent to-white/10 pointer-events-none" />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-violet-200/90 px-1">
                      <span className="inline-flex items-center gap-1.5">
                        {showVideo ? (
                          <>
                            <Film className="w-3.5 h-3.5 text-amber-300" />
                            <span>สื่อวิดีโอประชาสัมพันธ์</span>
                          </>
                        ) : (
                          <>
                            <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
                            <span>ภาพประชาสัมพันธ์หน่วยงาน</span>
                          </>
                        )}
                      </span>
                      {showVideo && showImage && (
                        <span className="text-amber-200">แสดงทั้งวิดีโอและรูปภาพประกอบ</span>
                      )}
                    </div>
                  </div>
                )}

                <div
                  className={`${
                    hasMedia ? 'lg:col-span-5' : 'max-w-3xl mx-auto w-full'
                  } p-6 sm:p-8 flex flex-col justify-between gap-6`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-violet-900">
                      <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>ประกาศจากกลุ่มงานวิสัญญีวิทยา</span>
                    </div>

                    <h2
                      id="welcome-pr-popup-title"
                      className="text-xl sm:text-2xl font-bold text-slate-950 leading-snug [text-wrap:balance]"
                    >
                      {config.title || 'ยินดีต้อนรับสู่กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์'}
                    </h2>

                    <div className="lux-divider-gold" />

                    <div className="max-h-56 overflow-y-auto pr-1 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {config.message ||
                        'ยินดีต้อนรับบุคลากรและผู้รับบริการเข้าสู่ระบบสารสนเทศกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์'}
                    </div>
                  </div>

                  <div className="space-y-4 pt-3 border-t border-violet-200/70">
                    {config.allowDismissToday && !isPreview && (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={dismissedToday}
                          onChange={(e) => onToggleDismissToday(e.target.checked)}
                          className="w-4 h-4 accent-violet-900 rounded cursor-pointer"
                        />
                        <span>ไม่ต้องแสดงหน้าต่างประชาสัมพันธ์นี้อีกในวันนี้</span>
                      </label>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      {!isPreview &&
                      config.ctaTarget === 'external' &&
                      config.ctaExternalUrl.trim().startsWith('https://') ? (
                        <a
                          href={config.ctaExternalUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white rounded-xl lux-btn-royal lux-gloss-sheen inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <span>{config.ctaLabel || 'เปิดลิงก์ประชาสัมพันธ์'}</span>
                          <ExternalLink className="w-4 h-4 text-amber-200" />
                        </a>
                      ) : (
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => onAction(config.ctaTarget, config.ctaExternalUrl)}
                          className="flex-1 min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white rounded-xl lux-btn-royal lux-gloss-sheen inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <span>{config.ctaLabel || 'เข้าสู่หน้าเว็บไซต์หลัก'}</span>
                          {config.ctaTarget === 'external' ? (
                            <ExternalLink className="w-4 h-4 text-amber-200" />
                          ) : (
                            <ArrowRight className="w-4 h-4 text-amber-200" />
                          )}
                        </motion.button>
                      )}

                      {config.ctaTarget !== 'close' && (
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[46px] px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-violet-200 rounded-xl hover:bg-violet-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          เข้าหน้าแรกเลย
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
