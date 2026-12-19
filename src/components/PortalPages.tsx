import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileCheck2,
  FileText,
  Globe,
  HeartHandshake,
  ImagePlus,
  Layers,
  LogIn,
  Mail,
  MapPin,
  Megaphone,
  MessageSquarePlus,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  DEFAULT_ACTIVITY_ALBUMS,
  DEFAULT_ANNOUNCEMENTS,
  DEPARTMENT_IMAGES,
  mergeWebsiteContentConfig,
} from '../data/departmentContent';
import {
  calculateWorkingDaysWithHolidays,
  DEFAULT_THAI_HOLIDAYS,
} from '../data/thaiHolidays';
import {
  adminUpdateAnnouncement,
  broadcastNewsNotification,
  createActivityAlbum,
  deleteActivityAlbum,
  publishAnnouncement,
  removeAnnouncement,
  saveWebsiteContentConfig,
  submitItaFeedback,
  updateActivityAlbum,
  uploadPublicMediaImage,
} from '../lib/leaveService';
import {
  ACTIVITY_CATEGORY_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  ITA_CATEGORY_LABELS,
  ITA_STATUS_LABELS,
  MAX_ALBUM_GALLERY_PHOTOS,
  SCHEMA_LIMITS,
  type ActivityAlbumItem,
  type ActivityCategory,
  type Announcement,
  type AnnouncementCategory,
  type ItaFeedbackCategory,
  type ItaFeedbackItem,
  type UserProfile,
  type WebsiteContentConfig,
  type WebsiteStageIconKey,
} from '../types/anesthesiology';
import { ResilientImage } from './ResilientImage';
import type { WebsiteCmsTab } from './WebsiteManagementView';

export type PublicPageTab = 'home' | 'about' | 'staff' | 'news' | 'gallery';

interface PortalPagesProps {
  activeTab: PublicPageTab;
  onNavigateTab: (tab: PublicPageTab) => void;
  onOpenLeaveSystem: () => void;
  liveAnnouncements: Announcement[];
  liveAlbums?: ActivityAlbumItem[];
  websiteContent?: WebsiteContentConfig;
  currentUser?: UserProfile | null;
  isVerifiedSignedIn?: boolean;
  canManageContent?: boolean;
  myItaFeedbacks?: ItaFeedbackItem[];
  onSignInForFeedback?: () => void;
  onOpenWelcomePopup?: () => void;
  onOpenPopupStudio?: () => void;
  onOpenWebsiteCms?: (tab?: WebsiteCmsTab) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const STAGE_ICON_MAP: Record<WebsiteStageIconKey, typeof Stethoscope> = {
  stethoscope: Stethoscope,
  shield: ShieldCheck,
  activity: Activity,
  heart: HeartHandshake,
};

function getCurrentHospitalShift(): { label: string; timeRange: string } {
  const hour = new Date().getHours();
  if (hour >= 8 && hour < 16) {
    return { label: 'เวรเช้า (ห้องผ่าตัดหลัก)', timeRange: '08:30–16:30 น.' };
  }
  if (hour >= 16) {
    return { label: 'เวรบ่าย (ฉุกเฉินและต่อเนื่อง)', timeRange: '16:30–00:30 น.' };
  }
  return { label: 'เวรดึก (ทีมฉุกเฉิน 24 ชม.)', timeRange: '00:30–08:30 น.' };
}

export function PortalPages({
  activeTab,
  onNavigateTab,
  onOpenLeaveSystem,
  liveAnnouncements,
  liveAlbums = [],
  websiteContent,
  currentUser,
  isVerifiedSignedIn = false,
  canManageContent = false,
  myItaFeedbacks = [],
  onSignInForFeedback,
  onOpenWelcomePopup,
  onOpenPopupStudio,
  onOpenWebsiteCms,
}: PortalPagesProps) {
  const content = useMemo(() => mergeWebsiteContentConfig(websiteContent), [websiteContent]);
  const [newsCategory, setNewsCategory] = useState<'all' | AnnouncementCategory>('all');
  const [albumCategory, setAlbumCategory] = useState<'all' | ActivityCategory>('all');
  const [staffUnitFilter, setStaffUnitFilter] = useState<'all' | 'physician' | 'nurse' | 'support'>('all');
  const [activeStageId, setActiveStageId] = useState<string>('pac');

  const [fbCategory, setFbCategory] = useState<ItaFeedbackCategory>('suggestion');
  const [fbSubject, setFbSubject] = useState<string>('');
  const [fbMessage, setFbMessage] = useState<string>('');
  const [fbSubmitting, setFbSubmitting] = useState<boolean>(false);
  const [fbFeedbackToast, setFbFeedbackToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const todayIso = useMemo(() => {
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
  }, []);
  const [estStart, setEstStart] = useState<string>(todayIso);
  const [estEnd, setEstEnd] = useState<string>(todayIso);

  // Inline PR News Studio State
  const [showPrStudio, setShowPrStudio] = useState<boolean>(false);
  const [editingNews, setEditingNews] = useState<Announcement | null>(null);
  const [prTitle, setPrTitle] = useState<string>('');
  const [prCategory, setPrCategory] = useState<AnnouncementCategory>('news');
  const [prDate, setPrDate] = useState<string>(todayIso);
  const [prSummary, setPrSummary] = useState<string>('');
  const [prImageUrl, setPrImageUrl] = useState<string>('');
  const [prPinned, setPrPinned] = useState<boolean>(true);
  const [prSendBroadcast, setPrSendBroadcast] = useState<boolean>(false);
  const [prUploadingImg, setPrUploadingImg] = useState<boolean>(false);
  const [prSaving, setPrSaving] = useState<boolean>(false);
  const [prNotice, setPrNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);

  // Inline Activity Album Studio + Lightbox State
  const [showAlbumStudio, setShowAlbumStudio] = useState<boolean>(false);
  const [editingAlbum, setEditingAlbum] = useState<ActivityAlbumItem | null>(null);
  const [albTitle, setAlbTitle] = useState<string>('');
  const [albCategory, setAlbCategory] = useState<ActivityCategory>('conference');
  const [albDate, setAlbDate] = useState<string>(todayIso);
  const [albPhotographer, setAlbPhotographer] = useState<string>('');
  const [albDesc, setAlbDesc] = useState<string>('');
  const [albImageUrl, setAlbImageUrl] = useState<string>('');
  const [albGalleryUrls, setAlbGalleryUrls] = useState<string[]>([]);
  const [albExtraUrlInput, setAlbExtraUrlInput] = useState<string>('');
  const [albPinned, setAlbPinned] = useState<boolean>(false);
  const [albUploading, setAlbUploading] = useState<boolean>(false);
  const [albSaving, setAlbSaving] = useState<boolean>(false);
  const [albNotice, setAlbNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxPhotoIndex, setLightboxPhotoIndex] = useState<number>(0);

  const estResult = useMemo(
    () => calculateWorkingDaysWithHolidays(estStart, estEnd, DEFAULT_THAI_HOLIDAYS, false),
    [estStart, estEnd]
  );

  const upcomingPublicHolidays = useMemo(
    () => DEFAULT_THAI_HOLIDAYS.filter((h) => h.date >= todayIso).slice(0, 4),
    [todayIso]
  );

  const currentShift = useMemo(() => getCurrentHospitalShift(), []);

  const combinedAnnouncements = useMemo(
    () =>
      [
        ...liveAnnouncements,
        ...DEFAULT_ANNOUNCEMENTS.filter(
          (def) =>
            !liveAnnouncements.some((live) => live.announcementId === def.announcementId) &&
            !content.hiddenDefaultAnnouncementIds.includes(def.announcementId)
        ),
      ].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.publishedDate.localeCompare(a.publishedDate);
      }),
    [liveAnnouncements, content.hiddenDefaultAnnouncementIds]
  );

  const filteredAnnouncements = useMemo(
    () =>
      newsCategory === 'all'
        ? combinedAnnouncements
        : combinedAnnouncements.filter((item) => item.category === newsCategory),
    [combinedAnnouncements, newsCategory]
  );

  const combinedAlbums = useMemo(
    () =>
      [
        ...liveAlbums,
        ...DEFAULT_ACTIVITY_ALBUMS.filter(
          (def) =>
            !liveAlbums.some((live) => live.albumId === def.albumId) &&
            !content.hiddenDefaultAlbumIds.includes(def.albumId)
        ),
      ].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.eventDate.localeCompare(a.eventDate);
      }),
    [liveAlbums, content.hiddenDefaultAlbumIds]
  );

  const filteredAlbums = useMemo(
    () =>
      albumCategory === 'all'
        ? combinedAlbums
        : combinedAlbums.filter((item) => item.category === albumCategory),
    [combinedAlbums, albumCategory]
  );

  const filteredStaff = content.staffShowcase.members.filter((member) => {
    if (staffUnitFilter === 'all') return true;
    if (member.category) return member.category === staffUnitFilter;
    if (staffUnitFilter === 'physician') return member.unit.includes('วิสัญญีแพทย์');
    if (staffUnitFilter === 'nurse') return member.unit.includes('พยาบาล') || member.unit.includes('PACU');
    return member.unit.includes('บริหารทั่วไป');
  });

  const activeStage =
    content.stages.find((s) => s.id === activeStageId) || content.stages[0] || null;
  const ActiveStageIcon = activeStage
    ? STAGE_ICON_MAP[activeStage.iconKey] || Stethoscope
    : Stethoscope;

  const breakingHeadline = combinedAnnouncements[0] || null;

  function getAlbumPhotos(album: ActivityAlbumItem | null): string[] {
    if (!album) return [];
    return Array.from(
      new Set([album.imageUrl, ...(album.galleryImages || [])].filter(Boolean))
    );
  }

  function openAlbumLightbox(index: number) {
    setLightboxIndex(index);
    setLightboxPhotoIndex(0);
  }

  useEffect(() => {
    if (lightboxIndex === null) return;
    const activeAlbum = filteredAlbums[lightboxIndex] || null;
    const photos = getAlbumPhotos(activeAlbum);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        if (photos.length > 1) {
          setLightboxPhotoIndex((prev) => (prev + 1) % photos.length);
        } else {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % Math.max(1, filteredAlbums.length)
          );
          setLightboxPhotoIndex(0);
        }
      } else if (e.key === 'ArrowLeft') {
        if (photos.length > 1) {
          setLightboxPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
        } else {
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + Math.max(1, filteredAlbums.length)) % Math.max(1, filteredAlbums.length)
          );
          setLightboxPhotoIndex(0);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredAlbums]);

  async function handleSubmitItaFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !isVerifiedSignedIn) return;
    if (!fbSubject.trim() || !fbMessage.trim()) {
      setFbFeedbackToast({ type: 'err', text: 'กรุณากรอกหัวข้อและรายละเอียดข้อเสนอแนะ' });
      return;
    }
    setFbSubmitting(true);
    setFbFeedbackToast(null);
    try {
      await submitItaFeedback({
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        category: fbCategory,
        subject: fbSubject,
        message: fbMessage,
      });
      setFbSubject('');
      setFbMessage('');
      setFbFeedbackToast({
        type: 'ok',
        text: 'ส่งข้อเสนอแนะเข้าสู่ระบบธรรมาภิบาล (ITA) เรียบร้อยแล้ว ท่านสามารถติดตามสถานะตอบกลับได้ด้านขวา',
      });
    } catch (err) {
      setFbFeedbackToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งข้อเสนอแนะได้',
      });
    } finally {
      setFbSubmitting(false);
    }
  }

  function resetPrForm() {
    setEditingNews(null);
    setPrTitle('');
    setPrCategory('news');
    setPrDate(todayIso);
    setPrSummary('');
    setPrImageUrl('');
    setPrPinned(true);
    setPrSendBroadcast(false);
  }

  function startEditPr(item: Announcement) {
    setEditingNews(item);
    setPrTitle(item.title);
    setPrCategory(item.category);
    setPrDate(item.publishedDate);
    setPrSummary(item.summary);
    setPrImageUrl(item.imageUrl || '');
    setPrPinned(item.isPinned);
    setPrSendBroadcast(false);
    setShowPrStudio(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handlePrImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPrUploadingImg(true);
    setPrNotice(null);
    try {
      const res = await uploadPublicMediaImage(file);
      setPrImageUrl(res.url);
      setPrNotice({ type: 'ok', text: `อัปโหลดภาพปกข่าว "${res.name}" สำเร็จ` });
    } catch (err) {
      setPrNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      });
    } finally {
      setPrUploadingImg(false);
      e.target.value = '';
    }
  }

  async function handleSavePrNews(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !canManageContent) return;
    if (!prTitle.trim() || !prSummary.trim()) return;
    setPrSaving(true);
    setPrNotice(null);
    try {
      if (editingNews) {
        const isExistingFirestore = liveAnnouncements.some(
          (a) => a.announcementId === editingNews.announcementId
        );
        if (isExistingFirestore) {
          await adminUpdateAnnouncement(editingNews, {
            title: prTitle,
            category: prCategory,
            summary: prSummary,
            imageUrl: prImageUrl,
            publishedDate: prDate,
            isPinned: prPinned,
            isPublished: true,
          });
        } else {
          await publishAnnouncement({
            announcementId: editingNews.announcementId,
            author: currentUser,
            title: prTitle,
            category: prCategory,
            summary: prSummary,
            imageUrl: prImageUrl,
            publishedDate: prDate,
            isPinned: prPinned,
            isPublished: true,
          });
        }
      } else {
        await publishAnnouncement({
          author: currentUser,
          title: prTitle,
          category: prCategory,
          summary: prSummary,
          imageUrl: prImageUrl,
          publishedDate: prDate,
          isPinned: prPinned,
          isPublished: true,
        });
      }

      let extraBroadcastMsg = '';
      if (prSendBroadcast) {
        const bRes = await broadcastNewsNotification({
          title: prTitle,
          category: prCategory,
          summary: prSummary,
          publishedDate: prDate,
          senderName: currentUser.displayName,
        });
        extraBroadcastMsg = ` · ${bRes.detail}`;
      }

      setPrNotice({
        type: 'ok',
        text: `${editingNews ? 'อัปเดตข่าวประชาสัมพันธ์' : 'เผยแพร่ข่าวประชาสัมพันธ์ใหม่'}เรียบร้อยแล้ว${extraBroadcastMsg}`,
      });
      resetPrForm();
      setShowPrStudio(false);
    } catch (err) {
      setPrNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข่าวประชาสัมพันธ์ได้',
      });
    } finally {
      setPrSaving(false);
    }
  }

  async function handleQuickBroadcast(item: Announcement) {
    if (!currentUser || !canManageContent) return;
    setBroadcastingId(item.announcementId);
    setPrNotice(null);
    try {
      const res = await broadcastNewsNotification({
        title: item.title,
        category: item.category,
        summary: item.summary,
        publishedDate: item.publishedDate,
        senderName: currentUser.displayName,
      });
      setPrNotice({
        type: 'ok',
        text: `ส่งแจ้งเตือนข่าวสาร "${item.title}" แล้ว — ${res.detail}`,
      });
    } catch (err) {
      setPrNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนข่าวสารได้',
      });
    } finally {
      setBroadcastingId(null);
    }
  }

  async function handleDeleteLiveNews(item: Announcement) {
    if (!canManageContent || !currentUser) return;
    setPrNotice(null);
    try {
      const isExistingFirestore = liveAnnouncements.some(
        (a) => a.announcementId === item.announcementId
      );
      if (isExistingFirestore) {
        await removeAnnouncement(item.announcementId);
      }
      const isStarter = DEFAULT_ANNOUNCEMENTS.some(
        (d) => d.announcementId === item.announcementId
      );
      if (isStarter && !content.hiddenDefaultAnnouncementIds.includes(item.announcementId)) {
        await saveWebsiteContentConfig({
          actor: currentUser,
          config: {
            ...content,
            hiddenDefaultAnnouncementIds: [
              ...content.hiddenDefaultAnnouncementIds,
              item.announcementId,
            ],
          },
        });
      }
      setPrNotice({ type: 'ok', text: `ลบข่าว "${item.title}" ออกจากหน้าเว็บไซต์แล้ว` });
    } catch (err) {
      setPrNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบข่าวประชาสัมพันธ์ได้',
      });
    }
  }

  function resetAlbumForm() {
    setEditingAlbum(null);
    setAlbTitle('');
    setAlbCategory('conference');
    setAlbDate(todayIso);
    setAlbPhotographer(currentUser?.displayName || '');
    setAlbDesc('');
    setAlbImageUrl('');
    setAlbGalleryUrls([]);
    setAlbExtraUrlInput('');
    setAlbPinned(false);
  }

  function startEditAlbum(item: ActivityAlbumItem) {
    setEditingAlbum(item);
    setAlbTitle(item.title);
    setAlbCategory(item.category);
    setAlbDate(item.eventDate);
    setAlbPhotographer(item.photographer);
    setAlbDesc(item.description);
    setAlbImageUrl(item.imageUrl);
    setAlbGalleryUrls(getAlbumPhotos(item));
    setAlbExtraUrlInput('');
    setAlbPinned(item.isPinned);
    setShowAlbumStudio(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAlbumImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAlbUploading(true);
    setAlbNotice(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, MAX_ALBUM_GALLERY_PHOTOS)) {
        const res = await uploadPublicMediaImage(file);
        uploadedUrls.push(res.url);
      }
      setAlbGalleryUrls((prev) => {
        const merged = Array.from(new Set([...prev, ...uploadedUrls])).slice(
          0,
          MAX_ALBUM_GALLERY_PHOTOS
        );
        if (!albImageUrl && merged[0]) {
          setAlbImageUrl(merged[0]);
        }
        return merged;
      });
      if (!albImageUrl && uploadedUrls[0]) {
        setAlbImageUrl(uploadedUrls[0]);
      }
      setAlbNotice({
        type: 'ok',
        text: `อัปโหลดภาพกิจกรรมสำเร็จ ${uploadedUrls.length} ภาพ`,
      });
    } catch (err) {
      setAlbNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพกิจกรรมได้',
      });
    } finally {
      setAlbUploading(false);
      e.target.value = '';
    }
  }

  function handleAddExtraAlbumUrl() {
    const cleaned = albExtraUrlInput.trim();
    if (!cleaned) return;
    setAlbGalleryUrls((prev) =>
      Array.from(new Set([...prev, cleaned])).slice(0, MAX_ALBUM_GALLERY_PHOTOS)
    );
    if (!albImageUrl) {
      setAlbImageUrl(cleaned);
    }
    setAlbExtraUrlInput('');
  }

  async function handleSaveAlbum(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !canManageContent) return;
    const primaryCover = albImageUrl.trim() || albGalleryUrls[0] || '';
    if (!albTitle.trim() || !primaryCover) {
      setAlbNotice({ type: 'err', text: 'กรุณากรอกชื่อกิจกรรมและอัปโหลดหรือระบุลิงก์รูปภาพอย่างน้อย 1 ภาพ' });
      return;
    }
    const mergedGallery = Array.from(new Set([primaryCover, ...albGalleryUrls])).slice(
      0,
      MAX_ALBUM_GALLERY_PHOTOS
    );
    setAlbSaving(true);
    setAlbNotice(null);
    try {
      if (editingAlbum) {
        const isExistingFirestore = liveAlbums.some((a) => a.albumId === editingAlbum.albumId);
        if (isExistingFirestore) {
          await updateActivityAlbum(editingAlbum, {
            title: albTitle,
            category: albCategory,
            eventDate: albDate,
            description: albDesc,
            imageUrl: primaryCover,
            galleryImages: mergedGallery,
            photographer: albPhotographer,
            isPinned: albPinned,
            isPublished: true,
          });
        } else {
          await createActivityAlbum({
            albumId: editingAlbum.albumId,
            author: currentUser,
            title: albTitle,
            category: albCategory,
            eventDate: albDate,
            description: albDesc,
            imageUrl: primaryCover,
            galleryImages: mergedGallery,
            photographer: albPhotographer || currentUser.displayName,
            isPinned: albPinned,
            isPublished: true,
          });
        }
      } else {
        await createActivityAlbum({
          author: currentUser,
          title: albTitle,
          category: albCategory,
          eventDate: albDate,
          description: albDesc,
          imageUrl: primaryCover,
          galleryImages: mergedGallery,
          photographer: albPhotographer || currentUser.displayName,
          isPinned: albPinned,
          isPublished: true,
        });
      }
      setAlbNotice({
        type: 'ok',
        text: editingAlbum
          ? `แก้ไขอัลบั้มภาพกิจกรรม (${mergedGallery.length} ภาพ) เรียบร้อยแล้ว`
          : `เพิ่มอัลบั้มภาพกิจกรรมใหม่ (${mergedGallery.length} ภาพ) เรียบร้อยแล้ว`,
      });
      resetAlbumForm();
      setShowAlbumStudio(false);
    } catch (err) {
      setAlbNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกภาพกิจกรรมได้',
      });
    } finally {
      setAlbSaving(false);
    }
  }

  async function handleDeleteLiveAlbum(albumId: string, title: string) {
    if (!canManageContent || !currentUser) return;
    setAlbNotice(null);
    try {
      const isExistingFirestore = liveAlbums.some((a) => a.albumId === albumId);
      if (isExistingFirestore) {
        await deleteActivityAlbum(albumId);
      }
      const isStarter = DEFAULT_ACTIVITY_ALBUMS.some((d) => d.albumId === albumId);
      if (isStarter && !content.hiddenDefaultAlbumIds.includes(albumId)) {
        await saveWebsiteContentConfig({
          actor: currentUser,
          config: {
            ...content,
            hiddenDefaultAlbumIds: [...content.hiddenDefaultAlbumIds, albumId],
          },
        });
      }
      setAlbNotice({ type: 'ok', text: `ลบภาพกิจกรรม "${title}" เรียบร้อยแล้ว` });
    } catch (err) {
      setAlbNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบภาพกิจกรรมได้',
      });
    }
  }

  if (activeTab === 'home') {
    return (
      <div className="space-y-16 pb-16">
        {/* Luxury Glossy Breaking News & PR Strip */}
        {(breakingHeadline || onOpenWelcomePopup) && (
          <div className="lux-obsidian-stage text-white border-b border-amber-300/25">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-300/15 border border-amber-300/40 text-amber-200 font-semibold shrink-0">
                  <Bell className="w-3.5 h-3.5 text-amber-300 lux-diamond-glint" />
                  แจ้งข่าวสารล่าสุด
                </span>
                {breakingHeadline && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('news')}
                    className="text-left text-violet-100 hover:text-amber-100 font-medium truncate cursor-pointer"
                  >
                    {breakingHeadline.title}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {onOpenWelcomePopup && (
                  <button
                    type="button"
                    onClick={onOpenWelcomePopup}
                    className="text-amber-200 hover:text-white font-semibold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 lux-diamond-glint" />
                    ดูประกาศต้อนรับ
                  </button>
                )}
                {canManageContent && onOpenWebsiteCms && (
                  <button
                    type="button"
                    onClick={() => onOpenWebsiteCms('home')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-300/20 border border-amber-300/45 text-amber-100 hover:bg-amber-300/30 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    จัดการเว็บไซต์ (CRUD)
                  </button>
                )}
                {canManageContent && onOpenPopupStudio && (
                  <button
                    type="button"
                    onClick={onOpenPopupStudio}
                    className="text-violet-200 hover:text-white font-medium whitespace-nowrap cursor-pointer"
                  >
                    · แก้ไข Popup PR
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('news')}
                  className="text-amber-200 hover:text-white font-semibold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                >
                  อ่านข่าวประชาสัมพันธ์
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Royal Amethyst, Champagne Gold & Pearlescent Gloss Hero */}
        <section className="relative bg-clinical-grid border-b border-amber-300/30 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, ease: EASE_OUT }}
                className="lg:col-span-6 flex flex-col justify-between lux-glass-card lux-champagne-frame lux-gloss-sheen rounded-3xl p-6 sm:p-10"
              >
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-violet-950 mb-4 inline-flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600 lux-diamond-glint" />
                    {content.hero.eyebrow}
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-950 leading-[1.15] [text-wrap:balance] mb-4">
                    {content.hero.title}
                  </h1>
                  <div className="lux-divider-gold w-28 mb-5" />
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-6">
                    {content.hero.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 pt-4 border-t border-amber-300/30 mb-8">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-violet-900 shrink-0" />
                      <span>
                        <strong className="text-slate-900">{currentShift.label}</strong> ({currentShift.timeRange})
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-violet-900 shrink-0" />
                      <span>รองรับ Username/Password & Google</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={onOpenLeaveSystem}
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CalendarCheck className="w-4 h-4 text-amber-200" />
                    เข้าสู่ระบบจองวันลาออนไลน์
                  </motion.button>
                  {onOpenWelcomePopup && (
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={onOpenWelcomePopup}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 py-3 lux-btn-champagne lux-gloss-sheen text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-4 h-4 text-amber-700" />
                      เปิดประกาศต้อนรับ
                    </motion.button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('gallery')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3 py-3 text-sm font-semibold text-violet-950 hover:text-amber-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 group"
                  >
                    <Camera className="w-4 h-4" />
                    อัลบั้มภาพกิจกรรม
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.42, ease: EASE_OUT }}
                className="lg:col-span-6 relative group min-h-[300px] sm:min-h-[390px] rounded-3xl overflow-hidden lux-champagne-frame bg-[#120728] shadow-2xl"
              >
                <ResilientImage
                  src={content.hero.imageUrl || DEPARTMENT_IMAGES.heroOr}
                  alt={content.hero.title}
                  fallbackTitle={content.hero.title}
                  className="w-full h-full lg:h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#100724]/92 via-[#260e54]/30 to-white/10 pointer-events-none" />
                <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 text-white">
                  <p className="text-xs text-amber-200 font-semibold mb-1.5 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 lux-diamond-glint text-amber-300" />
                    {content.hero.overlayTag}
                  </p>
                  <p className="text-base sm:text-lg font-semibold leading-snug max-w-md text-white">
                    {content.hero.overlayCaption}
                  </p>
                </div>
              </motion.div>
            </div>

            {/* Full-width 4-Column Glossy Readiness Strip */}
            {content.hero.stats.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
                {content.hero.stats.map((stat, idx) => (
                  <motion.div
                    key={`${stat.label}_${idx}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.05 * idx, ease: EASE_OUT }}
                    whileHover={{ y: -3 }}
                    className={
                      stat.accent
                        ? 'lux-obsidian-stage lux-gloss-sheen text-white rounded-2xl p-5 transition-all'
                        : 'lux-glass-card lux-gloss-sheen rounded-2xl p-5 transition-all hover:border-amber-400/50'
                    }
                  >
                    <p className={`text-xs mb-1 ${stat.accent ? 'text-amber-200/90' : 'text-slate-500'}`}>
                      {stat.label}
                    </p>
                    <p
                      className={`text-2xl font-bold tabular-nums ${
                        stat.accent ? 'text-amber-300' : 'text-violet-950'
                      }`}
                    >
                      {stat.value}
                    </p>
                    <p className={`text-xs mt-1 ${stat.accent ? 'text-violet-200/90' : 'text-slate-600'}`}>
                      {stat.sub}
                    </p>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Modern Government Digital Services Bento Grid */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <p className="text-xs font-semibold text-violet-900 mb-2 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              {content.bento.sectionEyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
              {content.bento.sectionTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <motion.div
              whileHover={{ y: -2 }}
              className="md:col-span-7 lux-obsidian-stage lux-gloss-sheen text-white rounded-3xl p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden"
            >
              <div>
                <div className="flex items-center gap-2 text-amber-200 text-xs font-semibold mb-3">
                  <Layers className="w-4 h-4 lux-diamond-glint text-amber-300" />
                  {content.bento.primaryTag}
                </div>
                <h3 className="text-2xl font-bold leading-snug mb-3 [text-wrap:balance]">
                  {content.bento.primaryTitle}
                </h3>
                <p className="text-sm text-violet-100/85 leading-relaxed mb-6">
                  {content.bento.primaryDescription}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLeaveSystem}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 lux-btn-champagne lux-gloss-sheen text-xs font-bold rounded-xl cursor-pointer"
                >
                  {content.bento.primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="md:col-span-5 lux-glass-card lux-champagne-frame lux-gloss-sheen rounded-3xl p-7 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-2 text-violet-950 text-xs font-semibold mb-3">
                  <FileCheck2 className="w-4 h-4 text-amber-600" />
                  {content.bento.secondaryTag}
                </div>
                <h3 className="text-xl font-bold text-slate-950 mb-2">
                  {content.bento.secondaryTitle}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                  {content.bento.secondaryDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('news')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-950 hover:text-amber-700 transition-colors cursor-pointer"
              >
                {content.bento.secondaryCtaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          </div>

          {/* Activity Photo Album Spotlight Strip */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="mt-5 lux-glass-card lux-champagne-frame rounded-3xl p-6 sm:p-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold text-violet-900 mb-1 inline-flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-amber-600" />
                  อัลบั้มภาพกิจกรรมและงานวิชาการกลุ่มงานวิสัญญี
                </p>
                <h3 className="text-xl font-bold text-slate-950">
                  ภาพประทับใจการอบรม ประชุมวิชาการ และกิจกรรมเพื่อประชาชน
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('gallery')}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 lux-btn-royal lux-gloss-sheen text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                ชมอัลบั้มภาพทั้งหมด ({combinedAlbums.length})
                <ArrowRight className="w-3.5 h-3.5 text-amber-200" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {combinedAlbums.slice(0, 3).map((album) => (
                <button
                  key={album.albumId}
                  type="button"
                  onClick={() => onNavigateTab('gallery')}
                  className="group text-left rounded-2xl overflow-hidden lux-champagne-frame bg-white hover:shadow-xl transition-all cursor-pointer"
                >
                  <div className="h-44 overflow-hidden bg-[#120728] relative">
                    <ResilientImage
                      src={album.imageUrl}
                      alt={album.title}
                      fallbackTitle={album.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#100724]/80 via-transparent to-white/10 pointer-events-none" />
                    <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-md bg-violet-950/85 border border-amber-300/35 text-amber-200 text-[11px] font-semibold">
                      {ACTIVITY_CATEGORY_LABELS[album.category]}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-mono-nums text-violet-800 font-semibold mb-1">
                      {album.eventDate}
                    </p>
                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                      {album.title}
                    </h4>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>

          {/* Interactive Leave Working-Days Estimator & Upcoming Thai Holidays */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="mt-5 lux-glass-card rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
          >
            <div className="lg:col-span-7 space-y-4">
              <div>
                <p className="text-xs font-medium text-violet-900 mb-1">
                  เครื่องมือทดลองคำนวณวันทำการล่วงหน้า (หักวันหยุดราชการไทยอัตโนมัติ)
                </p>
                <h3 className="text-lg font-bold text-slate-900">
                  ประเมินจำนวนวันลาสุทธิก่อนยื่นจองจริง
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    วันเริ่มต้น
                  </label>
                  <input
                    type="date"
                    value={estStart}
                    onChange={(e) => {
                      setEstStart(e.target.value);
                      if (e.target.value > estEnd) setEstEnd(e.target.value);
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs font-mono-nums bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    ถึงวันที่
                  </label>
                  <input
                    type="date"
                    min={estStart}
                    value={estEnd}
                    onChange={(e) => setEstEnd(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs font-mono-nums bg-white"
                  />
                </div>
                <div className="bg-violet-50/90 border border-violet-200/90 rounded-xl px-4 py-2 text-xs">
                  <span className="block text-violet-900/80">นับเป็นวันลาสุทธิ</span>
                  <span className="text-lg font-bold text-violet-950 font-mono-nums">
                    {estResult.workingDays} วันทำการ
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                รวม {estResult.calendarDays} วันปฏิทิน · หักวันหยุดสุดสัปดาห์ {estResult.weekendDays} วัน
                {estResult.matchedHolidays.length > 0 &&
                  ` · หักวันหยุดราชการ (${estResult.matchedHolidays.map((h) => h.name).join(', ')})`}
              </p>
            </div>

            <div className="lg:col-span-5 bg-violet-50/50 border border-violet-200/80 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">วันหยุดราชการที่กำลังจะมาถึง</span>
                <button
                  type="button"
                  onClick={onOpenLeaveSystem}
                  className="text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
                >
                  ไปหน้าจองวันลา →
                </button>
              </div>
              <div className="space-y-2">
                {upcomingPublicHolidays.map((h) => (
                  <div
                    key={h.date}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-violet-200/50 last:border-b-0"
                  >
                    <span className="text-slate-800 truncate">{h.name}</span>
                    <span className="font-mono-nums text-violet-900 font-semibold shrink-0">
                      {h.date}
                    </span>
                  </div>
                ))}
                {upcomingPublicHolidays.length === 0 && (
                  <p className="text-xs text-slate-500">ไม่มีวันหยุดราชการเพิ่มเติมในช่วงสิ้นปีนี้</p>
                )}
              </div>
            </div>
          </motion.div>
        </section>

        {/* Interactive Perioperative Patient Journey Timeline */}
        {content.stages.length > 0 && activeStage && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, ease: EASE_OUT }}
              className="surface-soft rounded-3xl p-6 sm:p-8 lg:p-10"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-xs font-medium text-violet-900 mb-2">
                    {content.stagesSectionEyebrow}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    {content.stagesSectionTitle}
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  เลือกคลิกแต่ละขั้นตอนเพื่อดูรายละเอียดมาตรฐานการดูแล
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 bg-violet-100/70 rounded-xl mb-6">
                {content.stages.map((stage) => {
                  const isSelected = stage.id === activeStage.id;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setActiveStageId(stage.id)}
                      className={`relative min-h-[48px] px-3 py-2.5 text-left rounded-lg transition-colors cursor-pointer ${
                        isSelected ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="perioperativeStageBg"
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="absolute inset-0 bg-white rounded-lg shadow-sm"
                        />
                      )}
                      <div className="relative z-10">
                        <span className="text-[11px] font-mono-nums font-semibold text-violet-900 block">
                          ขั้นตอน {stage.step}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold line-clamp-1">
                          {stage.title}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStage.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center border border-violet-200/80 rounded-xl p-6 bg-violet-50/40"
                >
                  <div className="lg:col-span-8 space-y-2">
                    <div className="flex items-center gap-2.5 text-violet-900">
                      <ActiveStageIcon className="w-5 h-5" />
                      <span className="text-xs font-semibold">{activeStage.highlight}</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">{activeStage.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{activeStage.detail}</p>
                  </div>
                  <div className="lg:col-span-4 flex lg:justify-end">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('staff')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 bg-white border border-violet-200 text-slate-800 text-xs font-semibold rounded-xl hover:border-violet-900/40 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      ดูทีมแพทย์และพยาบาลประจำหน่วย
                      <ArrowRight className="w-3.5 h-3.5 text-violet-900" />
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </section>
        )}

        {/* Core Clinical Capabilities */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-medium text-violet-900 mb-2">{content.servicesSectionEyebrow}</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {content.servicesSectionTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('staff')}
              className="text-sm font-medium text-violet-900 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 group"
            >
              ดูทีมบุคลากรและหน่วยบริการ
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {content.services.map((service, idx) => (
              <motion.div
                key={`${service.number}_${idx}`}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.3, delay: idx * 0.05, ease: EASE_OUT }}
                whileHover={{ y: -3 }}
                className="surface-soft hover:border-violet-900/30 rounded-3xl p-6 sm:p-8 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-baseline gap-3 mb-3">
                    <span className="text-sm font-semibold text-violet-900 font-mono-nums">
                      {service.number}
                    </span>
                    <span className="text-xs text-slate-500">{service.englishTitle}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-3">{service.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed mb-6">
                    {service.description}
                  </p>
                </div>
                <p className="text-xs font-medium text-slate-500 pt-4 border-t border-slate-100">
                  {service.availability}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Latest Circulars & PR News */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="surface-soft rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                ข่าวประชาสัมพันธ์และประกาศราชการล่าสุด
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('news')}
                className="text-sm font-medium text-violet-900 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                ดูทั้งหมด
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {combinedAnnouncements.slice(0, 3).map((item) => (
                <button
                  key={item.announcementId}
                  type="button"
                  onClick={() => onNavigateTab('news')}
                  className="text-left border border-violet-200/80 hover:border-violet-600/40 bg-white/80 rounded-2xl p-5 flex flex-col justify-between transition-all cursor-pointer"
                >
                  <div>
                    {item.imageUrl && (
                      <div className="h-32 rounded-xl overflow-hidden mb-3 border border-violet-100">
                        <ResilientImage
                          src={item.imageUrl}
                          alt={item.title}
                          fallbackTitle={item.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-violet-900">
                        {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.publishedDate}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">{item.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{item.summary}</p>
                  </div>
                  <p className="text-xs text-slate-400 mt-4 pt-3 border-t border-slate-100">
                    {item.authorName}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (activeTab === 'about') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-violet-900 mb-2">
              {content.about.eyebrow}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight mb-4 [text-wrap:balance]">
              {content.about.title}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">
              {content.about.summary}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {canManageContent && onOpenWebsiteCms && (
              <button
                type="button"
                onClick={() => onOpenWebsiteCms('about')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-white border border-amber-300/70 text-violet-950 text-xs font-semibold rounded-xl hover:bg-amber-50 cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-4 h-4 text-amber-600" />
                แก้ไขหน้าหน่วยงาน (CMS)
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('staff')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 lux-btn-royal lux-gloss-sheen text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-amber-200" />
              ทำเนียบบุคลากร & สายงาน
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('gallery')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 lux-btn-champagne text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              อัลบั้มภาพกิจกรรม
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <motion.div
            whileHover={{ y: -2 }}
            className="lg:col-span-5 surface-soft purple-sparkle-sheen rounded-3xl p-6 sm:p-8 flex flex-col justify-between"
          >
            <div className="flex items-center gap-5 mb-6">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border border-violet-200 shrink-0">
                <ResilientImage
                  src={content.about.chiefImageUrl || DEPARTMENT_IMAGES.chiefPortrait}
                  alt={`${content.about.chiefName} ${content.about.chiefRoleLabel}`}
                  fallbackTitle={content.about.chiefRoleLabel}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">{content.about.chiefRoleLabel}</p>
                <h2 className="text-lg font-bold text-slate-900">{content.about.chiefName}</h2>
                <p className="text-xs text-violet-900 mt-0.5">{content.about.chiefPosition}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {content.about.chiefQuote}
            </p>
          </motion.div>

          <div className="lg:col-span-7 surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-violet-900 mb-2">วิสัยทัศน์ (Vision)</h3>
              <p className="text-base font-medium text-slate-900 leading-relaxed">
                {content.about.vision}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-violet-900 mb-3">พันธกิจหลัก (Mission)</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                {content.about.missions.map((mission, idx) => (
                  <li key={`${idx}_${mission.slice(0, 12)}`}>{mission}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <section className="surface-soft rounded-3xl p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900 mb-2">{content.about.unitsSectionTitle}</h2>
          <p className="text-sm text-slate-600 mb-6">
            {content.about.unitsSectionSubtitle}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {content.about.units.map((unit, idx) => (
              <motion.div
                key={`${unit.num}_${idx}`}
                whileHover={{ y: -2 }}
                className="border border-violet-200/80 hover:border-violet-900/35 rounded-xl p-5 transition-colors bg-white/70"
              >
                <p className="text-xs text-violet-900 font-medium mb-1 font-mono-nums">{unit.num}</p>
                <h3 className="text-sm font-bold text-slate-900 mb-2">{unit.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{unit.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (activeTab === 'staff') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('about')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            กลับไปข้อมูลหน่วยงาน
          </button>
          <div className="flex flex-wrap items-center gap-3">
            {canManageContent && onOpenWebsiteCms && (
              <button
                type="button"
                onClick={() => onOpenWebsiteCms('staff')}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 bg-white border border-amber-300/70 text-violet-950 text-xs font-semibold rounded-xl hover:bg-amber-50 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-amber-600" />
                แก้ไขทำเนียบบุคลากร (CMS)
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('gallery')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
            >
              ชมภาพกิจกรรมบุคลากร
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 group rounded-2xl overflow-hidden border border-violet-200 min-h-[260px] relative">
            <ResilientImage
              src={content.staffShowcase.banner1ImageUrl || DEPARTMENT_IMAGES.clinicalTeam}
              alt={content.staffShowcase.banner1Label}
              fallbackTitle={content.staffShowcase.banner1Label}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#170d2e]/80 via-transparent to-transparent pointer-events-none" />
            <p className="absolute bottom-4 left-5 text-white text-sm font-semibold">
              {content.staffShowcase.banner1Label}
            </p>
          </div>
          <div className="lg:col-span-6 group rounded-2xl overflow-hidden border border-violet-200 min-h-[260px] relative">
            <ResilientImage
              src={content.staffShowcase.banner2ImageUrl || DEPARTMENT_IMAGES.pacuCare}
              alt={content.staffShowcase.banner2Label}
              fallbackTitle={content.staffShowcase.banner2Label}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#170d2e]/80 via-transparent to-transparent pointer-events-none" />
            <p className="absolute bottom-4 left-5 text-white text-sm font-semibold">
              {content.staffShowcase.banner2Label}
            </p>
          </div>
        </div>

        <section className="surface-soft rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{content.staffShowcase.rosterTitle}</h1>
              <p className="text-sm text-slate-600 mt-1">
                {content.staffShowcase.rosterSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-violet-100/70 rounded-xl">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'physician', label: 'วิสัญญีแพทย์' },
                  { id: 'nurse', label: 'พยาบาลวิสัญญี' },
                  { id: 'support', label: 'งานบริหาร' },
                ] as const
              ).map((tab) => {
                const active = staffUnitFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStaffUnitFilter(tab.id)}
                    className={`relative min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="staffFilterPill"
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="absolute inset-0 bg-white rounded-lg shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence mode="popLayout">
              {filteredStaff.map((person) => (
                <motion.div
                  layout
                  key={person.id}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  whileHover={{ y: -2 }}
                  className="border border-violet-200/80 hover:border-violet-900/35 rounded-xl p-5 transition-colors bg-white/80 flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3.5 mb-3">
                    {person.photoUrl && (
                      <div className="w-12 h-12 rounded-xl overflow-hidden border border-violet-200 shrink-0">
                        <ResilientImage
                          src={person.photoUrl}
                          alt={person.name}
                          fallbackTitle={person.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-violet-900 mb-1">{person.unit}</p>
                      <h3 className="text-base font-bold text-slate-900">{person.name}</h3>
                      <p className="text-xs text-slate-600 mt-1">{person.position}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 pt-3 border-t border-slate-100">
                    {person.specialty}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </section>

        <section className="surface-soft rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-violet-900 text-xs font-medium mb-2">
              <Users className="w-4 h-4" />
              ระบบการจัดสรรอัตรากำลังและเวรปฏิบัติงาน
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              ตารางปฏิบัติงาน 3 ผลัด (เช้า · บ่าย · ดึก) ตลอด 24 ชั่วโมง
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              เจ้าหน้าที่สามารถตรวจสอบยอดวันลาคงเหลือ รายชื่อผู้จองวันลาในแต่ละวัน และยื่นคำขอลาล่วงหน้าผ่านระบบออนไลน์
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onOpenLeaveSystem}
            className="min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            ยื่นคำขอลาออนไลน์
          </motion.button>
        </section>
      </div>
    );
  }

  if (activeTab === 'gallery') {
    const currentLightboxItem =
      lightboxIndex !== null && filteredAlbums[lightboxIndex] ? filteredAlbums[lightboxIndex] : null;

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <section className="lux-obsidian-stage lux-gloss-sheen text-white rounded-3xl p-6 sm:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 lux-diamond-glint text-amber-300" />
              คลังภาพกิจกรรมกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              อัลบั้มภาพกิจกรรม ประชุมวิชาการ และภารกิจบริการสุขภาพ
            </h1>
            <p className="text-sm text-violet-100/85 leading-relaxed">
              รวบรวมภาพความประทับใจจากงานประชุมวิชาการ การฝึกอบรมทักษะทางวิสัญญี กิจกรรมเพื่อสังคม และสวัสดิการส่งเสริมความผูกพันของบุคลากร
            </p>
          </div>
          {canManageContent ? (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onOpenWebsiteCms && (
                <button
                  type="button"
                  onClick={() => onOpenWebsiteCms('gallery')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 bg-white/10 border border-amber-300/45 text-amber-100 text-xs font-semibold rounded-xl hover:bg-white/20 cursor-pointer whitespace-nowrap"
                >
                  <Globe className="w-4 h-4" />
                  จัดการอัลบั้มใน CMS
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (showAlbumStudio && !editingAlbum) {
                    setShowAlbumStudio(false);
                  } else {
                    resetAlbumForm();
                    setShowAlbumStudio(true);
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 lux-btn-champagne lux-gloss-sheen text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4" />
                {showAlbumStudio && !editingAlbum ? 'ซ่อนฟอร์มอัพโหลดภาพ' : 'เพิ่มภาพกิจกรรมใหม่'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignInForFeedback || onOpenLeaveSystem}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-white/10 border border-amber-300/35 text-amber-100 text-xs font-semibold rounded-xl hover:bg-white/20 cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              เจ้าหน้าที่เข้าสู่ระบบเพื่อจัดการอัลบั้ม
            </button>
          )}
        </section>

        {albNotice && (
          <div
            className={`rounded-xl p-4 text-sm font-medium border flex items-center justify-between gap-4 ${
              albNotice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{albNotice.text}</span>
            <button
              type="button"
              onClick={() => setAlbNotice(null)}
              className="text-xs hover:underline cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Inline Authorized Activity Album Upload Studio */}
        <AnimatePresence>
          {canManageContent && showAlbumStudio && (
            <motion.section
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5 border border-violet-300/70"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-violet-900">
                  <Camera className="w-5 h-5" />
                  <h2 className="text-lg font-bold text-slate-900">
                    {editingAlbum ? 'แก้ไขข้อมูลภาพกิจกรรม' : 'อัปโหลดภาพกิจกรรมใหม่เข้าสู่อัลบั้ม'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAlbumStudio(false);
                    resetAlbumForm();
                  }}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveAlbum} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ชื่อกิจกรรม *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.ALBUM_TITLE_MAX}
                      value={albTitle}
                      onChange={(e) => setAlbTitle(e.target.value)}
                      placeholder="เช่น ประชุมวิชาการวิสัญญีประจำปี 2569"
                      className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      หมวดหมู่กิจกรรม
                    </label>
                    <select
                      value={albCategory}
                      onChange={(e) => setAlbCategory(e.target.value as ActivityCategory)}
                      className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(ACTIVITY_CATEGORY_LABELS) as ActivityCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {ACTIVITY_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      วันที่จัดกิจกรรม
                    </label>
                    <input
                      type="date"
                      required
                      value={albDate}
                      onChange={(e) => setAlbDate(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm font-mono-nums bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ผู้บันทึกภาพ / หน่วยงานผู้จัด
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.PHOTOGRAPHER_MAX}
                      value={albPhotographer}
                      onChange={(e) => setAlbPhotographer(e.target.value)}
                      placeholder="เช่น งานโสตทัศนูปกรณ์ / งานการพยาบาลวิสัญญี"
                      className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={albPinned}
                        onChange={(e) => setAlbPinned(e.target.checked)}
                        className="w-4 h-4 accent-violet-900"
                      />
                      ปักหมุดแสดงเด่นหน้าแรก
                    </label>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    อัปโหลดภาพกิจกรรม (เลือกได้หลายภาพพร้อมกัน สูงสุด {MAX_ALBUM_GALLERY_PHOTOS} ภาพต่ออัลบั้ม)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-violet-50 border border-violet-300 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-4 h-4" />
                      {albUploading ? 'กำลังอัปโหลด...' : 'เลือกหลายรูปภาพ'}
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        disabled={albUploading}
                        onChange={handleAlbumImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={albExtraUrlInput}
                      onChange={(e) => setAlbExtraUrlInput(e.target.value)}
                      placeholder="หรือวาง URL รูปภาพแล้วกดเพิ่มเข้าชุดภาพ"
                      className="flex-1 min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-xs bg-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAddExtraAlbumUrl}
                      className="min-h-[42px] px-4 py-2 bg-violet-100 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-200 cursor-pointer whitespace-nowrap"
                    >
                      + เพิ่มลิงก์ภาพ
                    </button>
                  </div>

                  {(() => {
                    const previewList = Array.from(
                      new Set([albImageUrl, ...albGalleryUrls].filter(Boolean))
                    );
                    if (previewList.length === 0) return null;
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 pt-1">
                        {previewList.map((url, idx) => {
                          const isCover = url === albImageUrl || (idx === 0 && !albImageUrl);
                          return (
                            <div
                              key={`${url}_${idx}`}
                              className={`relative rounded-xl overflow-hidden border ${
                                isCover ? 'border-violet-700 ring-2 ring-violet-400/40' : 'border-violet-200'
                              }`}
                            >
                              <ResilientImage
                                src={url}
                                alt={`ภาพที่ ${idx + 1}`}
                                fallbackTitle={`ภาพ ${idx + 1}`}
                                className="w-full h-20 object-cover"
                              />
                              <div className="p-1.5 bg-white flex items-center justify-between gap-1 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() => setAlbImageUrl(url)}
                                  className={`font-semibold cursor-pointer ${
                                    isCover ? 'text-violet-900' : 'text-slate-600 hover:text-violet-900'
                                  }`}
                                >
                                  {isCover ? 'ภาพปก' : 'ตั้งเป็นปก'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = previewList.filter((u) => u !== url);
                                    setAlbGalleryUrls(next);
                                    if (albImageUrl === url) {
                                      setAlbImageUrl(next[0] || '');
                                    }
                                  }}
                                  className="text-red-600 hover:underline cursor-pointer"
                                >
                                  ลบ
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    คำบรรยายภาพกิจกรรม
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={SCHEMA_LIMITS.ALBUM_DESC_MAX}
                    value={albDesc}
                    onChange={(e) => setAlbDesc(e.target.value)}
                    placeholder="รายละเอียดกิจกรรม ภาพรวมบรรยากาศ และกลุ่มเป้าหมาย..."
                    className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAlbumStudio(false);
                      resetAlbumForm();
                    }}
                    className="min-h-[42px] px-4 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={albSaving || albUploading}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {albSaving ? 'กำลังบันทึก...' : editingAlbum ? 'บันทึกการแก้ไขภาพ' : 'บันทึกขึ้นอัลบั้มกิจกรรม'}
                  </button>
                </div>
              </form>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Gallery Filter Tabs */}
        <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-slate-900">
              แสดงภาพกิจกรรม ({filteredAlbums.length} รายการ)
            </h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-violet-100/70 rounded-xl">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'conference', label: 'ประชุมวิชาการ' },
                  { id: 'workshop', label: 'อบรมเชิงปฏิบัติการ' },
                  { id: 'outreach', label: 'กิจกรรมสาธารณประโยชน์' },
                  { id: 'wellness', label: 'สวัสดิการและทีม' },
                ] as const
              ).map((cat) => {
                const active = albumCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAlbumCategory(cat.id)}
                    className={`relative min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="albumCategoryPill"
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="absolute inset-0 bg-white rounded-lg shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAlbums.map((album, index) => {
              const photoCount = getAlbumPhotos(album).length;
              return (
                <motion.article
                  key={album.albumId}
                  layout
                  whileHover={{ y: -3 }}
                  className="bg-white border border-violet-200/80 hover:border-violet-600/50 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs transition-all"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => openAlbumLightbox(index)}
                      className="w-full h-52 bg-violet-950 relative overflow-hidden group block text-left cursor-pointer"
                    >
                      <ResilientImage
                        src={album.imageUrl}
                        alt={album.title}
                        fallbackTitle={album.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#170d2e]/75 via-transparent to-transparent pointer-events-none" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] text-white">
                        <span className="font-semibold text-violet-100">
                          {ACTIVITY_CATEGORY_LABELS[album.category]}
                          {photoCount > 1 ? ` · ${photoCount} ภาพ` : ''}
                        </span>
                        <span className="font-mono-nums text-violet-100">
                          {album.eventDate}
                        </span>
                      </div>
                    </button>

                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">{album.photographer || album.authorName}</span>
                        {album.isPinned && (
                          <span className="text-violet-900 font-semibold shrink-0">· ภาพเด่น</span>
                        )}
                      </div>
                      <h3
                        onClick={() => openAlbumLightbox(index)}
                        className="text-base font-bold text-slate-900 hover:text-violet-900 cursor-pointer leading-snug"
                      >
                        {album.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {album.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openAlbumLightbox(index)}
                      className="text-violet-900 font-semibold hover:underline cursor-pointer"
                    >
                      ขยายชมอัลบั้ม ({photoCount} ภาพ)
                    </button>
                    {canManageContent && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditAlbum(album)}
                          className="p-1.5 text-violet-900 hover:bg-violet-50 rounded-lg cursor-pointer"
                          aria-label="แก้ไขภาพกิจกรรม"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLiveAlbum(album.albumId, album.title)}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          aria-label="ลบภาพกิจกรรม"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* Multi-Photo Full-Screen Interactive Lightbox Modal */}
        <AnimatePresence>
          {currentLightboxItem && lightboxIndex !== null && (() => {
            const albumPhotos = getAlbumPhotos(currentLightboxItem);
            const activePhotoUrl = albumPhotos[lightboxPhotoIndex] || currentLightboxItem.imageUrl;
            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setLightboxIndex(null)}
                className="fixed inset-0 z-50 bg-[#0d061b]/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-4xl w-full lux-obsidian-stage lux-champagne-frame rounded-3xl overflow-hidden text-white shadow-2xl"
                >
                  <div className="relative bg-black/60 max-h-[58vh] min-h-[260px] flex items-center justify-center overflow-hidden">
                    <ResilientImage
                      src={activePhotoUrl}
                      alt={`${currentLightboxItem.title} (${lightboxPhotoIndex + 1})`}
                      fallbackTitle={currentLightboxItem.title}
                      className="w-full max-h-[58vh] object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(null)}
                      className="absolute top-3 right-3 p-2.5 bg-black/60 hover:bg-black/80 text-white rounded-xl cursor-pointer"
                      aria-label="ปิดหน้าต่าง"
                    >
                      <X className="w-5 h-5" />
                    </button>
                    {(albumPhotos.length > 1 || filteredAlbums.length > 1) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (albumPhotos.length > 1) {
                              setLightboxPhotoIndex(
                                (lightboxPhotoIndex - 1 + albumPhotos.length) % albumPhotos.length
                              );
                            } else {
                              setLightboxIndex(
                                (lightboxIndex - 1 + filteredAlbums.length) % filteredAlbums.length
                              );
                              setLightboxPhotoIndex(0);
                            }
                          }}
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 bg-black/60 hover:bg-violet-900/90 text-white rounded-xl cursor-pointer"
                          aria-label="ภาพก่อนหน้า"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (albumPhotos.length > 1) {
                              setLightboxPhotoIndex((lightboxPhotoIndex + 1) % albumPhotos.length);
                            } else {
                              setLightboxIndex((lightboxIndex + 1) % filteredAlbums.length);
                              setLightboxPhotoIndex(0);
                            }
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 bg-black/60 hover:bg-violet-900/90 text-white rounded-xl cursor-pointer"
                          aria-label="ภาพถัดไป"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {albumPhotos.length > 1 && (
                    <div className="px-6 pt-3 pb-1 bg-[#140a2b] flex items-center gap-2 overflow-x-auto">
                      {albumPhotos.map((photoUrl, pIdx) => (
                        <button
                          key={`${photoUrl}_${pIdx}`}
                          type="button"
                          onClick={() => setLightboxPhotoIndex(pIdx)}
                          className={`relative w-16 h-11 rounded-lg overflow-hidden shrink-0 border transition-all cursor-pointer ${
                            pIdx === lightboxPhotoIndex
                              ? 'border-fuchsia-400 ring-2 ring-fuchsia-400/50 opacity-100'
                              : 'border-white/15 opacity-60 hover:opacity-100'
                          }`}
                        >
                          <ResilientImage
                            src={photoUrl}
                            alt={`ภาพย่อย ${pIdx + 1}`}
                            fallbackTitle={`${pIdx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="p-6 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fuchsia-200">
                      <span className="font-semibold">
                        {ACTIVITY_CATEGORY_LABELS[currentLightboxItem.category]} ·{' '}
                        {currentLightboxItem.photographer || currentLightboxItem.authorName}
                      </span>
                      <span className="font-mono-nums">
                        {currentLightboxItem.eventDate} · ภาพที่ {lightboxPhotoIndex + 1}/{albumPhotos.length} (อัลบั้ม {lightboxIndex + 1}/{filteredAlbums.length})
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-white">
                      {currentLightboxItem.title}
                    </h3>
                    <p className="text-sm text-violet-100/85 leading-relaxed">
                      {currentLightboxItem.description}
                    </p>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </div>
    );
  }

  // PR News Update, Announcements, Leave Policies, ITA Feedback & Contact Page
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      <section className="lux-glass-card lux-champagne-frame lux-gloss-sheen rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-violet-950 mb-1 inline-flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-amber-600" />
              ศูนย์อัปเดตข่าวประชาสัมพันธ์ หนังสือเวียน และธรรมาภิบาลภาครัฐ (ITA)
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-950">
              ข่าวประชาสัมพันธ์ ประกาศราชการ และคู่มือปฏิบัติงาน
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenWelcomePopup && (
              <button
                type="button"
                onClick={onOpenWelcomePopup}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 lux-btn-champagne text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                เปิด Popup ประชาสัมพันธ์
              </button>
            )}
            {canManageContent && onOpenWebsiteCms && (
              <button
                type="button"
                onClick={() => onOpenWebsiteCms('news')}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white border border-amber-300/60 text-violet-950 text-xs font-semibold rounded-xl hover:bg-amber-50 cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-amber-600" />
                จัดการเว็บไซต์ (CRUD)
              </button>
            )}
            {canManageContent && onOpenPopupStudio && (
              <button
                type="button"
                onClick={onOpenPopupStudio}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white border border-amber-300/60 text-violet-950 text-xs font-semibold rounded-xl hover:bg-amber-50 cursor-pointer whitespace-nowrap"
              >
                จัดการ Popup ต้อนรับ
              </button>
            )}
            {canManageContent && (
              <button
                type="button"
                onClick={() => {
                  if (showPrStudio && !editingNews) {
                    setShowPrStudio(false);
                  } else {
                    resetPrForm();
                    setShowPrStudio(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 lux-btn-royal lux-gloss-sheen text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-amber-200" />
                {showPrStudio && !editingNews ? 'ปิดสตูดิโออัปเดตข่าว' : 'อัปเดตข่าวประชาสัมพันธ์ใหม่'}
              </button>
            )}
          </div>
        </div>

        {prNotice && (
          <div
            className={`rounded-xl p-4 text-sm font-medium border flex items-center justify-between gap-4 ${
              prNotice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{prNotice.text}</span>
            <button
              type="button"
              onClick={() => setPrNotice(null)}
              className="text-xs hover:underline cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Inline Authorized PR News Publishing Studio */}
        <AnimatePresence>
          {canManageContent && showPrStudio && (
            <motion.form
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              onSubmit={handleSavePrNews}
              className="bg-violet-50/70 border border-violet-200 rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {editingNews ? 'แก้ไขข่าวประชาสัมพันธ์ / ประกาศ' : 'เผยแพร่ข่าวประชาสัมพันธ์ใหม่ขึ้นหน้าเว็บไซต์'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowPrStudio(false);
                    resetPrForm();
                  }}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หัวข้อข่าว / ประกาศ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                    value={prTitle}
                    onChange={(e) => setPrTitle(e.target.value)}
                    placeholder="เช่น ประชาสัมพันธ์กำหนดการอบรม CPR ประจำเดือน"
                    className="w-full min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หมวดหมู่
                  </label>
                  <select
                    value={prCategory}
                    onChange={(e) => setPrCategory(e.target.value as AnnouncementCategory)}
                    className="w-full min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                  >
                    <option value="news">ข่าวประชาสัมพันธ์</option>
                    <option value="circular">หนังสือเวียน / คำสั่ง</option>
                    <option value="ita">เปิดเผยข้อมูลภาครัฐ (ITA)</option>
                    <option value="sop">คู่มือ / มาตรฐานปฏิบัติงาน</option>
                    <option value="schedule">ตารางเวรและบริการ</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วันที่เผยแพร่
                  </label>
                  <input
                    type="date"
                    required
                    value={prDate}
                    onChange={(e) => setPrDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-sm bg-white font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เนื้อหาข่าว / สาระสำคัญ *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX}
                  value={prSummary}
                  onChange={(e) => setPrSummary(e.target.value)}
                  placeholder="ระบุรายละเอียดข่าวประชาสัมพันธ์ กำหนดการ หรือคำแนะนำสำหรับบุคลากร..."
                  className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-8">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รูปภาพประกอบข่าวประชาสัมพันธ์ (ไม่บังคับ)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-violet-300 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-50 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {prUploadingImg ? 'กำลังอัปโหลด...' : 'อัปโหลดภาพปก'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={prUploadingImg}
                        onChange={handlePrImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={prImageUrl}
                      onChange={(e) => setPrImageUrl(e.target.value)}
                      placeholder="URL ภาพปก หรือเว้นว่าง"
                      className="flex-1 min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white font-mono"
                    />
                  </div>
                </div>
                {prImageUrl && (
                  <div className="md:col-span-4 h-20 rounded-xl overflow-hidden border border-violet-200">
                    <ResilientImage
                      src={prImageUrl}
                      alt="ภาพปกข่าว"
                      fallbackTitle="ภาพปกข่าว"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-violet-200/60">
                <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prPinned}
                      onChange={(e) => setPrPinned(e.target.checked)}
                      className="w-4 h-4 accent-violet-900"
                    />
                    ปักหมุดเป็นข่าวสำคัญ
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prSendBroadcast}
                      onChange={(e) => setPrSendBroadcast(e.target.checked)}
                      className="w-4 h-4 accent-violet-900"
                    />
                    ส่งแจ้งเตือนข่าวสารเข้า LINE ทันทีที่เผยแพร่
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={prSaving || prUploadingImg}
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {prSaving ? 'กำลังบันทึก...' : editingNews ? 'อัปเดตข่าวประชาสัมพันธ์' : 'เผยแพร่ข่าวขึ้นหน้าเว็บ'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-violet-100/70 rounded-xl">
          {(
            [
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'news', label: 'ข่าวประชาสัมพันธ์' },
              { id: 'circular', label: 'หนังสือเวียน' },
              { id: 'ita', label: 'ข้อมูล ITA' },
              { id: 'sop', label: 'คู่มือ SOP' },
              { id: 'schedule', label: 'ตารางเวร' },
            ] as const
          ).map((cat) => {
            const active = newsCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setNewsCategory(cat.id)}
                className={`relative min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="newsCategoryPill"
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="absolute inset-0 bg-white rounded-lg shadow-sm"
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-violet-100">
          <AnimatePresence mode="popLayout">
            {filteredAnnouncements.map((item) => {
              return (
                <motion.article
                  layout
                  key={item.announcementId}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="py-5 first:pt-0 last:pb-0 flex flex-col sm:flex-row gap-5 items-start"
                >
                  {item.imageUrl && (
                    <div className="w-full sm:w-48 h-32 rounded-2xl overflow-hidden border border-violet-200 shrink-0">
                      <ResilientImage
                        src={item.imageUrl}
                        alt={item.title}
                        fallbackTitle={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-violet-900">
                        {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.publishedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.authorName}</span>
                      {item.isPinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-fuchsia-800 font-semibold">ปักหมุดข่าวสำคัญ</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-1.5">
                      {item.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>

                    {canManageContent && (
                      <div className="flex flex-wrap items-center gap-2 mt-3 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={broadcastingId === item.announcementId}
                          onClick={() => handleQuickBroadcast(item)}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-lg hover:bg-violet-100 cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          {broadcastingId === item.announcementId
                            ? 'กำลังส่ง...'
                            : 'ส่งแจ้งเตือนข่าวสาร LINE'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditPr(item)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLiveNews(item)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 bg-white border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบ
                        </button>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      </section>

      <section className="surface-soft rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-violet-900 text-xs font-medium">
            <FileText className="w-4 h-4" />
            {content.leavePoliciesSubtitle}
          </div>
          {canManageContent && onOpenWebsiteCms && (
            <button
              type="button"
              onClick={() => onOpenWebsiteCms('policies_contact')}
              className="text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
            >
              แก้ไขตารางสิทธิลาและข้อมูลติดต่อ (CMS)
            </button>
          )}
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-5">
          {content.leavePoliciesTitle}
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-3 pr-4 font-medium">ประเภทการลา</th>
                <th className="py-3 px-4 font-medium">สิทธิข้าราชการ</th>
                <th className="py-3 px-4 font-medium">สิทธิสายสนับสนุน / ธุรการ (พกส.)</th>
                <th className="py-3 pl-4 font-medium">เงื่อนไขสำคัญ / แนวทางปฏิบัติ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {content.leavePolicies.map((policy, idx) => (
                <tr key={`${policy.type}_${idx}`} className="hover:bg-violet-50/40">
                  <td className="py-3.5 pr-4 font-semibold text-slate-900">{policy.type}</td>
                  <td className="py-3.5 px-4 text-slate-700 tabular-nums">{policy.civilServant}</td>
                  <td className="py-3.5 px-4 text-slate-700 tabular-nums">{policy.govEmployee}</td>
                  <td className="py-3.5 pl-4 text-slate-600">{policy.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ITA Feedback & Suggestions Transparency Box */}
      <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-violet-900 flex items-center gap-1.5 mb-1">
              <MessageSquarePlus className="w-4 h-4" />
              ช่องทางรับฟังความคิดเห็นและติดตามความโปร่งใส (ITA Feedback Box)
            </p>
            <h2 className="text-xl font-bold text-slate-900">
              กล่องรับข้อเสนอแนะ คำชมเชย และสอบถามข้อมูลหน่วยงาน
            </h2>
          </div>
          {isVerifiedSignedIn && currentUser && (
            <span className="text-xs text-slate-600">
              ผู้ส่งที่ยืนยันตัวตน: <strong className="text-slate-900">{currentUser.displayName}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-violet-200/80 rounded-2xl p-5 sm:p-6">
            {isVerifiedSignedIn && currentUser ? (
              <form onSubmit={handleSubmitItaFeedback} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    หมวดหมู่เรื่องที่ติดต่อ
                  </label>
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value as ItaFeedbackCategory)}
                    className="w-full min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                  >
                    {(Object.keys(ITA_CATEGORY_LABELS) as ItaFeedbackCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {ITA_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    หัวข้อเรื่อง
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={fbSubject}
                    onChange={(e) => setFbSubject(e.target.value)}
                    placeholder="เช่น ข้อเสนอแนะปรับปรุงการนัดหมายคลินิก PAC"
                    className="w-full min-h-[42px] px-3 py-2 border border-violet-200 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    รายละเอียดข้อเสนอแนะ / ข้อคำถาม
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    placeholder="ระบุรายละเอียดเพื่อให้ฝ่ายบริหารและผู้รับผิดชอบ ITA พิจารณาดำเนินการ..."
                    className="w-full px-3 py-2 border border-violet-200 rounded-xl text-sm"
                  />
                </div>

                {fbFeedbackToast && (
                  <p
                    className={`text-xs rounded-xl px-3.5 py-2.5 flex items-center gap-2 ${
                      fbFeedbackToast.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{fbFeedbackToast.text}</span>
                  </p>
                )}

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={fbSubmitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  {fbSubmitting ? 'กำลังส่งข้อมูล...' : 'ส่งเรื่องเข้าสู่ระบบ ITA'}
                </motion.button>
              </form>
            ) : (
              <div className="py-6 text-center space-y-4">
                <p className="text-sm font-semibold text-slate-900">
                  กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนส่งข้อเสนอแนะ ITA
                </p>
                <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                  รองรับทั้ง Username/Password รายบุคคล และบัญชี Google เพื่อป้องกันสแปมและติดตามสถานะตอบกลับจากฝ่ายบริหาร
                </p>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={onSignInForFeedback || onOpenLeaveSystem}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  เข้าสู่ระบบเจ้าหน้าที่
                </motion.button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-violet-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              รายการข้อเสนอแนะของฉันและคำชี้แจง ({myItaFeedbacks.length})
            </h3>
            {!isVerifiedSignedIn ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                เข้าสู่ระบบเพื่อดูประวัติข้อเสนอแนะและการตอบกลับจากเจ้าหน้าที่
              </p>
            ) : myItaFeedbacks.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                ยังไม่มีประวัติการส่งข้อเสนอแนะในบัญชีนี้
              </p>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {myItaFeedbacks.map((fb) => (
                  <div
                    key={fb.feedbackId}
                    className="border border-slate-200 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-violet-900">
                        {ITA_CATEGORY_LABELS[fb.category]}
                      </span>
                      <span
                        className={`font-semibold ${
                          fb.status === 'resolved'
                            ? 'text-emerald-700'
                            : fb.status === 'in_review'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {ITA_STATUS_LABELS[fb.status]}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{fb.subject}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{fb.message}</p>
                    {fb.adminReply && (
                      <div className="bg-violet-50/80 border border-violet-200 rounded-lg p-3 text-xs text-slate-800">
                        <p className="font-semibold text-violet-900 mb-0.5">คำชี้แจงจากฝ่ายบริหาร / HR:</p>
                        <p>{fb.adminReply}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white border border-violet-200/80 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="flex items-start gap-3">
          <MapPin className="w-5 h-5 text-violet-900 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">{content.contact.addressTitle}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {content.contact.addressDetail}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Phone className="w-5 h-5 text-violet-900 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">{content.contact.phoneTitle}</h3>
            <p className="text-sm text-slate-600 tabular-nums">
              {content.contact.phoneDetail}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Mail className="w-5 h-5 text-violet-900 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">{content.contact.infoTitle}</h3>
            <p className="text-sm text-slate-600 mb-2">
              {content.contact.infoDetail}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-violet-900 font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>{content.contact.infoBadge}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
