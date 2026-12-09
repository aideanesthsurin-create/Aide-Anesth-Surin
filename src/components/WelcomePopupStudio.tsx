import { useEffect, useState } from 'react';
import {
  Eye,
  Film,
  ImagePlus,
  Megaphone,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import { updateWelcomePopupConfig, uploadPopupVideo, uploadPublicMediaImage } from '../lib/leaveService';
import {
  DEFAULT_WELCOME_POPUP_CONFIG,
  type UserProfile,
  type WelcomePopupConfig,
  type WelcomePopupCtaTarget,
  type WelcomePopupMediaMode,
} from '../types/anesthesiology';
import { ResilientImage } from './ResilientImage';
import { WelcomePrPopupModal } from './WelcomePrPopupModal';

interface WelcomePopupStudioProps {
  currentUser: UserProfile;
  popupConfig: WelcomePopupConfig;
}

export function WelcomePopupStudio({ currentUser, popupConfig }: WelcomePopupStudioProps) {
  const [enabled, setEnabled] = useState<boolean>(popupConfig.enabled);
  const [badgeText, setBadgeText] = useState<string>(popupConfig.badgeText);
  const [title, setTitle] = useState<string>(popupConfig.title);
  const [message, setMessage] = useState<string>(popupConfig.message);
  const [mediaMode, setMediaMode] = useState<WelcomePopupMediaMode>(popupConfig.mediaMode);
  const [imageUrl, setImageUrl] = useState<string>(popupConfig.imageUrl);
  const [videoUrl, setVideoUrl] = useState<string>(popupConfig.videoUrl);
  const [ctaLabel, setCtaLabel] = useState<string>(popupConfig.ctaLabel);
  const [ctaTarget, setCtaTarget] = useState<WelcomePopupCtaTarget>(popupConfig.ctaTarget);
  const [ctaExternalUrl, setCtaExternalUrl] = useState<string>(popupConfig.ctaExternalUrl);
  const [allowDismissToday, setAllowDismissToday] = useState<boolean>(
    popupConfig.allowDismissToday
  );

  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [uploadingVideo, setUploadingVideo] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEnabled(popupConfig.enabled);
    setBadgeText(popupConfig.badgeText);
    setTitle(popupConfig.title);
    setMessage(popupConfig.message);
    setMediaMode(popupConfig.mediaMode);
    setImageUrl(popupConfig.imageUrl);
    setVideoUrl(popupConfig.videoUrl);
    setCtaLabel(popupConfig.ctaLabel);
    setCtaTarget(popupConfig.ctaTarget);
    setCtaExternalUrl(popupConfig.ctaExternalUrl);
    setAllowDismissToday(popupConfig.allowDismissToday);
  }, [popupConfig]);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setFeedback(null);
    try {
      const res = await uploadPublicMediaImage(file);
      setImageUrl(res.url);
      if (mediaMode === 'none') {
        setMediaMode('image');
      } else if (mediaMode === 'video' && videoUrl.trim()) {
        setMediaMode('both');
      }
      setFeedback({ type: 'ok', text: `อัปโหลดรูปภาพ "${res.name}" สำหรับ Popup สำเร็จ` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      });
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    setFeedback(null);
    try {
      const res = await uploadPopupVideo(file);
      setVideoUrl(res.url);
      if (mediaMode === 'none') {
        setMediaMode('video');
      } else if (mediaMode === 'image' && imageUrl.trim()) {
        setMediaMode('both');
      }
      setFeedback({ type: 'ok', text: `อัปโหลดวิดีโอ "${res.name}" สำหรับ Popup สำเร็จ` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดวิดีโอได้',
      });
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setFeedback({ type: 'err', text: 'กรุณาระบุหัวข้อประชาสัมพันธ์บน Popup' });
      return;
    }
    if (ctaTarget === 'external' && ctaExternalUrl.trim() && !ctaExternalUrl.trim().startsWith('https://')) {
      setFeedback({ type: 'err', text: 'ลิงก์ภายนอกต้องขึ้นต้นด้วย https:// เท่านั้น' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await updateWelcomePopupConfig({
        actor: currentUser,
        config: {
          enabled,
          badgeText: badgeText.trim(),
          title: title.trim(),
          message: message.trim(),
          mediaMode,
          imageUrl: imageUrl.trim(),
          videoUrl: videoUrl.trim(),
          ctaLabel: ctaLabel.trim() || 'เข้าสู่หน้าเว็บไซต์หลัก',
          ctaTarget,
          ctaExternalUrl: ctaExternalUrl.trim(),
          allowDismissToday,
        },
      });
      setFeedback({
        type: 'ok',
        text: 'บันทึกและเผยแพร่ Popup ประชาสัมพันธ์ก่อนเข้าหน้าแรกเรียบร้อยแล้ว ผู้เข้าใช้งานทุกคนจะเห็นอัปเดตทันที',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่า Popup ได้',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleResetToDefault() {
    setEnabled(DEFAULT_WELCOME_POPUP_CONFIG.enabled);
    setBadgeText(DEFAULT_WELCOME_POPUP_CONFIG.badgeText);
    setTitle(DEFAULT_WELCOME_POPUP_CONFIG.title);
    setMessage(DEFAULT_WELCOME_POPUP_CONFIG.message);
    setMediaMode(DEFAULT_WELCOME_POPUP_CONFIG.mediaMode);
    setImageUrl('');
    setVideoUrl('');
    setCtaLabel(DEFAULT_WELCOME_POPUP_CONFIG.ctaLabel);
    setCtaTarget(DEFAULT_WELCOME_POPUP_CONFIG.ctaTarget);
    setCtaExternalUrl('');
    setAllowDismissToday(true);
    setFeedback({
      type: 'ok',
      text: 'รีเซ็ตข้อมูลในฟอร์มเป็นค่าเริ่มต้นแล้ว กรุณากด "บันทึกและเผยแพร่ Popup" เพื่อยืนยัน',
    });
  }

  const draftPreviewConfig: WelcomePopupConfig = {
    enabled: true,
    badgeText,
    title,
    message,
    mediaMode,
    imageUrl,
    videoUrl,
    ctaLabel,
    ctaTarget,
    ctaExternalUrl,
    allowDismissToday,
    updatedByName: currentUser.displayName,
  };

  return (
    <div className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl lux-obsidian-stage text-amber-200 flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 lux-diamond-glint" />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              จัดการ Popup ประชาสัมพันธ์ก่อนเข้าหน้าแรก (วิดีโอ · รูปภาพ · ข้อความ)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              แสดงหน้าต่างประชาสัมพันธ์ระดับพรีเมียมทันทีเมื่อเปิดเว็บไซต์ รองรับอัปโหลดไฟล์วิดีโอ (MP4/WebM/MOV สูงสุด 25 MB), อัปโหลดรูปภาพ, ลิงก์ YouTube และข้อความ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-violet-950 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4" />
            ดูตัวอย่าง Popup จริง
          </button>
          <button
            type="button"
            onClick={handleResetToDefault}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            คืนค่าเริ่มต้น
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 text-xs font-medium border flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
          >
            ปิด
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Enable & Media Mode */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-violet-50/70 border border-violet-200/80 rounded-2xl p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="block text-sm font-bold text-slate-900">
                  เปิดแสดง Popup ก่อนเข้าหน้าแรก
                </span>
                <span className="block text-[11px] text-slate-500">
                  เมื่อเปิดใช้งาน ผู้เข้าชมทุกคนจะเห็น Popup ทันทีเมื่อเข้าหน้าเว็บ
                </span>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-5 h-5 accent-violet-900 cursor-pointer shrink-0"
              />
            </label>

            <div className="pt-2 border-t border-violet-200/60">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDismissToday}
                  onChange={(e) => setAllowDismissToday(e.target.checked)}
                  className="w-4 h-4 accent-violet-900 cursor-pointer"
                />
                ให้ผู้ใช้งานติ๊ก "ไม่ต้องแสดงอีกในวันนี้" ได้
              </label>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              รูปแบบสื่อที่ต้องการแสดงบน Popup
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'both', label: 'วิดีโอ + รูปภาพ' },
                  { id: 'video', label: 'วิดีโอ + ข้อความ' },
                  { id: 'image', label: 'รูปภาพ + ข้อความ' },
                  { id: 'none', label: 'เฉพาะข้อความ' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setMediaMode(mode.id)}
                  className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                    mediaMode === mode.id
                      ? 'bg-violet-900 text-white border-violet-900 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Video + Image Upload Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Video Section */}
          <div className="border border-violet-200/80 bg-white/90 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-violet-900" />
                <h3 className="text-sm font-bold text-slate-900">วิดีโอประชาสัมพันธ์</h3>
              </div>
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl('')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ล้างวิดีโอ
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingVideo ? 'กำลังอัปโหลดวิดีโอ...' : 'อัปโหลดวิดีโอ (MP4 / WebM / MOV)'}
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  onChange={handleVideoUpload}
                  disabled={uploadingVideo}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">สูงสุด 25 MB</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                หรือวางลิงก์วิดีโอ YouTube / ลิงก์ MP4 โดยตรง (https://)
              </label>
              <input
                type="text"
                maxLength={300}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... หรือ /api/popup-video/..."
                className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>

            {videoUrl && (
              <div className="rounded-xl overflow-hidden bg-slate-950 border border-violet-200 aspect-video">
                {videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be') ? (
                  <div className="w-full h-full flex items-center justify-center text-xs text-violet-100 p-4 text-center">
                    ลิงก์ YouTube พร้อมเล่นใน Popup (กด "ดูตัวอย่าง Popup จริง" เพื่อทดสอบ)
                  </div>
                ) : (
                  <video
                    src={videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain"
                  />
                )}
              </div>
            )}
          </div>

          {/* Image Section */}
          <div className="border border-violet-200/80 bg-white/90 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-violet-900" />
                <h3 className="text-sm font-bold text-slate-900">รูปภาพโปสเตอร์ / ภาพปก</h3>
              </div>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ล้างรูปภาพ
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImage ? 'กำลังอัปโหลดรูป...' : 'อัปโหลดรูปภาพ (JPG / PNG / WEBP)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">สูงสุด 3 MB</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                หรือระบุ URL รูปภาพ (https://)
              </label>
              <input
                type="text"
                maxLength={300}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/api/media/... หรือ https://..."
                className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>

            {imageUrl && (
              <div className="rounded-xl overflow-hidden bg-violet-950 border border-violet-200 aspect-[16/9]">
                <ResilientImage
                  src={imageUrl}
                  alt="ตัวอย่างรูป Popup"
                  fallbackTitle="ภาพประกอบ Popup"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        </div>

        {/* Text Copy & CTA Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ข้อความแถบหัวข้อด้านบน (สูงสุด 60 ตัวอักษร)
            </label>
            <input
              type="text"
              maxLength={60}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="ประกาศประชาสัมพันธ์ · กลุ่มงานวิสัญญีวิทยา"
              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              หัวข้อหลักบน Popup (สูงสุด 160 ตัวอักษร) *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="หัวข้อประชาสัมพันธ์สำคัญของหน่วยงาน"
              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            ข้อความประชาสัมพันธ์รายละเอียด (สูงสุด 1,200 ตัวอักษร)
          </label>
          <textarea
            rows={4}
            maxLength={1200}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="พิมพ์รายละเอียดข่าวสาร กิจกรรม งานประชุมวิชาการ หรือประกาศกำหนดการสำหรับบุคลากรและผู้รับบริการ..."
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ข้อความปุ่มหลัก
            </label>
            <input
              type="text"
              maxLength={60}
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="เข้าสู่หน้าเว็บไซต์หลัก"
              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เมื่อกดปุ่มหลักให้ทำอะไร
            </label>
            <select
              value={ctaTarget}
              onChange={(e) => setCtaTarget(e.target.value as WelcomePopupCtaTarget)}
              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="close">ปิด Popup เข้าหน้าแรกเว็บไซต์</option>
              <option value="news">เปิดหน้าข่าวประชาสัมพันธ์ (PR & ITA)</option>
              <option value="gallery">เปิดหน้าอัลบั้มกิจกรรม</option>
              <option value="leave">เข้าสู่ระบบจองวันลาออนไลน์</option>
              <option value="external">เปิดลิงก์ภายนอก (HTTPS)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ลิงก์ภายนอก (เมื่อเลือกเปิดลิงก์ภายนอก)
            </label>
            <input
              type="url"
              maxLength={300}
              disabled={ctaTarget !== 'external'}
              value={ctaExternalUrl}
              onChange={(e) => setCtaExternalUrl(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-violet-100">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {popupConfig.updatedByName
                ? `อัปเดตล่าสุดโดย: ${popupConfig.updatedByName}`
                : 'ยังไม่ได้ปรับแต่งในคลาวด์ (ใช้ข้อความต้อนรับเริ่มต้น)'}
            </span>
          </div>

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={saving || uploadingImage || uploadingVideo}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white rounded-xl lux-btn-royal lux-gloss-sheen disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {saving ? (
              <>กำลังบันทึก...</>
            ) : (
              <>
                <Save className="w-4 h-4 text-amber-200" />
                บันทึกและเผยแพร่ Popup
              </>
            )}
          </motion.button>
        </div>
      </form>

      <WelcomePrPopupModal
        open={previewOpen}
        config={draftPreviewConfig}
        isPreview
        dismissedToday={false}
        onToggleDismissToday={() => undefined}
        onClose={() => setPreviewOpen(false)}
        onAction={() => setPreviewOpen(false)}
      />
    </div>
  );
}
