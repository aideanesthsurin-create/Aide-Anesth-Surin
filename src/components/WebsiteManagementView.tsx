import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Home,
  ImagePlus,
  LayoutGrid,
  Megaphone,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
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
  DEFAULT_WEBSITE_CONTENT_CONFIG,
  DEPARTMENT_IMAGES,
  GOVERNMENT_LEAVE_POLICIES,
} from '../data/departmentContent';
import {
  adminUpdateAnnouncement,
  broadcastNewsNotification,
  createActivityAlbum,
  deleteActivityAlbum,
  publishAnnouncement,
  removeAnnouncement,
  saveWebsiteContentConfig,
  updateActivityAlbum,
  uploadPublicMediaImage,
} from '../lib/leaveService';
import {
  ACTIVITY_CATEGORY_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  MAX_ALBUM_GALLERY_PHOTOS,
  SCHEMA_LIMITS,
  type ActivityAlbumItem,
  type ActivityCategory,
  type Announcement,
  type AnnouncementCategory,
  type UserProfile,
  type WebsiteContentConfig,
  type WebsitePublicStaffMember,
  type WebsiteStaffCategory,
  type WebsiteStageIconKey,
  type WelcomePopupConfig,
} from '../types/anesthesiology';
import type { PublicPageTab } from './PortalPages';
import { ResilientImage } from './ResilientImage';
import { WelcomePopupStudio } from './WelcomePopupStudio';

export type WebsiteCmsTab =
  | 'home'
  | 'care'
  | 'about'
  | 'staff'
  | 'news'
  | 'gallery'
  | 'policies_contact'
  | 'popup';

interface WebsiteManagementViewProps {
  currentUser: UserProfile;
  websiteContent: WebsiteContentConfig;
  liveAnnouncements: Announcement[];
  allAnnouncementsAdmin: Announcement[];
  liveAlbums: ActivityAlbumItem[];
  allAlbumsAdmin: ActivityAlbumItem[];
  welcomePopupConfig: WelcomePopupConfig;
  initialTab?: WebsiteCmsTab;
  onPreviewPublicTab: (tab: PublicPageTab) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const CMS_TABS: Array<{
  id: WebsiteCmsTab;
  label: string;
  previewTab: PublicPageTab;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'หน้าแรก & แบนเนอร์', previewTab: 'home', icon: Home },
  { id: 'care', label: 'ขั้นตอนดูแล & บริการ', previewTab: 'home', icon: Stethoscope },
  { id: 'about', label: 'เกี่ยวกับหน่วยงาน', previewTab: 'about', icon: Building2 },
  { id: 'staff', label: 'ทำเนียบบุคลากรเว็บ', previewTab: 'staff', icon: Users },
  { id: 'news', label: 'ข่าวประชาสัมพันธ์ & ITA', previewTab: 'news', icon: FileText },
  { id: 'gallery', label: 'อัลบั้มภาพกิจกรรม', previewTab: 'gallery', icon: Camera },
  { id: 'policies_contact', label: 'ตารางสิทธิลา & ติดต่อ', previewTab: 'news', icon: Phone },
  { id: 'popup', label: 'Popup ประชาสัมพันธ์', previewTab: 'home', icon: Megaphone },
];

const STAFF_CATEGORY_LABELS: Record<WebsiteStaffCategory, string> = {
  physician: 'วิสัญญีแพทย์',
  nurse: 'พยาบาลวิสัญญี',
  support: 'งานบริหาร / สนับสนุน',
};

const STAGE_ICON_OPTIONS: Array<{ value: WebsiteStageIconKey; label: string }> = [
  { value: 'stethoscope', label: 'ตรวจประเมิน (Stethoscope)' },
  { value: 'shield', label: 'ความปลอดภัย (Shield)' },
  { value: 'activity', label: 'เฝ้าระวังสัญญาณชีพ (Activity)' },
  { value: 'heart', label: 'ฟื้นตัว / ดูแล (Heart)' },
];

function getTodayIso(): string {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
}

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export function WebsiteManagementView({
  currentUser,
  websiteContent,
  liveAnnouncements,
  allAnnouncementsAdmin,
  liveAlbums,
  allAlbumsAdmin,
  welcomePopupConfig,
  initialTab,
  onPreviewPublicTab,
}: WebsiteManagementViewProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const [activeTab, setActiveTab] = useState<WebsiteCmsTab>(initialTab || 'home');
  const [draft, setDraft] = useState<WebsiteContentConfig>(websiteContent);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Staff tab filters & inline add/edit
  const [staffSearch, setStaffSearch] = useState<string>('');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState<'all' | WebsiteStaffCategory>('all');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [newMissionText, setNewMissionText] = useState<string>('');

  // News CRUD state
  const [newsSearch, setNewsSearch] = useState<string>('');
  const [newsCategoryFilter, setNewsCategoryFilter] = useState<'all' | AnnouncementCategory>('all');
  const [showNewsForm, setShowNewsForm] = useState<boolean>(false);
  const [editingNewsItem, setEditingNewsItem] = useState<Announcement | null>(null);
  const [newsTitle, setNewsTitle] = useState<string>('');
  const [newsCategory, setNewsCategory] = useState<AnnouncementCategory>('news');
  const [newsDate, setNewsDate] = useState<string>(todayIso);
  const [newsSummary, setNewsSummary] = useState<string>('');
  const [newsImageUrl, setNewsImageUrl] = useState<string>('');
  const [newsPinned, setNewsPinned] = useState<boolean>(true);
  const [newsPublished, setNewsPublished] = useState<boolean>(true);
  const [newsSendBroadcast, setNewsSendBroadcast] = useState<boolean>(false);
  const [newsSaving, setNewsSaving] = useState<boolean>(false);
  const [broadcastingNewsId, setBroadcastingNewsId] = useState<string | null>(null);
  const [confirmDeleteNewsId, setConfirmDeleteNewsId] = useState<string | null>(null);

  // Albums CRUD state
  const [albumSearch, setAlbumSearch] = useState<string>('');
  const [albumCategoryFilter, setAlbumCategoryFilter] = useState<'all' | ActivityCategory>('all');
  const [showAlbumForm, setShowAlbumForm] = useState<boolean>(false);
  const [editingAlbumItem, setEditingAlbumItem] = useState<ActivityAlbumItem | null>(null);
  const [albTitle, setAlbTitle] = useState<string>('');
  const [albCategory, setAlbCategory] = useState<ActivityCategory>('conference');
  const [albDate, setAlbDate] = useState<string>(todayIso);
  const [albPhotographer, setAlbPhotographer] = useState<string>(currentUser.displayName);
  const [albDesc, setAlbDesc] = useState<string>('');
  const [albImageUrl, setAlbImageUrl] = useState<string>('');
  const [albGalleryUrls, setAlbGalleryUrls] = useState<string[]>([]);
  const [albExtraUrlInput, setAlbExtraUrlInput] = useState<string>('');
  const [albPinned, setAlbPinned] = useState<boolean>(false);
  const [albPublished, setAlbPublished] = useState<boolean>(true);
  const [albSaving, setAlbSaving] = useState<boolean>(false);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (!isDirty) {
      setDraft(websiteContent);
    }
  }, [websiteContent, isDirty]);

  function updateDraft(updater: (prev: WebsiteContentConfig) => WebsiteContentConfig) {
    setDraft((prev) => updater(prev));
    setIsDirty(true);
  }

  async function handleImageFileUpload(
    file: File | undefined,
    fieldKey: string,
    onUrl: (url: string) => void,
    label: string
  ) {
    if (!file) return;
    setUploadingField(fieldKey);
    setFeedback(null);
    try {
      const res = await uploadPublicMediaImage(file);
      onUrl(res.url);
      setFeedback({ type: 'ok', text: `อัปโหลดรูปภาพ${label} (${res.name}) สำเร็จ` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      });
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSaveWebsiteContent(auditSummary?: string) {
    setSavingConfig(true);
    setFeedback(null);
    try {
      await saveWebsiteContentConfig({
        actor: currentUser,
        config: draft,
        auditSummary,
      });
      setIsDirty(false);
      setConfirmResetAll(false);
      setFeedback({
        type: 'ok',
        text: 'บันทึกและเผยแพร่เนื้อหาหน้าเว็บไซต์ขึ้นคลาวด์เรียบร้อยแล้ว ผู้เข้าชมทุกคนจะเห็นข้อมูลล่าสุดทันที',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกเนื้อหาเว็บไซต์ได้',
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleResetAllToDefaults() {
    setSavingConfig(true);
    setFeedback(null);
    try {
      await saveWebsiteContentConfig({
        actor: currentUser,
        config: DEFAULT_WEBSITE_CONTENT_CONFIG,
        auditSummary: 'คืนค่าเนื้อหาหน้าเว็บไซต์ทั้งหมดกลับสู่ค่าเริ่มต้นระบบ',
      });
      setDraft(DEFAULT_WEBSITE_CONTENT_CONFIG);
      setIsDirty(false);
      setConfirmResetAll(false);
      setFeedback({
        type: 'ok',
        text: 'คืนค่าเนื้อหาหน้าเว็บไซต์ทั้งหมดเป็นค่าเริ่มต้นเรียบร้อยแล้ว',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถคืนค่าเริ่มต้นได้',
      });
    } finally {
      setSavingConfig(false);
    }
  }

  // Merge Firestore announcements with non-hidden defaults
  const liveAnnouncementPool = useMemo(() => {
    const map = new Map<string, Announcement>();
    for (const item of liveAnnouncements) {
      map.set(item.announcementId, item);
    }
    for (const item of allAnnouncementsAdmin) {
      map.set(item.announcementId, item);
    }
    return map;
  }, [liveAnnouncements, allAnnouncementsAdmin]);

  const hiddenAnnSet = useMemo(
    () => new Set(draft.hiddenDefaultAnnouncementIds || []),
    [draft.hiddenDefaultAnnouncementIds]
  );

  const managedAnnouncements = useMemo(() => {
    const map = new Map<string, Announcement & { source: 'firestore' | 'default' }>();
    for (const def of DEFAULT_ANNOUNCEMENTS) {
      if (!hiddenAnnSet.has(def.announcementId) && !liveAnnouncementPool.has(def.announcementId)) {
        map.set(def.announcementId, { ...(def as Announcement), source: 'default' });
      }
    }
    for (const item of liveAnnouncementPool.values()) {
      map.set(item.announcementId, { ...item, source: 'firestore' });
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.publishedDate.localeCompare(a.publishedDate);
    });
  }, [liveAnnouncementPool, hiddenAnnSet]);

  const filteredManagedAnnouncements = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return managedAnnouncements.filter((item) => {
      if (newsCategoryFilter !== 'all' && item.category !== newsCategoryFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.summary.toLowerCase().includes(q) &&
        !item.authorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [managedAnnouncements, newsCategoryFilter, newsSearch]);

  // Merge Firestore albums with non-hidden defaults
  const liveAlbumPool = useMemo(() => {
    const map = new Map<string, ActivityAlbumItem>();
    for (const item of liveAlbums) {
      map.set(item.albumId, item);
    }
    for (const item of allAlbumsAdmin) {
      map.set(item.albumId, item);
    }
    return map;
  }, [liveAlbums, allAlbumsAdmin]);

  const hiddenAlbSet = useMemo(
    () => new Set(draft.hiddenDefaultAlbumIds || []),
    [draft.hiddenDefaultAlbumIds]
  );

  const managedAlbums = useMemo(() => {
    const map = new Map<string, ActivityAlbumItem & { source: 'firestore' | 'default' }>();
    for (const def of DEFAULT_ACTIVITY_ALBUMS) {
      if (!hiddenAlbSet.has(def.albumId) && !liveAlbumPool.has(def.albumId)) {
        map.set(def.albumId, { ...(def as ActivityAlbumItem), source: 'default' });
      }
    }
    for (const item of liveAlbumPool.values()) {
      map.set(item.albumId, { ...item, source: 'firestore' });
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.eventDate.localeCompare(a.eventDate);
    });
  }, [liveAlbumPool, hiddenAlbSet]);

  const filteredManagedAlbums = useMemo(() => {
    const q = albumSearch.trim().toLowerCase();
    return managedAlbums.filter((item) => {
      if (albumCategoryFilter !== 'all' && item.category !== albumCategoryFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.photographer.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [managedAlbums, albumCategoryFilter, albumSearch]);

  // News handlers
  function resetNewsForm() {
    setEditingNewsItem(null);
    setNewsTitle('');
    setNewsCategory('news');
    setNewsDate(todayIso);
    setNewsSummary('');
    setNewsImageUrl('');
    setNewsPinned(true);
    setNewsPublished(true);
    setNewsSendBroadcast(false);
  }

  function startEditNews(item: Announcement) {
    setEditingNewsItem(item);
    setNewsTitle(item.title);
    setNewsCategory(item.category);
    setNewsDate(item.publishedDate);
    setNewsSummary(item.summary);
    setNewsImageUrl(item.imageUrl || '');
    setNewsPinned(item.isPinned);
    setNewsPublished(item.isPublished);
    setNewsSendBroadcast(false);
    setShowNewsForm(true);
  }

  async function handleSubmitNews(e: React.FormEvent) {
    e.preventDefault();
    if (!newsTitle.trim() || !newsSummary.trim()) return;
    setNewsSaving(true);
    setFeedback(null);
    try {
      if (editingNewsItem) {
        const existsInFirestore = liveAnnouncementPool.has(editingNewsItem.announcementId);
        if (existsInFirestore) {
          await adminUpdateAnnouncement(editingNewsItem, {
            title: newsTitle,
            category: newsCategory,
            summary: newsSummary,
            imageUrl: newsImageUrl,
            publishedDate: newsDate,
            isPinned: newsPinned,
            isPublished: newsPublished,
          });
        } else {
          // Promote starter default into Firestore preserving its ID
          await publishAnnouncement({
            author: currentUser,
            announcementId: editingNewsItem.announcementId,
            title: newsTitle,
            category: newsCategory,
            summary: newsSummary,
            imageUrl: newsImageUrl,
            publishedDate: newsDate,
            isPinned: newsPinned,
            isPublished: newsPublished,
          });
        }
      } else {
        await publishAnnouncement({
          author: currentUser,
          title: newsTitle,
          category: newsCategory,
          summary: newsSummary,
          imageUrl: newsImageUrl,
          publishedDate: newsDate,
          isPinned: newsPinned,
          isPublished: newsPublished,
        });
      }

      let broadcastInfo = '';
      if (newsSendBroadcast && newsPublished) {
        const bRes = await broadcastNewsNotification({
          title: newsTitle,
          category: newsCategory,
          summary: newsSummary,
          publishedDate: newsDate,
          senderName: currentUser.displayName,
        });
        broadcastInfo = ` · ${bRes.detail}`;
      }

      setFeedback({
        type: 'ok',
        text: `${editingNewsItem ? 'บันทึกการแก้ไขข่าว/ประกาศ' : 'เผยแพร่ข่าว/ประกาศใหม่'}เรียบร้อยแล้ว${broadcastInfo}`,
      });
      resetNewsForm();
      setShowNewsForm(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข่าวประชาสัมพันธ์ได้',
      });
    } finally {
      setNewsSaving(false);
    }
  }

  async function handleDeleteNews(item: Announcement & { source: 'firestore' | 'default' }) {
    setFeedback(null);
    try {
      const isStarterId = DEFAULT_ANNOUNCEMENTS.some(
        (d) => d.announcementId === item.announcementId
      );
      if (liveAnnouncementPool.has(item.announcementId)) {
        await removeAnnouncement(item.announcementId);
      }
      if (isStarterId) {
        const nextConfig: WebsiteContentConfig = {
          ...draft,
          hiddenDefaultAnnouncementIds: Array.from(
            new Set([...(draft.hiddenDefaultAnnouncementIds || []), item.announcementId])
          ),
        };
        setDraft(nextConfig);
        await saveWebsiteContentConfig({
          actor: currentUser,
          config: nextConfig,
          auditSummary: `ลบ/ซ่อนประกาศเริ่มต้น: ${item.title}`,
        });
      }
      setConfirmDeleteNewsId(null);
      setFeedback({ type: 'ok', text: `ลบข่าว "${item.title}" ออกจากเว็บไซต์แล้ว` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบข่าวประชาสัมพันธ์ได้',
      });
    }
  }

  async function handleRestoreDefaultAnnouncements() {
    setFeedback(null);
    try {
      const nextConfig: WebsiteContentConfig = {
        ...draft,
        hiddenDefaultAnnouncementIds: [],
      };
      setDraft(nextConfig);
      await saveWebsiteContentConfig({
        actor: currentUser,
        config: nextConfig,
        auditSummary: 'กู้คืนข่าว/ประกาศเริ่มต้นขึ้นหน้าเว็บไซต์',
      });
      setFeedback({ type: 'ok', text: 'กู้คืนประกาศเริ่มต้นทั้งหมดเรียบร้อยแล้ว' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถกู้คืนประกาศเริ่มต้นได้',
      });
    }
  }

  async function handleBroadcastNews(item: Announcement) {
    setBroadcastingNewsId(item.announcementId);
    setFeedback(null);
    try {
      const res = await broadcastNewsNotification({
        title: item.title,
        category: item.category,
        summary: item.summary,
        publishedDate: item.publishedDate,
        senderName: currentUser.displayName,
      });
      setFeedback({ type: 'ok', text: `ส่งแจ้งเตือนข่าวสาร "${item.title}" แล้ว — ${res.detail}` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนข่าวสารได้',
      });
    } finally {
      setBroadcastingNewsId(null);
    }
  }

  // Album handlers
  function resetAlbumForm() {
    setEditingAlbumItem(null);
    setAlbTitle('');
    setAlbCategory('conference');
    setAlbDate(todayIso);
    setAlbPhotographer(currentUser.displayName);
    setAlbDesc('');
    setAlbImageUrl('');
    setAlbGalleryUrls([]);
    setAlbExtraUrlInput('');
    setAlbPinned(false);
    setAlbPublished(true);
  }

  function startEditAlbum(item: ActivityAlbumItem) {
    const photos = Array.from(new Set([item.imageUrl, ...(item.galleryImages || [])].filter(Boolean)));
    setEditingAlbumItem(item);
    setAlbTitle(item.title);
    setAlbCategory(item.category);
    setAlbDate(item.eventDate);
    setAlbPhotographer(item.photographer);
    setAlbDesc(item.description);
    setAlbImageUrl(item.imageUrl);
    setAlbGalleryUrls(photos);
    setAlbExtraUrlInput('');
    setAlbPinned(item.isPinned);
    setAlbPublished(item.isPublished);
    setShowAlbumForm(true);
  }

  async function handleAlbumMultiUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingField('album_multi');
    setFeedback(null);
    try {
      const urls: string[] = [];
      for (const file of files.slice(0, MAX_ALBUM_GALLERY_PHOTOS)) {
        const res = await uploadPublicMediaImage(file);
        urls.push(res.url);
      }
      const next = Array.from(new Set([...albGalleryUrls, ...urls])).slice(
        0,
        MAX_ALBUM_GALLERY_PHOTOS
      );
      setAlbGalleryUrls(next);
      if (!albImageUrl && next[0]) setAlbImageUrl(next[0]);
      setFeedback({ type: 'ok', text: `อัปโหลดภาพเข้าอัลบั้มสำเร็จ ${urls.length} ภาพ` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพอัลบั้มได้',
      });
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  }

  async function handleSubmitAlbum(e: React.FormEvent) {
    e.preventDefault();
    const cover = albImageUrl.trim() || albGalleryUrls[0] || '';
    if (!albTitle.trim() || !cover) {
      setFeedback({
        type: 'err',
        text: 'กรุณากรอกชื่อกิจกรรมและอัปโหลดหรือระบุลิงก์ภาพอย่างน้อย 1 ภาพ',
      });
      return;
    }
    const mergedGallery = Array.from(new Set([cover, ...albGalleryUrls])).slice(
      0,
      MAX_ALBUM_GALLERY_PHOTOS
    );
    setAlbSaving(true);
    setFeedback(null);
    try {
      if (editingAlbumItem) {
        if (liveAlbumPool.has(editingAlbumItem.albumId)) {
          await updateActivityAlbum(editingAlbumItem, {
            title: albTitle,
            category: albCategory,
            eventDate: albDate,
            description: albDesc,
            imageUrl: cover,
            galleryImages: mergedGallery,
            photographer: albPhotographer,
            isPinned: albPinned,
            isPublished: albPublished,
          });
        } else {
          await createActivityAlbum({
            author: currentUser,
            albumId: editingAlbumItem.albumId,
            title: albTitle,
            category: albCategory,
            eventDate: albDate,
            description: albDesc,
            imageUrl: cover,
            galleryImages: mergedGallery,
            photographer: albPhotographer || currentUser.displayName,
            isPinned: albPinned,
            isPublished: albPublished,
          });
        }
      } else {
        await createActivityAlbum({
          author: currentUser,
          title: albTitle,
          category: albCategory,
          eventDate: albDate,
          description: albDesc,
          imageUrl: cover,
          galleryImages: mergedGallery,
          photographer: albPhotographer || currentUser.displayName,
          isPinned: albPinned,
          isPublished: albPublished,
        });
      }
      setFeedback({
        type: 'ok',
        text: `${editingAlbumItem ? 'บันทึกการแก้ไขอัลบั้ม' : 'เพิ่มอัลบั้มกิจกรรมใหม่'} (${mergedGallery.length} ภาพ) เรียบร้อยแล้ว`,
      });
      resetAlbumForm();
      setShowAlbumForm(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกอัลบั้มภาพกิจกรรมได้',
      });
    } finally {
      setAlbSaving(false);
    }
  }

  async function handleDeleteAlbum(item: ActivityAlbumItem & { source: 'firestore' | 'default' }) {
    setFeedback(null);
    try {
      const isStarterId = DEFAULT_ACTIVITY_ALBUMS.some((d) => d.albumId === item.albumId);
      if (liveAlbumPool.has(item.albumId)) {
        await deleteActivityAlbum(item.albumId);
      }
      if (isStarterId) {
        const nextConfig: WebsiteContentConfig = {
          ...draft,
          hiddenDefaultAlbumIds: Array.from(
            new Set([...(draft.hiddenDefaultAlbumIds || []), item.albumId])
          ),
        };
        setDraft(nextConfig);
        await saveWebsiteContentConfig({
          actor: currentUser,
          config: nextConfig,
          auditSummary: `ลบ/ซ่อนอัลบั้มเริ่มต้น: ${item.title}`,
        });
      }
      setConfirmDeleteAlbumId(null);
      setFeedback({ type: 'ok', text: `ลบอัลบั้ม "${item.title}" ออกจากเว็บไซต์แล้ว` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบอัลบั้มภาพกิจกรรมได้',
      });
    }
  }

  async function handleRestoreDefaultAlbums() {
    setFeedback(null);
    try {
      const nextConfig: WebsiteContentConfig = {
        ...draft,
        hiddenDefaultAlbumIds: [],
      };
      setDraft(nextConfig);
      await saveWebsiteContentConfig({
        actor: currentUser,
        config: nextConfig,
        auditSummary: 'กู้คืนอัลบั้มภาพกิจกรรมเริ่มต้นขึ้นหน้าเว็บไซต์',
      });
      setFeedback({ type: 'ok', text: 'กู้คืนอัลบั้มภาพกิจกรรมเริ่มต้นทั้งหมดเรียบร้อยแล้ว' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถกู้คืนอัลบั้มเริ่มต้นได้',
      });
    }
  }

  // Staff member helper
  function handleAddPublicStaffMember() {
    const newMember: WebsitePublicStaffMember = {
      id: `st_${Date.now().toString(36)}`,
      name: 'บุคลากรใหม่',
      position: 'ตำแหน่งปฏิบัติงาน',
      unit: 'กลุ่มงานวิสัญญีวิทยา',
      specialty: 'ความเชี่ยวชาญ / ขอบเขตงานรับผิดชอบ',
      category: 'nurse',
      photoUrl: '',
    };
    updateDraft((prev) => ({
      ...prev,
      staffShowcase: {
        ...prev.staffShowcase,
        members: [newMember, ...prev.staffShowcase.members],
      },
    }));
    setStaffCategoryFilter('all');
    setStaffSearch('');
    setEditingStaffId(newMember.id);
  }

  const activeTabMeta = CMS_TABS.find((t) => t.id === activeTab) || CMS_TABS[0];
  const isConfigTab =
    activeTab === 'home' ||
    activeTab === 'care' ||
    activeTab === 'about' ||
    activeTab === 'staff' ||
    activeTab === 'policies_contact';

  const filteredPublicStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return draft.staffShowcase.members.filter((m) => {
      if (staffCategoryFilter !== 'all' && m.category !== staffCategoryFilter) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.position.toLowerCase().includes(q) &&
        !m.unit.toLowerCase().includes(q) &&
        !m.specialty.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [draft.staffShowcase.members, staffCategoryFilter, staffSearch]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Studio Header */}
      <section className="lux-obsidian-stage lux-champagne-frame lux-gloss-sheen text-white rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-amber-300 lux-diamond-glint" />
              ศูนย์จัดการเนื้อหาเว็บไซต์สาธารณะ · Website Management Studio (Full CRUD)
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              จัดการข้อมูลเว็บไซต์กลุ่มงานวิสัญญีวิทยาทั้งหมด
            </h1>
            <p className="text-xs sm:text-sm text-violet-100/85 leading-relaxed">
              เพิ่ม แก้ไข เรียงลำดับ และลบเนื้อหาได้ครบทุกหน้าเว็บ: แบนเนอร์หน้าแรก, สถิติ, ขั้นตอนดูแล, ภารกิจบริการ, ข้อมูลหน่วยงาน/หัวหน้า, ทำเนียบบุคลากร, ข่าวสาร/ITA, อัลบั้มภาพ, สิทธิวันลา, ติดต่อ และ Popup
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onPreviewPublicTab(activeTabMeta.previewTab)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white/12 hover:bg-white/20 border border-amber-300/40 text-amber-100 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              ดูหน้าเว็บไซต์จริง
            </button>

            {isConfigTab && (
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveWebsiteContent()}
                className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 lux-btn-champagne lux-gloss-sheen text-xs font-bold rounded-xl transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {savingConfig
                  ? 'กำลังบันทึก...'
                  : isDirty
                    ? 'บันทึกการแก้ไขขึ้นเว็บ *'
                    : 'บันทึกการแก้ไขขึ้นเว็บ'}
              </button>
            )}
          </div>
        </div>

        {/* Live Overview Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mt-6 pt-5 border-t border-white/15 text-xs">
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">สถิติหน้าแรก</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {draft.hero.stats.length} ช่อง
            </span>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">ขั้นตอน & บริการ</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {draft.stages.length} / {draft.services.length}
            </span>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">โครงสร้างหน่วยงาน</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {draft.about.units.length} หน่วย
            </span>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">ทำเนียบบุคลากรเว็บ</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {draft.staffShowcase.members.length} คน
            </span>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">ข่าว / ประกาศ</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {managedAnnouncements.length} เรื่อง
            </span>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5">
            <span className="text-violet-200/80 block">อัลบั้มกิจกรรม</span>
            <span className="text-base font-bold text-amber-200 tabular-nums">
              {managedAlbums.length} อัลบั้ม
            </span>
          </div>
        </div>
      </section>

      {/* Unsaved Changes Banner + Reset Control */}
      {(isDirty || isConfigTab) && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 border border-violet-200/80 rounded-2xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <LayoutGrid className="w-4 h-4 text-violet-900 shrink-0" />
            {isDirty ? (
              <span className="font-semibold text-amber-800">
                มีการแก้ไขที่ยังไม่ได้กด &ldquo;บันทึกการแก้ไขขึ้นเว็บ&rdquo; — กดบันทึกเพื่ออัปเดตหน้าเว็บสาธารณะทันที
              </span>
            ) : (
              <span>
                อัปเดตล่าสุดโดย: <strong>{websiteContent.updatedByName || 'ระบบเริ่มต้น'}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={() => {
                  setDraft(websiteContent);
                  setIsDirty(false);
                }}
                className="min-h-[34px] px-3 py-1 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium cursor-pointer whitespace-nowrap"
              >
                ยกเลิกการแก้ไขที่ยังไม่บันทึก
              </button>
            )}
            {!confirmResetAll ? (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 border border-violet-200 text-violet-900 rounded-lg hover:bg-violet-50 font-medium cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                คืนค่าเนื้อหาเริ่มต้นทั้งหมด
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                <span className="text-red-900 font-semibold">ยืนยันคืนค่าเริ่มต้นทั้งหมด?</span>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={handleResetAllToDefaults}
                  className="px-2 py-0.5 bg-red-700 text-white rounded font-semibold cursor-pointer"
                >
                  ยืนยัน
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="px-2 py-0.5 text-slate-700 hover:underline cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl p-4 text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 ${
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

      {/* 8-Tab CMS Selector */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-violet-100/80 border border-violet-200/70 rounded-2xl">
        {CMS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active ? 'text-violet-950 font-semibold' : 'text-slate-600 hover:text-violet-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="websiteCmsTabPill"
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="absolute inset-0 bg-white rounded-xl shadow-sm border border-violet-200/70"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HOME HERO, KPI STATS & BENTO */}
      {activeTab === 'home' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">ส่วนหัวหน้าแรก (Hero Banner & ภาพปก)</h2>
                <p className="text-xs text-slate-600">
                  แก้ไขข้อความพาดหัว คำอธิบาย ป้ายกำกับ และอัปโหลดภาพปกห้องผ่าตัด/หน่วยงานบนหน้าแรก
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveWebsiteContent('อัปเดตส่วนหัวหน้าแรกและสถิติ')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-amber-200" />
                {savingConfig ? 'กำลังบันทึก...' : 'บันทึกหน้าแรก'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ข้อความแถบเหนือหัวข้อหลัก (Eyebrow)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={draft.hero.eyebrow}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, hero: { ...p.hero, eyebrow: e.target.value } }))
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อหัวข้อหลักหน้าแรก (H1) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={draft.hero.title}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, hero: { ...p.hero, title: e.target.value } }))
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 border border-violet-200 rounded-xl text-sm font-semibold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    คำอธิบายจุดเด่นหน่วยงาน
                  </label>
                  <textarea
                    rows={3}
                    maxLength={800}
                    value={draft.hero.description}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, hero: { ...p.hero, description: e.target.value } }))
                    }
                    className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ข้อความบนภาพ (บรรทัดบน)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={draft.hero.overlayTag}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, hero: { ...p.hero, overlayTag: e.target.value } }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ข้อความบนภาพ (คำบรรยาย)
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={draft.hero.overlayCaption}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          hero: { ...p.hero, overlayCaption: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-3 bg-violet-50/50 border border-violet-200/80 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">ภาพปกหน้าแรก (Hero Image)</span>
                  {draft.hero.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({ ...p, hero: { ...p.hero, imageUrl: '' } }))
                      }
                      className="text-[11px] font-semibold text-violet-900 hover:underline cursor-pointer"
                    >
                      ใช้ภาพเริ่มต้น
                    </button>
                  )}
                </div>

                <div className="h-44 rounded-2xl overflow-hidden border border-violet-200 bg-[#120728]">
                  <ResilientImage
                    src={draft.hero.imageUrl || DEPARTMENT_IMAGES.heroOr}
                    alt="ตัวอย่างภาพปกหน้าแรก"
                    fallbackTitle="ภาพปกหน้าแรก"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingField === 'hero_img' ? 'กำลังอัปโหลด...' : 'อัปโหลดภาพปกใหม่'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingField === 'hero_img'}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        handleImageFileUpload(
                          file,
                          'hero_img',
                          (url) =>
                            updateDraft((p) => ({ ...p, hero: { ...p.hero, imageUrl: url } })),
                          'ปกหน้าแรก'
                        );
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={draft.hero.imageUrl}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, hero: { ...p.hero, imageUrl: e.target.value } }))
                    }
                    placeholder="หรือวาง URL รูปภาพ (เว้นว่างเพื่อใช้ภาพเริ่มต้น)"
                    className="flex-1 min-w-[180px] min-h-[38px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white font-mono"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* KPI Stats CRUD */}
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  แถบการ์ดสถิติความพร้อมหน้าแรก ({draft.hero.stats.length}/8 ช่อง)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข ย้ายลำดับ หรือลบการ์ดตัวเลขแสดงศักยภาพหน่วยงานบนหน้าแรก
                </p>
              </div>
              <button
                type="button"
                disabled={draft.hero.stats.length >= 8}
                onClick={() =>
                  updateDraft((p) => ({
                    ...p,
                    hero: {
                      ...p.hero,
                      stats: [
                        ...p.hero.stats,
                        { label: 'รายการสถิติใหม่', value: '100%', sub: 'รายละเอียดเพิ่มเติม', accent: false },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                เพิ่มการ์ดสถิติ
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.hero.stats.map((stat, idx) => (
                <div
                  key={`stat_${idx}`}
                  className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900 tabular-nums">
                      การ์ดที่ {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            hero: { ...p.hero, stats: moveItem(p.hero.stats, idx, -1) },
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                        aria-label="เลื่อนขึ้น"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.hero.stats.length - 1}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            hero: { ...p.hero, stats: moveItem(p.hero.stats, idx, 1) },
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                        aria-label="เลื่อนลง"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            hero: {
                              ...p.hero,
                              stats: p.hero.stats.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        aria-label="ลบการ์ดสถิติ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        หัวข้อสถิติ *
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={stat.label}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            hero: {
                              ...p.hero,
                              stats: p.hero.stats.map((s, i) =>
                                i === idx ? { ...s, label: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        ค่าที่แสดงเด่น *
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={stat.value}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            hero: {
                              ...p.hero,
                              stats: p.hero.stats.map((s, i) =>
                                i === idx ? { ...s, value: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-bold bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        คำอธิบายย่อย
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={stat.sub}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            hero: {
                              ...p.hero,
                              stats: p.hero.stats.map((s, i) =>
                                i === idx ? { ...s, sub: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={stat.accent}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              hero: {
                                ...p.hero,
                                stats: p.hero.stats.map((s, i) =>
                                  i === idx ? { ...s, accent: e.target.checked } : s
                                ),
                              },
                            }))
                          }
                          className="w-4 h-4 accent-violet-900"
                        />
                        เน้นสีเข้มพรีเมียม (การ์ดเด่น)
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Digital Services Bento Grid */}
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">กล่องแนะนำบริการดิจิทัล (Bento Cards)</h2>
                <p className="text-xs text-slate-600">
                  ปรับแต่งข้อความในการ์ดแนะนำระบบจองวันลา และการ์ดข่าวประชาสัมพันธ์/ITA บนหน้าแรก
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveWebsiteContent('อัปเดตข้อความ Bento หน้าแรก')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-amber-200" />
                บันทึกการแก้ไข
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ป้ายกำกับหมวดบริการ</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.bento.sectionEyebrow}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, sectionEyebrow: e.target.value },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">หัวข้อหมวดบริการดิจิทัล</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.bento.sectionTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, sectionTitle: e.target.value },
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-violet-200/80 rounded-2xl p-4 space-y-3 bg-white/80">
                <p className="text-xs font-bold text-violet-950">การ์ดซ้าย (การ์ดหลักสีเข้ม · ระบบจองวันลา)</p>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.bento.primaryTag}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, primaryTag: e.target.value },
                    }))
                  }
                  placeholder="ป้ายกำกับ"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <input
                  type="text"
                  maxLength={240}
                  value={draft.bento.primaryTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, primaryTitle: e.target.value },
                    }))
                  }
                  placeholder="หัวข้อหลัก"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                />
                <textarea
                  rows={3}
                  maxLength={600}
                  value={draft.bento.primaryDescription}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, primaryDescription: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={draft.bento.primaryCtaLabel}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, primaryCtaLabel: e.target.value },
                    }))
                  }
                  placeholder="ข้อความปุ่มกด"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>

              <div className="border border-violet-200/80 rounded-2xl p-4 space-y-3 bg-white/80">
                <p className="text-xs font-bold text-violet-950">การ์ดขวา (ข่าวประชาสัมพันธ์และ ITA)</p>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.bento.secondaryTag}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, secondaryTag: e.target.value },
                    }))
                  }
                  placeholder="ป้ายกำกับ"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <input
                  type="text"
                  maxLength={240}
                  value={draft.bento.secondaryTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, secondaryTitle: e.target.value },
                    }))
                  }
                  placeholder="หัวข้อหลัก"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                />
                <textarea
                  rows={3}
                  maxLength={600}
                  value={draft.bento.secondaryDescription}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, secondaryDescription: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={draft.bento.secondaryCtaLabel}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      bento: { ...p.bento, secondaryCtaLabel: e.target.value },
                    }))
                  }
                  placeholder="ข้อความลิงก์กด"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: PERIOPERATIVE STAGES & CLINICAL SERVICES */}
      {activeTab === 'care' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  ขั้นตอนการดูแลผู้ป่วยทางวิสัญญี ({draft.stages.length}/10 ขั้นตอน)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข ย้ายลำดับ หรือลบแท็บขั้นตอนบริการบนหน้าแรก
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={draft.stages.length >= 10}
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      stages: [
                        ...p.stages,
                        {
                          id: `stage_${Date.now().toString(36)}`,
                          step: String(p.stages.length + 1).padStart(2, '0'),
                          title: 'ขั้นตอนใหม่',
                          detail: 'รายละเอียดมาตรฐานการดูแลผู้ป่วยระยะผ่าตัด',
                          highlight: 'มาตรฐานความปลอดภัย HA / WHO',
                          iconKey: 'stethoscope',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มขั้นตอน
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => handleSaveWebsiteContent('อัปเดตขั้นตอนดูแลผู้ป่วยและภารกิจบริการ')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-amber-200" />
                  {savingConfig ? 'กำลังบันทึก...' : 'บันทึกขึ้นเว็บ'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ข้อความกำกับหัวข้อ</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.stagesSectionEyebrow}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stagesSectionEyebrow: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อหัวข้อใหญ่</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.stagesSectionTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, stagesSectionTitle: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            <div className="space-y-4">
              {draft.stages.map((st, idx) => (
                <div
                  key={st.id}
                  className="bg-white border border-violet-200/80 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900">
                      ขั้นตอนที่ {st.step} · {st.title}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((p) => ({ ...p, stages: moveItem(p.stages, idx, -1) }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.stages.length - 1}
                        onClick={() =>
                          updateDraft((p) => ({ ...p, stages: moveItem(p.stages, idx, 1) }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">เลขลำดับ</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={st.step}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === idx ? { ...x, step: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono-nums"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ชื่อขั้นตอน *</label>
                      <input
                        type="text"
                        maxLength={160}
                        value={st.title}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === idx ? { ...x, title: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ไอคอน</label>
                      <select
                        value={st.iconKey}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === idx
                                ? { ...x, iconKey: e.target.value as WebsiteStageIconKey }
                                : x
                            ),
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                      >
                        {STAGE_ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ป้ายกำกับเวลา/สถานที่</label>
                      <input
                        type="text"
                        maxLength={160}
                        value={st.highlight}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === idx ? { ...x, highlight: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                    </div>
                    <div className="md:col-span-12">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">รายละเอียด</label>
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={st.detail}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === idx ? { ...x, detail: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Clinical Services CRUD */}
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  ภารกิจบริการวิสัญญีวิทยาทางคลินิก ({draft.services.length}/16 รายการ)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข เรียงลำดับ หรือลบการ์ดขอบเขตการให้บริการด้านล่างของหน้าแรก
                </p>
              </div>
              <button
                type="button"
                disabled={draft.services.length >= 16}
                onClick={() =>
                  updateDraft((p) => ({
                    ...p,
                    services: [
                      ...p.services,
                      {
                        number: `${String(p.services.length + 1).padStart(2, '0')}.`,
                        title: 'บริการทางคลินิกใหม่',
                        englishTitle: 'New Clinical Service',
                        description: 'รายละเอียดการให้บริการทางวิสัญญีวิทยา',
                        availability: 'เวลาให้บริการและสถานที่',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                เพิ่มรายการบริการ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ข้อความกำกับหัวข้อ</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.servicesSectionEyebrow}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, servicesSectionEyebrow: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">หัวข้อหลักภารกิจบริการ</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.servicesSectionTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, servicesSectionTitle: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.services.map((svc, idx) => (
                <div
                  key={`svc_${idx}`}
                  className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900">
                      {svc.number} {svc.title}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((p) => ({ ...p, services: moveItem(p.services, idx, -1) }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.services.length - 1}
                        onClick={() =>
                          updateDraft((p) => ({ ...p, services: moveItem(p.services, idx, 1) }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            services: p.services.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ลำดับ</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={svc.number}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            services: p.services.map((x, i) =>
                              i === idx ? { ...x, number: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs font-mono-nums"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ชื่อภาษาอังกฤษ</label>
                      <input
                        type="text"
                        maxLength={160}
                        value={svc.englishTitle}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            services: p.services.map((x, i) =>
                              i === idx ? { ...x, englishTitle: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={160}
                    value={svc.title}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        services: p.services.map((x, i) =>
                          i === idx ? { ...x, title: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="ชื่อบริการ *"
                    className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                  <textarea
                    rows={3}
                    maxLength={800}
                    value={svc.description}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        services: p.services.map((x, i) =>
                          i === idx ? { ...x, description: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                  <input
                    type="text"
                    maxLength={160}
                    value={svc.availability}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        services: p.services.map((x, i) =>
                          i === idx ? { ...x, availability: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="เวลาเปิดให้บริการ / สถานที่"
                    className="w-full min-h-[36px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: ABOUT DEPARTMENT, CHIEF, VISION, MISSIONS & ORG UNITS */}
      {activeTab === 'about' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">ข้อมูลหน่วยงาน หัวหน้ากลุ่มงาน วิสัยทัศน์ และพันธกิจ</h2>
                <p className="text-xs text-slate-600">
                  จัดการหน้า &ldquo;เกี่ยวกับหน่วยงาน&rdquo; ทั้งข้อความแนะนำ ภาพหัวหน้ากลุ่มงาน วิสัยทัศน์ และรายการพันธกิจ
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveWebsiteContent('อัปเดตหน้าเกี่ยวกับหน่วยงาน')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-amber-200" />
                {savingConfig ? 'กำลังบันทึก...' : 'บันทึกขึ้นเว็บ'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ข้อความกำกับหัวข้อ</label>
                <input
                  type="text"
                  maxLength={160}
                  value={draft.about.eyebrow}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, about: { ...p.about, eyebrow: e.target.value } }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">หัวข้อหน้าเกี่ยวกับหน่วยงาน *</label>
                <input
                  type="text"
                  maxLength={200}
                  value={draft.about.title}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, about: { ...p.about, title: e.target.value } }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm font-semibold bg-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">คำอธิบายภาพรวมหน่วยงาน</label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={draft.about.summary}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, about: { ...p.about, summary: e.target.value } }))
                  }
                  className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-violet-100">
              <div className="lg:col-span-5 bg-violet-50/50 border border-violet-200/80 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold text-slate-900">การ์ดหัวหน้ากลุ่มงานวิสัญญีวิทยา</p>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border border-violet-200 shrink-0 bg-white">
                    <ResilientImage
                      src={draft.about.chiefImageUrl || DEPARTMENT_IMAGES.chiefPortrait}
                      alt={draft.about.chiefName}
                      fallbackTitle="หัวหน้ากลุ่มงาน"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-2 flex-1">
                    <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingField === 'chief_img' ? 'กำลังอัปโหลด...' : 'อัปโหลดรูปหัวหน้า'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingField === 'chief_img'}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          handleImageFileUpload(
                            file,
                            'chief_img',
                            (url) =>
                              updateDraft((p) => ({
                                ...p,
                                about: { ...p.about, chiefImageUrl: url },
                              })),
                            'หัวหน้ากลุ่มงาน'
                          );
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    {draft.about.chiefImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            about: { ...p.about, chiefImageUrl: '' },
                          }))
                        }
                        className="block text-[11px] font-semibold text-violet-900 hover:underline cursor-pointer"
                      >
                        ใช้ภาพเริ่มต้น
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.about.chiefRoleLabel}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      about: { ...p.about, chiefRoleLabel: e.target.value },
                    }))
                  }
                  placeholder="ป้ายบทบาท เช่น หัวหน้ากลุ่มงานวิสัญญีวิทยา"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={draft.about.chiefName}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      about: { ...p.about, chiefName: e.target.value },
                    }))
                  }
                  placeholder="ชื่อ-นามสกุลหัวหน้า"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                />
                <input
                  type="text"
                  maxLength={160}
                  value={draft.about.chiefPosition}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      about: { ...p.about, chiefPosition: e.target.value },
                    }))
                  }
                  placeholder="ตำแหน่งทางวิชาการ"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <textarea
                  rows={3}
                  maxLength={800}
                  value={draft.about.chiefQuote}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      about: { ...p.about, chiefQuote: e.target.value },
                    }))
                  }
                  placeholder="สารจากหัวหน้ากลุ่มงาน / คำคม"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วิสัยทัศน์ (Vision)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={600}
                    value={draft.about.vision}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, about: { ...p.about, vision: e.target.value } }))
                    }
                    className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                  />
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    พันธกิจหลัก (Mission · {draft.about.missions.length}/12 ข้อ)
                  </label>
                  <div className="space-y-2">
                    {draft.about.missions.map((mission, idx) => (
                      <div key={`mission_${idx}`} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={400}
                          value={mission}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              about: {
                                ...p.about,
                                missions: p.about.missions.map((m, i) =>
                                  i === idx ? e.target.value : m
                                ),
                              },
                            }))
                          }
                          className="flex-1 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              about: {
                                ...p.about,
                                missions: p.about.missions.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          className="p-2 text-red-700 hover:bg-red-50 rounded-xl cursor-pointer shrink-0"
                          aria-label="ลบพันธกิจ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={400}
                      value={newMissionText}
                      onChange={(e) => setNewMissionText(e.target.value)}
                      placeholder="พิมพ์พันธกิจใหม่แล้วกดเพิ่ม..."
                      className="flex-1 min-h-[38px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                    />
                    <button
                      type="button"
                      disabled={!newMissionText.trim() || draft.about.missions.length >= 12}
                      onClick={() => {
                        if (!newMissionText.trim()) return;
                        updateDraft((p) => ({
                          ...p,
                          about: {
                            ...p.about,
                            missions: [...p.about.missions, newMissionText.trim()],
                          },
                        }));
                        setNewMissionText('');
                      }}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 bg-violet-100 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มพันธกิจ
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Org Units CRUD */}
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  โครงสร้างการบริหารงาน ({draft.about.units.length}/16 หน่วย)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข เรียงลำดับ หรือลบการ์ดหน่วยบริการในโครงสร้างองค์กร
                </p>
              </div>
              <button
                type="button"
                disabled={draft.about.units.length >= 16}
                onClick={() =>
                  updateDraft((p) => ({
                    ...p,
                    about: {
                      ...p.about,
                      units: [
                        ...p.about.units,
                        {
                          num: `งานที่ ${String(p.about.units.length + 1).padStart(2, '0')}`,
                          title: 'หน่วยงานย่อยใหม่',
                          desc: 'ขอบเขตงานรับผิดชอบภายในกลุ่มงานวิสัญญีวิทยา',
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                เพิ่มหน่วยงานในโครงสร้าง
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                maxLength={160}
                value={draft.about.unitsSectionTitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    about: { ...p.about, unitsSectionTitle: e.target.value },
                  }))
                }
                placeholder="หัวข้อโครงสร้างองค์กร"
                className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm font-semibold bg-white"
              />
              <input
                type="text"
                maxLength={300}
                value={draft.about.unitsSectionSubtitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    about: { ...p.about, unitsSectionSubtitle: e.target.value },
                  }))
                }
                placeholder="คำอธิบายโครงสร้างองค์กร"
                className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.about.units.map((unit, idx) => (
                <div
                  key={`unit_${idx}`}
                  className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900">
                      {unit.num} · {unit.title}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            about: { ...p.about, units: moveItem(p.about.units, idx, -1) },
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.about.units.length - 1}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            about: { ...p.about, units: moveItem(p.about.units, idx, 1) },
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            about: {
                              ...p.about,
                              units: p.about.units.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={unit.num}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          about: {
                            ...p.about,
                            units: p.about.units.map((u, i) =>
                              i === idx ? { ...u, num: e.target.value } : u
                            ),
                          },
                        }))
                      }
                      className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs font-mono-nums"
                    />
                    <input
                      type="text"
                      maxLength={160}
                      value={unit.title}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          about: {
                            ...p.about,
                            units: p.about.units.map((u, i) =>
                              i === idx ? { ...u, title: e.target.value } : u
                            ),
                          },
                        }))
                      }
                      className="col-span-2 min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={unit.desc}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        about: {
                          ...p.about,
                          units: p.about.units.map((u, i) =>
                            i === idx ? { ...u, desc: e.target.value } : u
                          ),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: PUBLIC STAFF SHOWCASE & BANNERS */}
      {activeTab === 'staff' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">ภาพแบนเนอร์ทีมบริการหน้าทำเนียบบุคลากร</h2>
                <p className="text-xs text-slate-600">
                  ปรับแต่งภาพถ่ายทีมสหสาขาวิชาชีพและหน่วย PACU ที่แสดงด้านบนของหน้าทำเนียบบุคลากร
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveWebsiteContent('อัปเดตหน้าทำเนียบบุคลากรสาธารณะ')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-amber-200" />
                {savingConfig ? 'กำลังบันทึก...' : 'บันทึกขึ้นเว็บ'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[
                {
                  key: 'banner1',
                  label: 'ภาพแบนเนอร์ซ้าย',
                  imgUrl: draft.staffShowcase.banner1ImageUrl,
                  fallback: DEPARTMENT_IMAGES.clinicalTeam,
                  caption: draft.staffShowcase.banner1Label,
                  onUrlChange: (url: string) =>
                    updateDraft((p) => ({
                      ...p,
                      staffShowcase: { ...p.staffShowcase, banner1ImageUrl: url },
                    })),
                  onLabelChange: (val: string) =>
                    updateDraft((p) => ({
                      ...p,
                      staffShowcase: { ...p.staffShowcase, banner1Label: val },
                    })),
                },
                {
                  key: 'banner2',
                  label: 'ภาพแบนเนอร์ขวา',
                  imgUrl: draft.staffShowcase.banner2ImageUrl,
                  fallback: DEPARTMENT_IMAGES.pacuCare,
                  caption: draft.staffShowcase.banner2Label,
                  onUrlChange: (url: string) =>
                    updateDraft((p) => ({
                      ...p,
                      staffShowcase: { ...p.staffShowcase, banner2ImageUrl: url },
                    })),
                  onLabelChange: (val: string) =>
                    updateDraft((p) => ({
                      ...p,
                      staffShowcase: { ...p.staffShowcase, banner2Label: val },
                    })),
                },
              ].map((b) => (
                <div
                  key={b.key}
                  className="bg-violet-50/50 border border-violet-200/80 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{b.label}</span>
                    {b.imgUrl && (
                      <button
                        type="button"
                        onClick={() => b.onUrlChange('')}
                        className="text-[11px] text-violet-900 font-semibold hover:underline cursor-pointer"
                      >
                        ใช้ภาพเริ่มต้น
                      </button>
                    )}
                  </div>
                  <div className="h-40 rounded-xl overflow-hidden border border-violet-200 bg-[#120728]">
                    <ResilientImage
                      src={b.imgUrl || b.fallback}
                      alt={b.caption}
                      fallbackTitle={b.label}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingField === b.key ? 'กำลังอัปโหลด...' : 'อัปโหลดภาพ'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingField === b.key}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          handleImageFileUpload(file, b.key, b.onUrlChange, b.label);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={b.caption}
                      onChange={(e) => b.onLabelChange(e.target.value)}
                      placeholder="ข้อความบนภาพแบนเนอร์"
                      className="flex-1 min-w-[180px] min-h-[36px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  รายชื่อทำเนียบบุคลากรหน้าเว็บไซต์ ({draft.staffShowcase.members.length}/80 คน)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข อัปโหลดรูปโปรไฟล์ ย้ายลำดับ และลบรายชื่อผู้รับผิดชอบสายงานที่เผยแพร่ต่อสาธารณะ
                </p>
              </div>
              <button
                type="button"
                disabled={draft.staffShowcase.members.length >= 80}
                onClick={handleAddPublicStaffMember}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 text-amber-200" />
                เพิ่มรายชื่อบุคลากรหน้าเว็บ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                maxLength={160}
                value={draft.staffShowcase.rosterTitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    staffShowcase: { ...p.staffShowcase, rosterTitle: e.target.value },
                  }))
                }
                placeholder="หัวข้อทำเนียบบุคลากร"
                className="min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm font-semibold bg-white"
              />
              <input
                type="text"
                maxLength={300}
                value={draft.staffShowcase.rosterSubtitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    staffShowcase: { ...p.staffShowcase, rosterSubtitle: e.target.value },
                  }))
                }
                placeholder="คำบรรยายใต้หัวข้อ"
                className="min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
              />
            </div>

            {/* Filter & Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="ค้นหาชื่อ ตำแหน่ง หรือสายงาน..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-1 p-1 bg-violet-100/70 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'physician', label: 'วิสัญญีแพทย์' },
                    { id: 'nurse', label: 'พยาบาลวิสัญญี' },
                    { id: 'support', label: 'งานบริหาร' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setStaffCategoryFilter(cat.id)}
                    className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      staffCategoryFilter === cat.id
                        ? 'bg-white text-violet-950 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPublicStaff.map((member) => {
                const realIdx = draft.staffShowcase.members.findIndex((m) => m.id === member.id);
                const isEditing = editingStaffId === member.id;
                return (
                  <div
                    key={member.id}
                    className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {member.photoUrl ? (
                          <div className="w-12 h-12 rounded-xl overflow-hidden border border-violet-200 shrink-0">
                            <ResilientImage
                              src={member.photoUrl}
                              alt={member.name}
                              fallbackTitle={member.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-violet-100 text-violet-900 font-bold flex items-center justify-center shrink-0 text-sm">
                            {member.name.slice(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-violet-900 truncate">
                            {STAFF_CATEGORY_LABELS[member.category]} · {member.unit}
                          </p>
                          <h3 className="text-sm font-bold text-slate-900 truncate">{member.name}</h3>
                          <p className="text-xs text-slate-600 truncate">{member.position}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={realIdx <= 0}
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: moveItem(p.staffShowcase.members, realIdx, -1),
                              },
                            }))
                          }
                          className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={realIdx >= draft.staffShowcase.members.length - 1}
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: moveItem(p.staffShowcase.members, realIdx, 1),
                              },
                            }))
                          }
                          className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStaffId(isEditing ? null : member.id)}
                          className="p-1.5 text-violet-900 hover:bg-violet-50 rounded-lg cursor-pointer"
                          aria-label="แก้ไข"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: p.staffShowcase.members.filter((m) => m.id !== member.id),
                              },
                            }))
                          }
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          aria-label="ลบรายชื่อ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            maxLength={120}
                            value={member.name}
                            onChange={(e) =>
                              updateDraft((p) => ({
                                ...p,
                                staffShowcase: {
                                  ...p.staffShowcase,
                                  members: p.staffShowcase.members.map((m) =>
                                    m.id === member.id ? { ...m, name: e.target.value } : m
                                  ),
                                },
                              }))
                            }
                            placeholder="ชื่อ-นามสกุล *"
                            className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                          />
                          <select
                            value={member.category}
                            onChange={(e) =>
                              updateDraft((p) => ({
                                ...p,
                                staffShowcase: {
                                  ...p.staffShowcase,
                                  members: p.staffShowcase.members.map((m) =>
                                    m.id === member.id
                                      ? { ...m, category: e.target.value as WebsiteStaffCategory }
                                      : m
                                  ),
                                },
                              }))
                            }
                            className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs bg-white"
                          >
                            <option value="physician">วิสัญญีแพทย์</option>
                            <option value="nurse">พยาบาลวิสัญญี</option>
                            <option value="support">งานบริหาร / สนับสนุน</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          maxLength={160}
                          value={member.position}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: p.staffShowcase.members.map((m) =>
                                  m.id === member.id ? { ...m, position: e.target.value } : m
                                ),
                              },
                            }))
                          }
                          placeholder="ตำแหน่ง"
                          className="w-full min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                        />
                        <input
                          type="text"
                          maxLength={160}
                          value={member.unit}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: p.staffShowcase.members.map((m) =>
                                  m.id === member.id ? { ...m, unit: e.target.value } : m
                                ),
                              },
                            }))
                          }
                          placeholder="สายงาน / หน่วยบริการ"
                          className="w-full min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                        />
                        <input
                          type="text"
                          maxLength={300}
                          value={member.specialty}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              staffShowcase: {
                                ...p.staffShowcase,
                                members: p.staffShowcase.members.map((m) =>
                                  m.id === member.id ? { ...m, specialty: e.target.value } : m
                                ),
                              },
                            }))
                          }
                          placeholder="ความเชี่ยวชาญ / หน้าที่รับผิดชอบ"
                          className="w-full min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingField === `staff_${member.id}` ? 'กำลังอัปโหลด...' : 'อัปโหลดรูป'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={uploadingField === `staff_${member.id}`}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                handleImageFileUpload(
                                  file,
                                  `staff_${member.id}`,
                                  (url) =>
                                    updateDraft((p) => ({
                                      ...p,
                                      staffShowcase: {
                                        ...p.staffShowcase,
                                        members: p.staffShowcase.members.map((m) =>
                                          m.id === member.id ? { ...m, photoUrl: url } : m
                                        ),
                                      },
                                    })),
                                  member.name
                                );
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                          {member.photoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  staffShowcase: {
                                    ...p.staffShowcase,
                                    members: p.staffShowcase.members.map((m) =>
                                      m.id === member.id ? { ...m, photoUrl: '' } : m
                                    ),
                                  },
                                }))
                              }
                              className="text-xs text-red-700 hover:underline cursor-pointer"
                            >
                              ลบรูป
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: NEWS, CIRCULARS, ITA & SOP (FULL CRUD) */}
      {activeTab === 'news' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  จัดการข่าวประชาสัมพันธ์ หนังสือเวียน เอกสาร ITA และคู่มือ SOP ({managedAnnouncements.length} รายการ)
                </h2>
                <p className="text-xs text-slate-600">
                  สร้าง แก้ไข ปักหมุด เผยแพร่/ซ่อน ลบข่าวสารทั้งหมด (รวมรายการเริ่มต้น) และส่งแจ้งเตือนเข้า LINE
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(draft.hiddenDefaultAnnouncementIds?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaultAnnouncements}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 border border-violet-300 bg-violet-50 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    กู้คืนประกาศเริ่มต้น ({draft.hiddenDefaultAnnouncementIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (showNewsForm && !editingNewsItem) {
                      setShowNewsForm(false);
                    } else {
                      resetNewsForm();
                      setShowNewsForm(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-amber-200" />
                  {showNewsForm && !editingNewsItem ? 'ปิดฟอร์ม' : 'เพิ่มข่าว / ประกาศใหม่'}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {showNewsForm && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  onSubmit={handleSubmitNews}
                  className="bg-violet-50/70 border border-violet-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingNewsItem ? 'แก้ไขข่าว / ประกาศ' : 'สร้างข่าว / ประกาศใหม่'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewsForm(false);
                        resetNewsForm();
                      }}
                      className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-6">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">หัวข้อ *</label>
                      <input
                        type="text"
                        required
                        maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                        value={newsTitle}
                        onChange={(e) => setNewsTitle(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">หมวดหมู่</label>
                      <select
                        value={newsCategory}
                        onChange={(e) => setNewsCategory(e.target.value as AnnouncementCategory)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                      >
                        {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map((k) => (
                          <option key={k} value={k}>
                            {ANNOUNCEMENT_CATEGORY_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">วันที่เผยแพร่</label>
                      <input
                        type="date"
                        required
                        value={newsDate}
                        onChange={(e) => setNewsDate(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white font-mono-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">เนื้อหาข่าว / สาระสำคัญ *</label>
                    <textarea
                      rows={3}
                      required
                      maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX}
                      value={newsSummary}
                      onChange={(e) => setNewsSummary(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-white border border-violet-300 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingField === 'news_img' ? 'กำลังอัปโหลด...' : 'อัปโหลดภาพปกข่าว'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingField === 'news_img'}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          handleImageFileUpload(file, 'news_img', setNewsImageUrl, 'ปกข่าว');
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={newsImageUrl}
                      onChange={(e) => setNewsImageUrl(e.target.value)}
                      placeholder="URL รูปภาพประกอบ (ไม่บังคับ)"
                      className="flex-1 min-w-[200px] min-h-[38px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white font-mono"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-violet-200/60">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newsPinned}
                          onChange={(e) => setNewsPinned(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        ปักหมุดข่าวเด่น
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newsPublished}
                          onChange={(e) => setNewsPublished(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        เผยแพร่บนหน้าเว็บไซต์
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newsSendBroadcast}
                          onChange={(e) => setNewsSendBroadcast(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        ส่งแจ้งเตือนเข้า LINE ทันที
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={newsSaving || uploadingField === 'news_img'}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {newsSaving ? 'กำลังบันทึก...' : 'บันทึกและเผยแพร่'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Filter bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={newsSearch}
                  onChange={(e) => setNewsSearch(e.target.value)}
                  placeholder="ค้นหาหัวข้อข่าว เนื้อหา หรือผู้ประกาศ..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-1 p-1 bg-violet-100/70 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'news', label: 'ข่าว PR' },
                    { id: 'circular', label: 'หนังสือเวียน' },
                    { id: 'ita', label: 'ITA' },
                    { id: 'sop', label: 'คู่มือ SOP' },
                    { id: 'schedule', label: 'ตารางเวร' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewsCategoryFilter(cat.id)}
                    className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      newsCategoryFilter === cat.id
                        ? 'bg-white text-violet-950 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-violet-100">
              {filteredManagedAnnouncements.map((item) => (
                <div
                  key={item.announcementId}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row gap-4 items-start justify-between"
                >
                  <div className="flex gap-4 items-start min-w-0 flex-1">
                    {item.imageUrl && (
                      <div className="w-24 h-16 rounded-xl overflow-hidden border border-violet-200 shrink-0">
                        <ResilientImage
                          src={item.imageUrl}
                          alt={item.title}
                          fallbackTitle={item.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-violet-900">
                          {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                        </span>
                        <span>·</span>
                        <span className="font-mono-nums">{item.publishedDate}</span>
                        <span>·</span>
                        <span>{item.authorName}</span>
                        {item.isPinned && (
                          <>
                            <span>·</span>
                            <span className="text-fuchsia-800 font-semibold">ปักหมุด</span>
                          </>
                        )}
                        {!item.isPublished && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 font-semibold">ฉบับร่าง</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{item.summary}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={broadcastingNewsId === item.announcementId}
                      onClick={() => handleBroadcastNews(item)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-lg hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {broadcastingNewsId === item.announcementId ? 'กำลังส่ง...' : 'ส่ง LINE'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditNews(item)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      แก้ไข
                    </button>
                    {confirmDeleteNewsId === item.announcementId ? (
                      <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-xs">
                        <button
                          type="button"
                          onClick={() => handleDeleteNews(item)}
                          className="font-bold text-red-700 hover:underline cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNewsId(null)}
                          className="text-slate-600 hover:underline cursor-pointer ml-1"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNewsId(item.announcementId)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 bg-white border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบ
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: ACTIVITY PHOTO ALBUMS (FULL CRUD) */}
      {activeTab === 'gallery' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  จัดการอัลบั้มภาพกิจกรรม ({managedAlbums.length} อัลบั้ม)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข อัปโหลดหลายภาพ เลือกภาพปก ปักหมุด หรือลบอัลบั้มกิจกรรมทั้งหมด (รวมรายการเริ่มต้น)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(draft.hiddenDefaultAlbumIds?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaultAlbums}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 border border-violet-300 bg-violet-50 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    กู้คืนอัลบั้มเริ่มต้น ({draft.hiddenDefaultAlbumIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (showAlbumForm && !editingAlbumItem) {
                      setShowAlbumForm(false);
                    } else {
                      resetAlbumForm();
                      setShowAlbumForm(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4 text-amber-200" />
                  {showAlbumForm && !editingAlbumItem ? 'ปิดฟอร์ม' : 'เพิ่มอัลบั้มกิจกรรมใหม่'}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {showAlbumForm && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  onSubmit={handleSubmitAlbum}
                  className="bg-violet-50/70 border border-violet-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingAlbumItem ? 'แก้ไขอัลบั้มภาพกิจกรรม' : 'สร้างอัลบั้มภาพกิจกรรมใหม่'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAlbumForm(false);
                        resetAlbumForm();
                      }}
                      className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อกิจกรรม *</label>
                      <input
                        type="text"
                        required
                        maxLength={SCHEMA_LIMITS.ALBUM_TITLE_MAX}
                        value={albTitle}
                        onChange={(e) => setAlbTitle(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">หมวดหมู่</label>
                      <select
                        value={albCategory}
                        onChange={(e) => setAlbCategory(e.target.value as ActivityCategory)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                      >
                        {(Object.keys(ACTIVITY_CATEGORY_LABELS) as ActivityCategory[]).map((k) => (
                          <option key={k} value={k}>
                            {ACTIVITY_CATEGORY_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">วันที่จัดกิจกรรม</label>
                      <input
                        type="date"
                        required
                        value={albDate}
                        onChange={(e) => setAlbDate(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ผู้บันทึกภาพ / หน่วยงาน</label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.PHOTOGRAPHER_MAX}
                        value={albPhotographer}
                        onChange={(e) => setAlbPhotographer(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
                      />
                    </div>
                    <div className="flex items-end gap-4 pb-2 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={albPinned}
                          onChange={(e) => setAlbPinned(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        ปักหมุดหน้าแรก
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={albPublished}
                          onChange={(e) => setAlbPublished(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        เผยแพร่
                      </label>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-700">
                      ภาพถ่ายในอัลบั้ม (สูงสุด {MAX_ALBUM_GALLERY_PHOTOS} ภาพ)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <label className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 bg-white border border-violet-300 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-50 cursor-pointer whitespace-nowrap">
                        <Upload className="w-4 h-4" />
                        {uploadingField === 'album_multi' ? 'กำลังอัปโหลด...' : 'อัปโหลดหลายรูปภาพ'}
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingField === 'album_multi'}
                          onChange={handleAlbumMultiUpload}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                        value={albExtraUrlInput}
                        onChange={(e) => setAlbExtraUrlInput(e.target.value)}
                        placeholder="หรือวาง URL รูปภาพแล้วกดเพิ่ม"
                        className="flex-1 min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = albExtraUrlInput.trim();
                          if (!cleaned) return;
                          const next = Array.from(new Set([...albGalleryUrls, cleaned])).slice(
                            0,
                            MAX_ALBUM_GALLERY_PHOTOS
                          );
                          setAlbGalleryUrls(next);
                          if (!albImageUrl) setAlbImageUrl(cleaned);
                          setAlbExtraUrlInput('');
                        }}
                        className="min-h-[40px] px-4 py-2 bg-violet-100 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-200 cursor-pointer whitespace-nowrap"
                      >
                        + เพิ่มลิงก์ภาพ
                      </button>
                    </div>

                    {albGalleryUrls.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                        {albGalleryUrls.map((url, idx) => {
                          const isCover = url === albImageUrl || (idx === 0 && !albImageUrl);
                          return (
                            <div
                              key={`${url}_${idx}`}
                              className={`rounded-xl overflow-hidden border bg-white ${
                                isCover ? 'border-violet-700 ring-2 ring-violet-400/40' : 'border-violet-200'
                              }`}
                            >
                              <ResilientImage
                                src={url}
                                alt={`ภาพที่ ${idx + 1}`}
                                fallbackTitle={`ภาพ ${idx + 1}`}
                                className="w-full h-20 object-cover"
                              />
                              <div className="p-1.5 flex items-center justify-between text-[10px]">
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
                                    const next = albGalleryUrls.filter((u) => u !== url);
                                    setAlbGalleryUrls(next);
                                    if (albImageUrl === url) setAlbImageUrl(next[0] || '');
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
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">คำบรรยายกิจกรรม *</label>
                    <textarea
                      rows={3}
                      required
                      maxLength={SCHEMA_LIMITS.ALBUM_DESC_MAX}
                      value={albDesc}
                      onChange={(e) => setAlbDesc(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-violet-200 rounded-xl text-sm bg-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={albSaving || uploadingField === 'album_multi'}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {albSaving ? 'กำลังบันทึก...' : 'บันทึกอัลบั้มกิจกรรม'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Filter */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={albumSearch}
                  onChange={(e) => setAlbumSearch(e.target.value)}
                  placeholder="ค้นหาชื่อกิจกรรม คำบรรยาย หรือผู้ถ่าย..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 border border-violet-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-1 p-1 bg-violet-100/70 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'conference', label: 'ประชุมวิชาการ' },
                    { id: 'workshop', label: 'อบรม Workshop' },
                    { id: 'outreach', label: 'สาธารณประโยชน์' },
                    { id: 'wellness', label: 'สวัสดิการทีม' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAlbumCategoryFilter(cat.id)}
                    className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      albumCategoryFilter === cat.id
                        ? 'bg-white text-violet-950 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredManagedAlbums.map((album) => {
                const count = Array.from(
                  new Set([album.imageUrl, ...(album.galleryImages || [])].filter(Boolean))
                ).length;
                return (
                  <div
                    key={album.albumId}
                    className="bg-white border border-violet-200/80 rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="h-40 bg-[#120728] relative">
                        <ResilientImage
                          src={album.imageUrl}
                          alt={album.title}
                          fallbackTitle={album.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-white">
                          <span className="px-2 py-0.5 rounded bg-black/60 font-semibold">
                            {ACTIVITY_CATEGORY_LABELS[album.category]} · {count} ภาพ
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/60 font-mono-nums">
                            {album.eventDate}
                          </span>
                        </div>
                      </div>
                      <div className="p-4 space-y-1.5">
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{album.title}</h3>
                        <p className="text-xs text-slate-600 line-clamp-2">{album.description}</p>
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 truncate">
                        {album.isPinned ? 'ปักหมุดหน้าแรก' : album.photographer}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditAlbum(album)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                        {confirmDeleteAlbumId === album.albumId ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-xs">
                            <button
                              type="button"
                              onClick={() => handleDeleteAlbum(album)}
                              className="font-bold text-red-700 hover:underline cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAlbumId(null)}
                              className="text-slate-600 hover:underline cursor-pointer ml-1"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAlbumId(album.albumId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 7: LEAVE POLICIES TABLE & CONTACT INFO */}
      {activeTab === 'policies_contact' && (
        <div className="space-y-6">
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  ตารางสรุปสิทธิวันลาประจำปีหน้าเว็บไซต์ ({draft.leavePolicies.length}/20 แถว)
                </h2>
                <p className="text-xs text-slate-600">
                  เพิ่ม แก้ไข ย้ายลำดับ หรือลบรายการในตารางสิทธิวันลาสำหรับเจ้าหน้าที่และผู้เยี่ยมชม
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      leavePolicies: GOVERNMENT_LEAVE_POLICIES.map((item) => ({ ...item })),
                    }))
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  โหลดเกณฑ์มาตรฐานล่าสุด (พกส. &amp; ข้าราชการ)
                </button>
                <button
                  type="button"
                  disabled={draft.leavePolicies.length >= 20}
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      leavePolicies: [
                        ...p.leavePolicies,
                        {
                          type: 'ประเภทการลาใหม่',
                          civilServant: 'สิทธิข้าราชการ',
                          govEmployee: 'สิทธิสายสนับสนุน / ธุรการ (พกส.)',
                          note: 'เงื่อนไขสำคัญ / แนวทางปฏิบัติ',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-300 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มแถวสิทธิวันลา
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => handleSaveWebsiteContent('อัปเดตตารางสิทธิวันลาและข้อมูลติดต่อ')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 lux-btn-royal text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 text-amber-200" />
                  {savingConfig ? 'กำลังบันทึก...' : 'บันทึกขึ้นเว็บ'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                maxLength={200}
                value={draft.leavePoliciesTitle}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, leavePoliciesTitle: e.target.value }))
                }
                placeholder="หัวข้อตารางสิทธิวันลา"
                className="min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm font-semibold bg-white"
              />
              <input
                type="text"
                maxLength={300}
                value={draft.leavePoliciesSubtitle}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, leavePoliciesSubtitle: e.target.value }))
                }
                placeholder="ข้อความอ้างอิงระเบียบราชการ"
                className="min-h-[40px] px-3 py-1.5 border border-violet-200 rounded-xl text-sm bg-white"
              />
            </div>

            <div className="space-y-3">
              {draft.leavePolicies.map((pol, idx) => (
                <div
                  key={`pol_${idx}`}
                  className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-violet-900">
                      แถวที่ {idx + 1}: {pol.type}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            leavePolicies: moveItem(p.leavePolicies, idx, -1),
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.leavePolicies.length - 1}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            leavePolicies: moveItem(p.leavePolicies, idx, 1),
                          }))
                        }
                        className="p-1.5 text-slate-600 hover:bg-violet-50 rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            leavePolicies: p.leavePolicies.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      maxLength={160}
                      value={pol.type}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leavePolicies: p.leavePolicies.map((x, i) =>
                            i === idx ? { ...x, type: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="ประเภทการลา *"
                      className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                    <input
                      type="text"
                      maxLength={240}
                      value={pol.civilServant}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leavePolicies: p.leavePolicies.map((x, i) =>
                            i === idx ? { ...x, civilServant: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="สิทธิข้าราชการ"
                      className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      maxLength={240}
                      value={pol.govEmployee}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leavePolicies: p.leavePolicies.map((x, i) =>
                            i === idx ? { ...x, govEmployee: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="สิทธิพนักงานราชการ / พกส."
                      className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      maxLength={400}
                      value={pol.note}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          leavePolicies: p.leavePolicies.map((x, i) =>
                            i === idx ? { ...x, note: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="แนวทางปฏิบัติของกลุ่มงาน"
                      className="min-h-[36px] px-2.5 py-1 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Contact Info Cards */}
          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">ข้อมูลติดต่อและที่ตั้งหน่วยงาน</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-bold text-violet-950">หัวข้อที่ตั้งหน่วยงาน</label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.contact.addressTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, addressTitle: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                />
                <label className="block text-xs font-semibold text-slate-700">รายละเอียดที่อยู่</label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={draft.contact.addressDetail}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, addressDetail: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-bold text-violet-950">หัวข้อโทรศัพท์</label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.contact.phoneTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, phoneTitle: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                />
                <label className="block text-xs font-semibold text-slate-700">เบอร์โทรและเวลาทำการ</label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={draft.contact.phoneDetail}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, phoneDetail: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="bg-white border border-violet-200/80 rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-bold text-violet-950">หัวข้อช่องทางสารสนเทศ</label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.contact.infoTitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, infoTitle: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1 border border-slate-200 rounded-xl text-xs font-semibold"
                />
                <label className="block text-xs font-semibold text-slate-700">คำอธิบายเพิ่มเติม</label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={draft.contact.infoDetail}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, infoDetail: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={draft.contact.infoBadge}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      contact: { ...p.contact, infoBadge: e.target.value },
                    }))
                  }
                  placeholder="ป้ายรับรอง / ข้อความปิดท้าย"
                  className="w-full min-h-[34px] px-3 py-1 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 8: WELCOME POPUP STUDIO */}
      {activeTab === 'popup' && (
        <WelcomePopupStudio currentUser={currentUser} popupConfig={welcomePopupConfig} />
      )}
    </div>
  );
}
