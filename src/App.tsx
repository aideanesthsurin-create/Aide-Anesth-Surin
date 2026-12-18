import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  Bell,
  Building2,
  CalendarCheck,
  Camera,
  CheckCheck,
  Database,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Home,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AdminBackofficeView } from './components/AdminBackofficeView';
import { ExecutiveHrDashboard } from './components/ExecutiveHrDashboard';
import { LeaveBookingView } from './components/LeaveBookingView';
import { MemberRegistrationModal } from './components/MemberRegistrationModal';
import { PortalPages, type PublicPageTab } from './components/PortalPages';
import { OfflineIndicator, PWAInstallButton } from './components/PWAPromptBanner';
import { StaffAvatar } from './components/StaffAvatar';
import { WebsiteManagementView, type WebsiteCmsTab } from './components/WebsiteManagementView';
import { WelcomePrPopupModal } from './components/WelcomePrPopupModal';
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_WEBSITE_CONTENT_CONFIG,
  mergeWebsiteContentConfig,
} from './data/departmentContent';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './lib/firebase';
import {
  checkHasExistingProfile,
  completePasswordReset,
  ensureUserProfileAndContact,
  requestPasswordReset,
  signInWithUsernamePassword,
  syncLoginRosterFromUsers,
  verifyResetActionCode,
  waitForPendingRegistration,
} from './lib/leaveService';
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_BOOKING_DEADLINES,
  DEFAULT_ORG_OPTIONS_CONFIG,
  DEFAULT_WELCOME_POPUP_CONFIG,
  REGISTRATION_STATUS_LABELS,
  ROLE_LABELS,
  type ActivityAlbumItem,
  type Announcement,
  type AuditLogEntry,
  type BookingDeadlinesConfig,
  type DailyLeaveCount,
  type DepartmentOrgOptionsConfig,
  type HolidayItem,
  type ItaFeedbackItem,
  type LeaveCoverageSlot,
  type LeaveRequest,
  type LoginRosterEntry,
  type MemberRegistrationApplication,
  type MemberRegistrationAuthMethod,
  type NotificationLog,
  type ShiftAssignment,
  type ShiftSwapRequest,
  type StaffingGuardrailConfig,
  type UserPrivateContact,
  type UserProfile,
  type WebsiteContentConfig,
  type WelcomePopupConfig,
  type WelcomePopupCtaTarget,
} from './types/anesthesiology';

const DEFAULT_STAFFING_RULES: StaffingGuardrailConfig = {
  maxAnesthesiologist: 2,
  maxNurseAnesthetist: 4,
  maxSupportStaff: 2,
};

const SEEN_NEWS_STORAGE_KEY = 'anesth_surin_seen_news_v1';
const WELCOME_POPUP_DISMISS_DATE_KEY = 'anesth_surin_welcome_dismiss_date_v1';

function getTodayLocalIso(): string {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
}

function isWelcomeDismissedForToday(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_POPUP_DISMISS_DATE_KEY) === getTodayLocalIso();
  } catch {
    return false;
  }
}

type AppView = PublicPageTab | 'leave';
type WorkspaceMode = 'my_leave' | 'hr_dashboard' | 'website_cms' | 'admin_console';
type LoginTab = 'credentials' | 'google';

const VIEW_EASE = [0.16, 1, 0.3, 1] as const;

function isAuthorizedSession(user: User | null): boolean {
  if (!user) return false;
  if (user.emailVerified) return true;
  return Boolean(user.providerData?.some((provider) => provider.providerId === 'password'));
}

function loadSeenAnnouncementIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SEEN_NEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function RoyalSparkleEmblem({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.2L14.35 9.65L21.8 12L14.35 14.35L12 21.8L9.65 14.35L2.2 12L9.65 9.65L12 2.2Z"
        fill="currentColor"
      />
      <path
        d="M18.6 3.2L19.35 5.45L21.6 6.2L19.35 6.95L18.6 9.2L17.85 6.95L15.6 6.2L17.85 5.45L18.6 3.2Z"
        fill="currentColor"
        opacity="0.72"
      />
    </svg>
  );
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('my_leave');

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState<boolean>(false);

  // Dual-Tab Sign-In Modal state
  const [signInModalOpen, setSignInModalOpen] = useState<boolean>(false);
  const [redirectToLeaveOnSignIn, setRedirectToLeaveOnSignIn] = useState<boolean>(true);
  const [loginTab, setLoginTab] = useState<LoginTab>('credentials');
  const [loginUsername, setLoginUsername] = useState<string>('');
  const [selectedLoginMode, setSelectedLoginMode] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);
  const [showResetForm, setShowResetForm] = useState<boolean>(false);
  const [resetIdentifier, setResetIdentifier] = useState<string>('');
  const [sendingReset, setSendingReset] = useState<boolean>(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetSuccessBanner, setResetSuccessBanner] = useState<string | null>(null);

  // In-app Firebase password reset action-code (?mode=resetPassword&oobCode=...) handler
  const [actionResetModalOpen, setActionResetModalOpen] = useState<boolean>(false);
  const [actionResetOobCode, setActionResetOobCode] = useState<string>('');
  const [actionResetChecking, setActionResetChecking] = useState<boolean>(false);
  const [actionResetEmail, setActionResetEmail] = useState<string>('');
  const [actionResetError, setActionResetError] = useState<string | null>(null);
  const [actionNewPassword, setActionNewPassword] = useState<string>('');
  const [actionConfirmPassword, setActionConfirmPassword] = useState<string>('');
  const [actionResetSaving, setActionResetSaving] = useState<boolean>(false);

  // Self-service Member Registration & Google onboarding state
  const [registrationModalOpen, setRegistrationModalOpen] = useState<boolean>(false);
  const [pendingGoogleRegistrationUser, setPendingGoogleRegistrationUser] = useState<User | null>(null);
  const [registrationWelcomeBanner, setRegistrationWelcomeBanner] = useState<string | null>(null);

  // Pre-entry Welcome PR Popup state
  const [welcomePopupConfig, setWelcomePopupConfig] = useState<WelcomePopupConfig>(
    DEFAULT_WELCOME_POPUP_CONFIG
  );
  const [welcomePopupOpen, setWelcomePopupOpen] = useState<boolean>(
    () => !isWelcomeDismissedForToday()
  );
  const [welcomeDismissedToday, setWelcomeDismissedToday] = useState<boolean>(() =>
    isWelcomeDismissedForToday()
  );
  const welcomeManuallyOpenedRef = useRef<boolean>(false);
  const [popupEditorSignal, setPopupEditorSignal] = useState<number>(0);
  const [websiteContent, setWebsiteContent] = useState<WebsiteContentConfig>(
    DEFAULT_WEBSITE_CONTENT_CONFIG
  );
  const [websiteCmsTab, setWebsiteCmsTab] = useState<WebsiteCmsTab>('home');

  // News Alert Bell Drawer & Seen Tracking
  const [newsPopoverOpen, setNewsPopoverOpen] = useState<boolean>(false);
  const [seenAnnouncementIds, setSeenAnnouncementIds] = useState<string[]>(() =>
    loadSeenAnnouncementIds()
  );
  const newsBellContainerRef = useRef<HTMLDivElement | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [contact, setContact] = useState<UserPrivateContact | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);

  const [myRequests, setMyRequests] = useState<LeaveRequest[]>([]);
  const [substituteRequests, setSubstituteRequests] = useState<LeaveRequest[]>([]);
  const [dailyLeaveCounts, setDailyLeaveCounts] = useState<DailyLeaveCount[]>([]);
  const [teamLeaveSlots, setTeamLeaveSlots] = useState<LeaveCoverageSlot[]>([]);
  const [staffingRules, setStaffingRules] = useState<StaffingGuardrailConfig>(DEFAULT_STAFFING_RULES);
  const [customHolidays, setCustomHolidays] = useState<HolidayItem[]>([]);
  const [bookingDeadlines, setBookingDeadlines] =
    useState<BookingDeadlinesConfig>(DEFAULT_BOOKING_DEADLINES);
  const [orgOptions, setOrgOptions] = useState<DepartmentOrgOptionsConfig>(
    DEFAULT_ORG_OPTIONS_CONFIG
  );
  const [loginRoster, setLoginRoster] = useState<LoginRosterEntry[]>([]);
  const syncedRosterKeysRef = useRef<Set<string>>(new Set());
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allRequests, setAllRequests] = useState<LeaveRequest[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>([]);
  const [liveAnnouncements, setLiveAnnouncements] = useState<Announcement[]>([]);
  const [allAnnouncementsAdmin, setAllAnnouncementsAdmin] = useState<Announcement[]>([]);
  const [liveAlbums, setLiveAlbums] = useState<ActivityAlbumItem[]>([]);
  const [allAlbumsAdmin, setAllAlbumsAdmin] = useState<ActivityAlbumItem[]>([]);

  const [myShifts, setMyShifts] = useState<ShiftAssignment[]>([]);
  const [myShiftSwapsAsRequester, setMyShiftSwapsAsRequester] = useState<ShiftSwapRequest[]>([]);
  const [myShiftSwapsAsTarget, setMyShiftSwapsAsTarget] = useState<ShiftSwapRequest[]>([]);
  const [allShifts, setAllShifts] = useState<ShiftAssignment[]>([]);
  const [allShiftSwaps, setAllShiftSwaps] = useState<ShiftSwapRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [myItaFeedbacks, setMyItaFeedbacks] = useState<ItaFeedbackItem[]>([]);
  const [allItaFeedbacks, setAllItaFeedbacks] = useState<ItaFeedbackItem[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<MemberRegistrationApplication[]>([]);
  const [allRegistrations, setAllRegistrations] = useState<MemberRegistrationApplication[]>([]);

  // Persist seen news IDs
  useEffect(() => {
    try {
      window.localStorage.setItem(
        SEEN_NEWS_STORAGE_KEY,
        JSON.stringify(seenAnnouncementIds.slice(-100))
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [seenAnnouncementIds]);

  // Handle Firebase Auth resetPassword action links or return from Firebase hosted reset page
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    const authAction = params.get('authAction');

    if (mode === 'resetPassword' && oobCode) {
      setWelcomePopupOpen(false);
      setActionResetModalOpen(true);
      setActionResetOobCode(oobCode);
      setActionResetChecking(true);
      setActionResetError(null);
      verifyResetActionCode(oobCode)
        .then((email) => {
          setActionResetEmail(email);
        })
        .catch((err) => {
          setActionResetError(
            err instanceof Error
              ? err.message
              : 'ลิงก์ตั้งรหัสผ่านใหม่หมดอายุแล้วหรือถูกใช้งานไปแล้ว กรุณาขอลิงก์ใหม่อีกครั้ง'
          );
        })
        .finally(() => {
          setActionResetChecking(false);
        });
      const cleanUrl = window.location.pathname + window.location.hash;
      window.history.replaceState({}, document.title, cleanUrl);
    } else if (authAction === 'passwordResetDone') {
      setWelcomePopupOpen(false);
      const cleanUrl = window.location.pathname + window.location.hash;
      window.history.replaceState({}, document.title, cleanUrl);
      setResetSuccessBanner('ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที');
      setLoginTab('credentials');
      setShowResetForm(false);
      setSignInModalOpen(true);
    }
  }, []);

  // Close News Alert popover on outside click or Escape
  useEffect(() => {
    if (!newsPopoverOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        newsBellContainerRef.current &&
        !newsBellContainerRef.current.contains(e.target as Node)
      ) {
        setNewsPopoverOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setNewsPopoverOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [newsPopoverOpen]);

  // Public Firestore listeners (Published News & Activity Albums visible to guests & staff)
  useEffect(() => {
    testFirestoreConnection();

    const unsubAnnouncements = onSnapshot(
      query(collection(db, 'announcements'), where('isPublished', '==', true)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Announcement);
        items.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
        setLiveAnnouncements(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
    );

    const unsubAlbums = onSnapshot(
      query(collection(db, 'activity_albums'), where('isPublished', '==', true)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as ActivityAlbumItem);
        items.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
        setLiveAlbums(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'activity_albums')
    );

    const unsubWelcomePopup = onSnapshot(
      doc(db, 'department_config', 'welcome_popup'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<WelcomePopupConfig>;
          const merged: WelcomePopupConfig = {
            ...DEFAULT_WELCOME_POPUP_CONFIG,
            ...data,
            enabled: typeof data.enabled === 'boolean' ? data.enabled : true,
            allowDismissToday:
              typeof data.allowDismissToday === 'boolean' ? data.allowDismissToday : true,
          };
          setWelcomePopupConfig(merged);
          if (!merged.enabled && !welcomeManuallyOpenedRef.current) {
            setWelcomePopupOpen(false);
          }
        } else {
          setWelcomePopupConfig(DEFAULT_WELCOME_POPUP_CONFIG);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'department_config/welcome_popup')
    );

    const unsubOrgOptions = onSnapshot(
      doc(db, 'department_config', 'org_options'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<DepartmentOrgOptionsConfig>;
          setOrgOptions({
            departmentGroups:
              Array.isArray(data.departmentGroups) && data.departmentGroups.length > 0
                ? data.departmentGroups
                : DEFAULT_ORG_OPTIONS_CONFIG.departmentGroups,
            positions:
              Array.isArray(data.positions) && data.positions.length > 0
                ? data.positions
                : DEFAULT_ORG_OPTIONS_CONFIG.positions,
            employmentTypes:
              Array.isArray(data.employmentTypes) && data.employmentTypes.length > 0
                ? data.employmentTypes
                : DEFAULT_ORG_OPTIONS_CONFIG.employmentTypes,
            updatedAt: data.updatedAt ?? null,
          });
        } else {
          setOrgOptions(DEFAULT_ORG_OPTIONS_CONFIG);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'department_config/org_options')
    );

    const unsubLoginRoster = onSnapshot(
      query(collection(db, 'login_roster'), where('isActive', '==', true), limit(500)),
      (snap) => {
        const byUid = new Map<string, LoginRosterEntry>();
        snap.docs.forEach((d) => {
          const item = d.data() as LoginRosterEntry;
          const existing = byUid.get(item.uid);
          if (!existing || (!existing.username && item.username) || d.id === item.uid) {
            byUid.set(item.uid, item);
          }
        });
        const list = Array.from(byUid.values());
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
        setLoginRoster(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'login_roster')
    );

    const unsubWebsiteContent = onSnapshot(
      doc(db, 'department_config', 'website_content'),
      (snap) => {
        if (snap.exists()) {
          setWebsiteContent(
            mergeWebsiteContentConfig(snap.data() as Partial<WebsiteContentConfig>)
          );
        } else {
          setWebsiteContent(DEFAULT_WEBSITE_CONTENT_CONFIG);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'department_config/website_content')
    );

    return () => {
      unsubAnnouncements();
      unsubAlbums();
      unsubWelcomePopup();
      unsubOrgOptions();
      unsubLoginRoster();
      unsubWebsiteContent();
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(null);
        setContact(null);
        setPendingGoogleRegistrationUser(null);
        setMyRequests([]);
        setSubstituteRequests([]);
        setDailyLeaveCounts([]);
        setTeamLeaveSlots([]);
        setStaffingRules(DEFAULT_STAFFING_RULES);
        setCustomHolidays([]);
        setBookingDeadlines(DEFAULT_BOOKING_DEADLINES);
        setAllUsers([]);
        setAllRequests([]);
        setNotificationLogs([]);
        setAllAnnouncementsAdmin([]);
        setAllAlbumsAdmin([]);
        setMyShifts([]);
        setMyShiftSwapsAsRequester([]);
        setMyShiftSwapsAsTarget([]);
        setAllShifts([]);
        setAllShiftSwaps([]);
        setAuditLogs([]);
        setMyItaFeedbacks([]);
        setAllItaFeedbacks([]);
        setMyRegistrations([]);
        setAllRegistrations([]);
        return;
      }

      if (!isAuthorizedSession(user)) {
        setAuthError(
          'กรุณาเข้าสู่ระบบด้วยบัญชี Google ที่ยืนยันตัวตนแล้ว หรือชื่อผู้ใช้งาน (Username) ของหน่วยงาน'
        );
        return;
      }

      setLoadingProfile(true);
      setAuthError(null);
      try {
        await waitForPendingRegistration();
        const isBootstrap = Boolean(
          user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL
        );
        if (!isBootstrap) {
          const hasProfile = await checkHasExistingProfile(user.uid);
          if (!hasProfile) {
            setProfile(null);
            setContact(null);
            setPendingGoogleRegistrationUser(user);
            setSignInModalOpen(false);
            setRegistrationModalOpen(true);
            return;
          }
        }
        setPendingGoogleRegistrationUser(null);
        const { profile: initialProfile, contact: initialContact } =
          await ensureUserProfileAndContact(user);
        setProfile(initialProfile);
        setContact(initialContact);
        if (
          initialProfile.role === 'supervisor' ||
          initialProfile.role === 'hr' ||
          initialProfile.role === 'admin'
        ) {
          setWorkspaceMode('hr_dashboard');
        } else {
          setWorkspaceMode('my_leave');
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลบัญชีเจ้าหน้าที่ได้'
        );
      } finally {
        setLoadingProfile(false);
      }
    });

    return () => unsubAuth();
  }, []);

  // Authenticated Firestore listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAuthorizedSession(firebaseUser) || !profile) {
      return;
    }

    const uid = firebaseUser.uid;
    const isBootstrap = Boolean(
      firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL
    );
    const isHrOrAdmin =
      isBootstrap || profile.role === 'hr' || profile.role === 'admin';
    const isPrivileged =
      isHrOrAdmin || profile.role === 'supervisor';

    const unsubscribers: Unsubscribe[] = [];

    unsubscribers.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubscribers.push(
      onSnapshot(
        doc(db, 'users', uid, 'private', 'contact'),
        (snap) => {
          if (snap.exists()) {
            setContact(snap.data() as UserPrivateContact);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/contact`)
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'leave_requests'), where('applicantUid', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as LeaveRequest);
          items.sort(
            (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setMyRequests(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leave_requests')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'leave_requests'), where('substituteUid', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as LeaveRequest);
          items.sort(
            (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setSubstituteRequests(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leave_requests')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'daily_leave_counts'), where('count', '>=', 0)),
        (snap) => {
          setDailyLeaveCounts(snap.docs.map((d) => d.data() as DailyLeaveCount));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'daily_leave_counts')
      )
    );

    // Non-PII daily roster showing colleague names per date
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'leave_coverage'), where('status', 'in', ['pending', 'approved'])),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as LeaveCoverageSlot);
          setTeamLeaveSlots(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leave_coverage')
      )
    );

    unsubscribers.push(
      onSnapshot(
        doc(db, 'department_config', 'staffing_rules'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<StaffingGuardrailConfig>;
            setStaffingRules({
              maxAnesthesiologist: data.maxAnesthesiologist ?? DEFAULT_STAFFING_RULES.maxAnesthesiologist,
              maxNurseAnesthetist: data.maxNurseAnesthetist ?? DEFAULT_STAFFING_RULES.maxNurseAnesthetist,
              maxSupportStaff: data.maxSupportStaff ?? DEFAULT_STAFFING_RULES.maxSupportStaff,
            });
          } else {
            setStaffingRules(DEFAULT_STAFFING_RULES);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'department_config/staffing_rules')
      )
    );

    unsubscribers.push(
      onSnapshot(
        doc(db, 'department_config', 'holidays'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { customHolidays?: HolidayItem[] };
            setCustomHolidays(Array.isArray(data.customHolidays) ? data.customHolidays : []);
          } else {
            setCustomHolidays([]);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'department_config/holidays')
      )
    );

    unsubscribers.push(
      onSnapshot(
        doc(db, 'department_config', 'booking_deadlines'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<BookingDeadlinesConfig>;
            setBookingDeadlines({
              enabled: typeof data.enabled === 'boolean' ? data.enabled : true,
              defaultCutoffDay: Number(data.defaultCutoffDay) || 10,
              cutoffBoundary: data.cutoffBoundary === 'end_of_day' ? 'end_of_day' : 'before_day',
              exemptLeaveTypes: Array.isArray(data.exemptLeaveTypes)
                ? data.exemptLeaveTypes
                : DEFAULT_BOOKING_DEADLINES.exemptLeaveTypes,
              monthlyOverrides: Array.isArray(data.monthlyOverrides) ? data.monthlyOverrides : [],
              updatedAt: data.updatedAt ?? null,
            });
          } else {
            setBookingDeadlines(DEFAULT_BOOKING_DEADLINES);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'department_config/booking_deadlines')
      )
    );

    if (isPrivileged) {
      const usersQuery = isBootstrap
        ? collection(db, 'users')
        : query(collection(db, 'users'), where('authorizedReviewerUids', 'array-contains', uid));

      unsubscribers.push(
        onSnapshot(
          usersQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as UserProfile);
            list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
            setAllUsers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );

      const reqsQuery = isBootstrap
        ? collection(db, 'leave_requests')
        : query(
            collection(db, 'leave_requests'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );

      unsubscribers.push(
        onSnapshot(
          reqsQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as LeaveRequest);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setAllRequests(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'leave_requests')
        )
      );

      const logsQuery = isBootstrap
        ? collection(db, 'notification_logs')
        : query(
            collection(db, 'notification_logs'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );

      unsubscribers.push(
        onSnapshot(
          logsQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as NotificationLog);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setNotificationLogs(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notification_logs')
        )
      );

      if (isBootstrap) {
        unsubscribers.push(
          onSnapshot(
            collection(db, 'announcements'),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as Announcement);
              items.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
              setAllAnnouncementsAdmin(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
          )
        );

        unsubscribers.push(
          onSnapshot(
            collection(db, 'activity_albums'),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as ActivityAlbumItem);
              items.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
              setAllAlbumsAdmin(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'activity_albums')
          )
        );
      }

      const shiftsQuery = isBootstrap
        ? collection(db, 'shift_assignments')
        : query(
            collection(db, 'shift_assignments'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );
      unsubscribers.push(
        onSnapshot(
          shiftsQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ShiftAssignment);
            list.sort((a, b) => a.date.localeCompare(b.date));
            setAllShifts(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'shift_assignments')
        )
      );

      const swapsQuery = isBootstrap
        ? collection(db, 'shift_swaps')
        : query(
            collection(db, 'shift_swaps'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );
      unsubscribers.push(
        onSnapshot(
          swapsQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ShiftSwapRequest);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setAllShiftSwaps(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'shift_swaps')
        )
      );
    }

    // Personal shifts, shift swaps & ITA feedback for every authorized user
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'shift_assignments'), where('staffUid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ShiftAssignment);
          list.sort((a, b) => a.date.localeCompare(b.date));
          setMyShifts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'shift_assignments')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'shift_swaps'), where('requesterUid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ShiftSwapRequest);
          setMyShiftSwapsAsRequester(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'shift_swaps')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'shift_swaps'), where('targetUid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ShiftSwapRequest);
          setMyShiftSwapsAsTarget(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'shift_swaps')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'ita_feedback'), where('senderUid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ItaFeedbackItem);
          list.sort(
            (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setMyItaFeedbacks(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'ita_feedback')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'member_registrations'), where('applicantUid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as MemberRegistrationApplication);
          list.sort(
            (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setMyRegistrations(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'member_registrations')
      )
    );

    if (isHrOrAdmin) {
      const regQuery = isBootstrap
        ? collection(db, 'member_registrations')
        : query(
            collection(db, 'member_registrations'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );
      unsubscribers.push(
        onSnapshot(
          regQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as MemberRegistrationApplication);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setAllRegistrations(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'member_registrations')
        )
      );

      const auditQuery = isBootstrap
        ? collection(db, 'audit_logs')
        : query(
            collection(db, 'audit_logs'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );
      unsubscribers.push(
        onSnapshot(
          auditQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as AuditLogEntry);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setAuditLogs(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
        )
      );

      const itaQuery = isBootstrap
        ? collection(db, 'ita_feedback')
        : query(
            collection(db, 'ita_feedback'),
            where('authorizedReviewerUids', 'array-contains', uid)
          );
      unsubscribers.push(
        onSnapshot(
          itaQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ItaFeedbackItem);
            list.sort(
              (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
            );
            setAllItaFeedbacks(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'ita_feedback')
        )
      );
    }

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [authReady, firebaseUser, profile?.uid, profile?.role]);

  // Continuously sync ALL active staff profiles (with or without username) to public login_roster
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAuthorizedSession(firebaseUser) || !profile) {
      return;
    }
    const isHrOrAdmin =
      profile.role === 'hr' ||
      profile.role === 'admin' ||
      (firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL);
    if (!isHrOrAdmin || allUsers.length === 0) {
      return;
    }
    const toSync = allUsers.filter((u) => {
      const uname = (u.username || '').trim().toLowerCase();
      const sig = `${u.uid}|${uname}|${u.displayName}|${u.position}|${u.departmentGroup}`;
      return !syncedRosterKeysRef.current.has(sig);
    });
    if (toSync.length === 0) return;

    toSync.forEach((u) => {
      const uname = (u.username || '').trim().toLowerCase();
      const sig = `${u.uid}|${uname}|${u.displayName}|${u.position}|${u.departmentGroup}`;
      syncedRosterKeysRef.current.add(sig);
    });
    syncLoginRosterFromUsers(toSync).catch(() => undefined);
  }, [authReady, firebaseUser, profile, allUsers]);

  const selectedRosterEntry = useMemo(
    () => loginRoster.find((r) => r.uid === selectedLoginMode) || null,
    [loginRoster, selectedLoginMode]
  );

  // Combined live + fallback announcements for the News Alert Bell Drawer
  const combinedNewsForBell = useMemo(() => {
    const map = new Map<string, Announcement>();
    for (const item of DEFAULT_ANNOUNCEMENTS) {
      if (!websiteContent.hiddenDefaultAnnouncementIds.includes(item.announcementId)) {
        map.set(item.announcementId, item as Announcement);
      }
    }
    for (const item of liveAnnouncements) {
      map.set(item.announcementId, item);
    }
    return Array.from(map.values())
      .filter((a) => a.isPublished)
      .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
      .slice(0, 6);
  }, [liveAnnouncements, websiteContent.hiddenDefaultAnnouncementIds]);

  const unreadNewsCount = useMemo(
    () =>
      combinedNewsForBell.filter(
        (item) => !seenAnnouncementIds.includes(item.announcementId)
      ).length,
    [combinedNewsForBell, seenAnnouncementIds]
  );

  function markBellAnnouncementsSeen() {
    const ids = combinedNewsForBell.map((a) => a.announcementId);
    setSeenAnnouncementIds((prev) => Array.from(new Set([...prev, ...ids])));
  }

  function openSignInModal(redirectAfter = true, defaultTab: LoginTab = 'credentials') {
    setAuthError(null);
    setShowResetForm(false);
    setResetFeedback(null);
    setRedirectToLeaveOnSignIn(redirectAfter);
    setLoginTab(defaultTab);
    setSignInModalOpen(true);
  }

  function openRegistrationModal(redirectAfter = true) {
    setAuthError(null);
    setRedirectToLeaveOnSignIn(redirectAfter);
    setSignInModalOpen(false);
    setRegistrationModalOpen(true);
  }

  async function handleConnectGoogleForRegistration(): Promise<User | null> {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const isBootstrap = Boolean(
        user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL
      );
      if (isBootstrap || (await checkHasExistingProfile(user.uid))) {
        setPendingGoogleRegistrationUser(null);
        setRegistrationModalOpen(false);
        const { profile: existingProfile, contact: existingContact } =
          await ensureUserProfileAndContact(user);
        setProfile(existingProfile);
        setContact(existingContact);
        setActiveView('leave');
        return null;
      }
      setPendingGoogleRegistrationUser(user);
      return user;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        throw new Error(
          `โดเมน ${window.location.hostname} ยังไม่ได้รับอนุญาตสำหรับ Google Sign-In กรุณาเพิ่มโดเมนนี้ใน Firebase Authentication → Authorized domains หรือสมัครด้วย Username/Password`
        );
      }
      throw err instanceof Error ? err : new Error('ไม่สามารถเชื่อมต่อบัญชี Google ได้');
    }
  }

  async function handleCancelGoogleOnboarding() {
    await signOut(auth);
    setPendingGoogleRegistrationUser(null);
  }

  async function handleRegistrationSuccess(result: {
    uid: string;
    registrationId: string;
    username: string;
    authMethod: MemberRegistrationAuthMethod;
  }) {
    setRegistrationModalOpen(false);
    setPendingGoogleRegistrationUser(null);
    const curUser = auth.currentUser;
    if (curUser && curUser.uid === result.uid) {
      setLoadingProfile(true);
      try {
        const { profile: newProfile, contact: newContact } =
          await ensureUserProfileAndContact(curUser);
        setProfile(newProfile);
        setContact(newContact);
        setWorkspaceMode('my_leave');
      } finally {
        setLoadingProfile(false);
      }
    }
    setRegistrationWelcomeBanner(
      `ส่งแบบฟอร์มสมัครสมาชิกเรียบร้อยแล้ว${
        result.username ? ` (Username: @${result.username})` : ''
      } · สามารถจองวันลาได้ทันที โดยฝ่ายบุคคลจะตรวจสอบข้อมูลและปรับสิทธิวันลาสะสมให้ครบถ้วน`
    );
    setActiveView('leave');
  }

  async function handleGoogleSignIn(redirectOverride?: boolean) {
    setSigningIn(true);
    setAuthError(null);
    const shouldRedirect =
      typeof redirectOverride === 'boolean' ? redirectOverride : redirectToLeaveOnSignIn;
    try {
      await signInWithPopup(auth, googleProvider);
      setSignInModalOpen(false);
      if (shouldRedirect) {
        setActiveView('leave');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `โดเมน ${window.location.hostname} ยังไม่ได้รับอนุญาตสำหรับ Google Sign-In กรุณาเพิ่มโดเมนนี้ใน Firebase Authentication → Authorized domains หรือเข้าสู่ระบบด้วย Username/Password`
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้'
        );
      }
    } finally {
      setSigningIn(false);
    }
  }

  async function handleCredentialsSignIn(
    e: React.FormEvent,
    redirectOverride?: boolean
  ) {
    e.preventDefault();
    if (selectedRosterEntry && !selectedRosterEntry.username) {
      setAuthError(
        `รายชื่อ "${selectedRosterEntry.displayName}" ยังไม่ได้ตั้ง Username/รหัสผ่าน กรุณากด "เข้าสู่ระบบด้วยบัญชี Google" หรือติดต่อแอดมินเพื่อออกรหัสผ่านให้สมาชิกในระบบหลังบ้าน`
      );
      return;
    }
    if (!loginUsername.trim()) {
      setAuthError('กรุณาเลือกชื่อของท่านจากดรอปดาวน์ หรือกรอก Username / อีเมลก่อนเข้าสู่ระบบ');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    const shouldRedirect =
      typeof redirectOverride === 'boolean' ? redirectOverride : redirectToLeaveOnSignIn;
    try {
      await signInWithUsernamePassword(loginUsername, loginPassword);
      setLoginPassword('');
      setSignInModalOpen(false);
      if (shouldRedirect) {
        setActiveView('leave');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง'
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handlePasswordResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSendingReset(true);
    setResetFeedback(null);
    setResetSuccessBanner(null);
    try {
      const target = await requestPasswordReset(resetIdentifier || loginUsername);
      setResetFeedback({
        type: 'ok',
        text: `ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่ ${target} แล้ว (ลิงก์มีอายุ 1 ชั่วโมง และใช้ได้เพียง 1 ครั้ง กรุณาเปิดจากอีเมลล่าสุดทันที หรือใช้วิธีเข้าสู่ระบบด้วยบัญชี Google)`,
      });
    } catch (err) {
      setResetFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้',
      });
    } finally {
      setSendingReset(false);
    }
  }

  async function handleCompleteActionPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (actionNewPassword.length < 6) {
      setActionResetError('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (actionNewPassword !== actionConfirmPassword) {
      setActionResetError('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setActionResetSaving(true);
    setActionResetError(null);
    try {
      await completePasswordReset(actionResetOobCode, actionNewPassword);
      const completedEmail = actionResetEmail;
      setActionResetModalOpen(false);
      setActionNewPassword('');
      setActionConfirmPassword('');
      if (completedEmail) {
        setLoginUsername(completedEmail);
        setSelectedLoginMode('__manual__');
      }
      setResetSuccessBanner('บันทึกรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่');
      setLoginTab('credentials');
      setShowResetForm(false);
      setSignInModalOpen(true);
    } catch (err) {
      setActionResetError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกรหัสผ่านใหม่ได้ กรุณาขอลิงก์รีเซ็ตใหม่อีกครั้ง'
      );
    } finally {
      setActionResetSaving(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveView('home');
  }

  function switchView(next: AppView) {
    setActiveView(next);
    setNewsPopoverOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleToggleWelcomeDismissToday(checked: boolean) {
    setWelcomeDismissedToday(checked);
    try {
      if (checked) {
        window.localStorage.setItem(WELCOME_POPUP_DISMISS_DATE_KEY, getTodayLocalIso());
      } else {
        window.localStorage.removeItem(WELCOME_POPUP_DISMISS_DATE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleOpenWelcomePopup() {
    welcomeManuallyOpenedRef.current = true;
    setWelcomePopupOpen(true);
  }

  function handleWelcomePopupAction(target: WelcomePopupCtaTarget) {
    setWelcomePopupOpen(false);
    if (target === 'news' || target === 'gallery' || target === 'leave') {
      switchView(target);
    }
  }

  function handleOpenWebsiteCms(tab: WebsiteCmsTab = 'home') {
    setWebsiteCmsTab(tab);
    setWorkspaceMode('website_cms');
    switchView('leave');
  }

  function handleOpenPopupStudio() {
    setPopupEditorSignal((prev) => prev + 1);
    if (isPrivilegedRole) {
      setWebsiteCmsTab('popup');
      setWorkspaceMode('website_cms');
    }
    switchView('leave');
  }

  const isBootstrapAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL
  );

  const isAdminUser = Boolean(
    profile && (profile.role === 'admin' || isBootstrapAdmin)
  );

  const isPrivilegedRole = Boolean(
    profile &&
      (profile.role === 'supervisor' ||
        profile.role === 'hr' ||
        profile.role === 'admin' ||
        isBootstrapAdmin)
  );

  const resolvedAllAlbums = allAlbumsAdmin.length > 0 ? allAlbumsAdmin : liveAlbums;
  const resolvedAllAnnouncements =
    allAnnouncementsAdmin.length > 0 ? allAnnouncementsAdmin : liveAnnouncements;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#f8f6fc] bg-luxury-aurora text-slate-900 pb-16 md:pb-0">
        {/* Luxury Glossy 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 bg-white/82 backdrop-blur-xl border-b border-amber-300/35 shadow-[0_8px_30px_-14px_rgba(46,16,101,0.22)] no-print">
          <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-6">
            {/* Zone 1: Champagne-Amethyst Sparkle Wordmark */}
            <button
              type="button"
              onClick={() => switchView('home')}
              className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:text-violet-950 transition-colors"
            >
              <span className="w-9 h-9 rounded-xl lux-obsidian-stage text-amber-200 flex items-center justify-center shadow-md shrink-0">
                <RoyalSparkleEmblem className="w-4 h-4 lux-diamond-glint" />
              </span>
              <span>กลุ่มงานวิสัญญี รพ.สุรินทร์</span>
            </button>

            {/* Zone 2: 5 concise single-line nav links with champagne-amethyst underline */}
            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
              {(
                [
                  { id: 'home', label: 'หน้าแรก' },
                  { id: 'about', label: 'เกี่ยวกับหน่วยงาน' },
                  { id: 'news', label: 'ข่าวประชาสัมพันธ์' },
                  { id: 'gallery', label: 'อัลบั้มกิจกรรม' },
                  { id: 'leave', label: 'ระบบจองวันลา' },
                ] as const
              ).map((navItem) => {
                const isActive =
                  activeView === navItem.id ||
                  (navItem.id === 'about' && activeView === 'staff');
                return (
                  <button
                    key={navItem.id}
                    type="button"
                    onClick={() => switchView(navItem.id)}
                    className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive ? 'text-violet-950 font-semibold' : 'hover:text-violet-900'
                    }`}
                  >
                    <span>{navItem.label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="topNavUnderline"
                        transition={{ duration: 0.2, ease: VIEW_EASE }}
                        className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] bg-gradient-to-r from-violet-900 via-amber-500 to-purple-700 rounded-md shadow-[0_0_8px_rgba(245,158,11,0.45)]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: PR Popup Trigger + News Alert Bell + Primary Session Action */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenWelcomePopup}
                title="เปิดหน้าต่างประชาสัมพันธ์ต้อนรับ"
                aria-label="เปิดหน้าต่างประชาสัมพันธ์ต้อนรับ"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 bg-gradient-to-b from-amber-50 to-violet-50 hover:from-amber-100/80 hover:to-violet-100 border border-amber-300/60 text-violet-950 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
              >
                <RoyalSparkleEmblem className="w-3.5 h-3.5 text-amber-600 lux-diamond-glint shrink-0" />
                <span className="hidden xl:inline">ประกาศต้อนรับ</span>
              </button>

              <div ref={newsBellContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNewsPopoverOpen((prev) => !prev)}
                  aria-label="ศูนย์แจ้งเตือนข่าวสารกลุ่มงาน"
                  aria-expanded={newsPopoverOpen}
                  className="relative inline-flex items-center justify-center w-10 h-10 bg-white/90 hover:bg-violet-50 border border-violet-200/90 text-violet-950 rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNewsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-gradient-to-b from-violet-800 to-purple-950 text-amber-200 text-[10px] font-bold font-mono-nums rounded-md flex items-center justify-center border border-amber-200/70 shadow-sm">
                      {unreadNewsCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {newsPopoverOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: VIEW_EASE }}
                      className="absolute right-0 mt-2.5 w-[320px] sm:w-[360px] lux-glass-card rounded-2xl shadow-2xl overflow-hidden z-50"
                    >
                      <div className="px-4 py-3 lux-obsidian-stage text-white flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Megaphone className="w-4 h-4 text-amber-300" />
                          <span>แจ้งข่าวสารประชาสัมพันธ์ ({combinedNewsForBell.length})</span>
                        </div>
                        {unreadNewsCount > 0 && (
                          <button
                            type="button"
                            onClick={markBellAnnouncementsSeen}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-200 hover:text-white cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            อ่านทั้งหมด
                          </button>
                        )}
                      </div>

                      <div className="max-h-[340px] overflow-y-auto divide-y divide-violet-100/70">
                        {combinedNewsForBell.map((item) => {
                          const isUnread = !seenAnnouncementIds.includes(item.announcementId);
                          return (
                            <button
                              key={item.announcementId}
                              type="button"
                              onClick={() => {
                                markBellAnnouncementsSeen();
                                switchView('news');
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-violet-50/70 transition-colors cursor-pointer space-y-1 ${
                                isUnread ? 'bg-violet-50/45' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-violet-900">
                                  {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                                </span>
                                <span className="font-mono-nums text-slate-500">
                                  {item.publishedDate}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-slate-500 line-clamp-1">
                                {item.summary}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="px-4 py-2.5 bg-violet-50/60 border-t border-violet-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            markBellAnnouncementsSeen();
                            switchView('news');
                          }}
                          className="text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
                        >
                          เปิดหน้าข่าวประชาสัมพันธ์และอัปเดตข่าว
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewsPopoverOpen(false)}
                          className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          ปิด
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {firebaseUser && isAuthorizedSession(firebaseUser) && profile ? (
                activeView === 'leave' ? (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-violet-50 border border-violet-200/90 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    ออกจากระบบ
                  </motion.button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    {isPrivilegedRole && (
                      <button
                        type="button"
                        onClick={() => handleOpenWebsiteCms('home')}
                        title="จัดการเนื้อหาเว็บไซต์สาธารณะ (CRUD)"
                        className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-violet-950 bg-white/95 hover:bg-violet-50 border border-amber-300/70 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                      >
                        <Globe className="w-3.5 h-3.5 text-amber-600" />
                        <span>จัดการเว็บไซต์</span>
                      </button>
                    )}
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => switchView('leave')}
                      className="inline-flex items-center gap-2 min-h-[40px] pl-1.5 pr-3.5 py-1 text-xs font-semibold text-white lux-btn-royal lux-gloss-sheen rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <StaffAvatar photoUrl={profile.photoUrl} name={profile.displayName} size="xs" />
                      <span>ระบบจองวันลา</span>
                    </motion.button>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    disabled={signingIn}
                    onClick={() => openRegistrationModal(true)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-violet-950 bg-white/95 hover:bg-violet-50 border border-violet-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>สมัครสมาชิก</span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    disabled={signingIn}
                    onClick={() => openSignInModal(true, 'credentials')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-white lux-btn-royal lux-gloss-sheen disabled:opacity-60 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-amber-200" />
                    <span>เข้าสู่ระบบ</span>
                  </motion.button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content with Smooth View Transition */}
        <main className="flex-1">
          <AnimatePresence mode="wait">
            {activeView !== 'leave' ? (
              <motion.div
                key={activeView}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: VIEW_EASE }}
              >
                <PortalPages
                  activeTab={activeView}
                  onNavigateTab={(tab) => switchView(tab)}
                  onOpenLeaveSystem={() => switchView('leave')}
                  liveAnnouncements={liveAnnouncements}
                  liveAlbums={liveAlbums}
                  websiteContent={websiteContent}
                  currentUser={profile}
                  isVerifiedSignedIn={isAuthorizedSession(firebaseUser)}
                  canManageContent={isPrivilegedRole}
                  myItaFeedbacks={myItaFeedbacks}
                  onSignInForFeedback={() => openSignInModal(false, 'credentials')}
                  onOpenWelcomePopup={handleOpenWelcomePopup}
                  onOpenPopupStudio={isPrivilegedRole ? handleOpenPopupStudio : undefined}
                  onOpenWebsiteCms={isPrivilegedRole ? handleOpenWebsiteCms : undefined}
                />
              </motion.div>
            ) : !authReady || loadingProfile ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="max-w-3xl mx-auto px-4 py-16"
              >
                <div className="surface-soft rounded-3xl p-8 space-y-4">
                  <div className="h-6 w-48 bg-violet-100 rounded-lg animate-pulse" />
                  <div className="h-4 w-72 bg-violet-50 rounded-lg animate-pulse" />
                  <div className="h-32 w-full bg-violet-50/70 rounded-2xl animate-pulse" />
                </div>
              </motion.div>
            ) : firebaseUser && isAuthorizedSession(firebaseUser) && (!profile || !contact) ? (
              <motion.div
                key="google-onboarding-gate"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: VIEW_EASE }}
                className="max-w-xl mx-auto px-4 py-12 sm:py-16"
              >
                <div className="lux-glass-card lux-champagne-frame rounded-3xl p-7 sm:p-10 space-y-6 text-center">
                  <div className="w-14 h-14 rounded-2xl lux-obsidian-stage text-amber-200 flex items-center justify-center mx-auto shadow-lg">
                    <UserPlus className="w-7 h-7 lux-diamond-glint" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                      กรอกแบบฟอร์มการรับสมัครสมาชิก
                    </h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      บัญชี Google <strong className="text-violet-900">{firebaseUser.email}</strong> ยังไม่มีข้อมูลสมาชิกในกลุ่มงานวิสัญญีวิทยา กรุณากรอกแบบฟอร์มรับสมัครเพื่อเปิดใช้งานระบบจองวันลา
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRegistrationModalOpen(true)}
                      className="flex-1 min-h-[46px] px-5 py-2.5 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4 text-amber-200" />
                      เปิดแบบฟอร์มสมัครสมาชิก
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="min-h-[46px] px-4 py-2.5 border border-slate-200 bg-white text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <LogOut className="w-4 h-4" />
                      เปลี่ยนบัญชี / ออกจากระบบ
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : !firebaseUser || !isAuthorizedSession(firebaseUser) || !profile || !contact ? (
              <motion.div
                key="auth-gate"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: VIEW_EASE }}
                className="max-w-xl mx-auto px-4 py-12 sm:py-16"
              >
                <div className="lux-glass-card lux-champagne-frame rounded-3xl p-7 sm:p-10 space-y-6">
                  <div className="text-center space-y-3">
                    <div className="w-14 h-14 rounded-2xl lux-obsidian-stage text-amber-200 flex items-center justify-center mx-auto shadow-lg">
                      <ShieldCheck className="w-7 h-7 lux-diamond-glint" />
                    </div>
                    <p className="text-xs font-semibold text-violet-900">
                      ระบบจัดเก็บข้อมูลบุคลากรที่มีความปลอดภัยสูง
                    </p>
                    <h1 className="text-2xl font-bold text-slate-900">
                      เข้าสู่ระบบจองวันลากลุ่มงานวิสัญญี
                    </h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      เลือกเข้าสู่ระบบด้วยชื่อผู้ใช้งานและรหัสผ่านประจำตัว หรือบัญชี Google เพื่อดูรายชื่อผู้ลาในแต่ละวัน ยอดวันลาคงเหลือ และระบบอนุมัติ
                    </p>
                  </div>

                  {/* Dual-Tab Login Switcher */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-violet-50 border border-violet-200/70 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginTab('credentials');
                        setAuthError(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                        loginTab === 'credentials'
                          ? 'bg-white text-violet-900 shadow-xs'
                          : 'text-slate-600 hover:text-violet-900'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      ชื่อผู้ใช้งาน / รหัสผ่าน
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginTab('google');
                        setAuthError(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                        loginTab === 'google'
                          ? 'bg-white text-violet-900 shadow-xs'
                          : 'text-slate-600 hover:text-violet-900'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      บัญชี Google
                    </button>
                  </div>

                  {authError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                      {authError}
                    </p>
                  )}

                  {loginTab === 'credentials' ? (
                    showResetForm ? (
                      <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                        <div className="bg-violet-50/70 border border-violet-200/80 rounded-2xl p-4 text-xs text-slate-700 leading-relaxed space-y-1.5">
                          <p>
                            กรอก <strong>อีเมลที่ลงทะเบียนไว้</strong> หรือชื่อผู้ใช้งาน (Username) เพื่อรับลิงก์ตั้งรหัสผ่านใหม่
                          </p>
                          <p className="text-[11px] text-slate-500">
                            หมายเหตุ: ลิงก์รีเซ็ตมีอายุ 1 ชั่วโมงและใช้ได้ 1 ครั้ง หากขึ้นว่าหมดอายุหรือถูกใช้งานไปแล้ว ให้กดส่งคำขอใหม่แล้วเปิดจากอีเมลล่าสุดทันที (สำหรับอีเมล @gmail.com สามารถเข้าสู่ระบบผ่านแท็บ <strong>บัญชี Google</strong> ได้ทันทีโดยไม่ต้องใช้รหัสผ่าน)
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            อีเมล หรือ Username
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={resetIdentifier}
                              onChange={(e) => setResetIdentifier(e.target.value)}
                              placeholder="name@surinhospital.go.th หรือ username"
                              className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            />
                          </div>
                        </div>

                        {resetFeedback && (
                          <p
                            className={`text-xs rounded-xl p-3 border ${
                              resetFeedback.type === 'ok'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {resetFeedback.text}
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowResetForm(false);
                              setResetFeedback(null);
                            }}
                            className="min-h-[46px] px-4 py-2.5 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                          >
                            กลับไปเข้าสู่ระบบ
                          </button>
                          <button
                            type="submit"
                            disabled={sendingReset}
                            className="flex-1 min-h-[46px] px-5 py-2.5 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-sm font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 disabled:opacity-60 cursor-pointer"
                          >
                            {sendingReset ? 'กำลังส่งคำขอ...' : 'ส่งลิงก์ตั้งรหัสผ่านใหม่'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form
                        onSubmit={(e) => handleCredentialsSignIn(e, true)}
                        className="space-y-4"
                      >
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            เลือกรายชื่อสมาชิก (ดรอปดาวน์
                            {loginRoster.length > 0 ? ` · ${loginRoster.length} รายชื่อ` : ''})
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                              value={selectedLoginMode}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSelectedLoginMode(val);
                                setAuthError(null);
                                if (val === '__manual__') {
                                  if (loginRoster.some((r) => r.username && r.username === loginUsername)) {
                                    setLoginUsername('');
                                  }
                                } else if (val === '') {
                                  setLoginUsername('');
                                } else {
                                  const matched = loginRoster.find((r) => r.uid === val);
                                  setLoginUsername(matched?.username || '');
                                }
                              }}
                              required={selectedLoginMode !== '__manual__'}
                              className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            >
                              <option value="">-- เลือกรายชื่อของท่านเพื่อเข้าสู่ระบบ --</option>
                              {loginRoster.map((entry) => (
                                <option key={entry.uid} value={entry.uid}>
                                  {entry.displayName}
                                  {entry.position ? ` — ${entry.position}` : ''}
                                  {entry.username ? ` (@${entry.username})` : ' (ใช้ Google / ยังไม่มีรหัสผ่าน)'}
                                </option>
                              ))}
                              <option value="__manual__">
                                -- กรอก Username / อีเมลด้วยตนเอง (สำหรับ Admin หรืออีเมล) --
                              </option>
                            </select>
                          </div>
                          {selectedRosterEntry ? (
                            selectedRosterEntry.username ? (
                              <p className="mt-1.5 text-[11px] font-medium text-violet-900 bg-violet-50 border border-violet-200/70 rounded-lg px-2.5 py-1.5">
                                บัญชีที่เลือก: <strong>@{selectedRosterEntry.username}</strong> · ใส่รหัสผ่านด้านล่างเพื่อเข้าสู่ระบบ
                              </p>
                            ) : (
                              <div className="mt-1.5 text-[11px] text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1.5">
                                <p>
                                  รายชื่อ <strong>{selectedRosterEntry.displayName}</strong> ยังไม่มี Username/รหัสผ่านในระบบ (ใช้บัญชี Google หรือให้แอดมินกด &ldquo;ออกรหัสผ่านให้สมาชิก&rdquo; ในหลังบ้าน)
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleGoogleSignIn(true)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-300 text-amber-950 font-semibold rounded-lg hover:bg-amber-100/60 cursor-pointer"
                                >
                                  เข้าสู่ระบบด้วยบัญชี Google
                                </button>
                              </div>
                            )
                          ) : loginRoster.length === 0 && selectedLoginMode !== '__manual__' ? (
                            <p className="mt-1.5 text-[11px] text-slate-500">
                              กำลังซิงค์รายชื่อสมาชิก หรือยังไม่มีรายชื่อในระบบ — สามารถ{' '}
                              <button
                                type="button"
                                onClick={() => setSelectedLoginMode('__manual__')}
                                className="text-violet-900 font-semibold hover:underline cursor-pointer"
                              >
                                คลิกกรอก Username / อีเมลด้วยตนเอง
                              </button>
                            </p>
                          ) : null}
                        </div>

                        {selectedLoginMode === '__manual__' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              ชื่อผู้ใช้งาน (Username) หรืออีเมล
                            </label>
                            <div className="relative">
                              <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                required
                                autoComplete="username"
                                value={loginUsername}
                                onChange={(e) => setLoginUsername(e.target.value)}
                                placeholder="เช่น somchai.w หรือ email@hospital.go.th"
                                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              รหัสผ่าน (Password)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setResetIdentifier(loginUsername);
                                setResetFeedback(null);
                                setShowResetForm(true);
                              }}
                              className="text-xs font-semibold text-violet-800 hover:text-violet-950 hover:underline cursor-pointer"
                            >
                              ลืมรหัสผ่าน?
                            </button>
                          </div>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type={showLoginPassword ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="กรอกรหัสผ่านประจำตัว"
                              className="w-full min-h-[46px] pl-10 pr-10 py-2.5 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword((prev) => !prev)}
                              aria-label={showLoginPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-violet-800 cursor-pointer"
                            >
                              {showLoginPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="submit"
                          disabled={signingIn}
                          className="w-full min-h-[48px] px-6 py-3 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                        >
                          <KeyRound className="w-4 h-4 text-amber-200" />
                          {signingIn ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบด้วยชื่อผู้ใช้งาน'}
                        </motion.button>
                        <div className="pt-2 border-t border-violet-100 text-center space-y-2.5">
                          <p className="text-[11px] text-slate-500">
                            ยังไม่มีบัญชีสมาชิกในกลุ่มงานวิสัญญีวิทยา?
                          </p>
                          <button
                            type="button"
                            onClick={() => openRegistrationModal(true)}
                            className="w-full min-h-[44px] px-4 py-2.5 bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                          >
                            <UserPlus className="w-4 h-4" />
                            สมัครสมาชิกใหม่ (กรอกแบบฟอร์มการรับสมัคร)
                          </button>
                        </div>
                      </form>
                    )
                  ) : (
                    <div className="space-y-4">
                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        disabled={signingIn}
                        onClick={() => handleGoogleSignIn(true)}
                        className="w-full min-h-[48px] px-6 py-3 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <LogIn className="w-4 h-4 text-amber-200" />
                        {signingIn ? 'กำลังเชื่อมต่อบัญชี Google...' : 'เข้าสู่ระบบด้วยบัญชี Google'}
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => openRegistrationModal(true)}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <UserPlus className="w-4 h-4" />
                        สมัครสมาชิกใหม่ (กรอกแบบฟอร์มการรับสมัคร)
                      </button>
                      <p className="text-[11px] text-slate-500 text-center">
                        รองรับทั้งโทรศัพท์มือถือและคอมพิวเตอร์ · ข้อมูลติดต่อส่วนตัวถูกแยกเก็บรักษาอย่างปลอดภัย
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="leave-workspace"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: VIEW_EASE }}
              >
                {/* Glossy Workspace Toolbar */}
                <div className="bg-white/85 backdrop-blur-md border-b border-amber-300/35 shadow-xs no-print">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                      <StaffAvatar photoUrl={profile.photoUrl} name={profile.displayName} size="xs" />
                      <span className="font-semibold text-slate-900">{profile.displayName}</span>
                      {profile.username && (
                        <span className="font-mono text-[11px] text-violet-800">
                          @{profile.username}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{ROLE_LABELS[profile.role]}</span>
                    </div>

                    {isPrivilegedRole && (
                      <div className="flex flex-wrap items-center gap-1 p-1 bg-violet-50 border border-violet-200/60 rounded-xl">
                        {(
                          [
                            { id: 'my_leave', label: 'จองวันลาของฉัน', icon: CalendarCheck },
                            { id: 'hr_dashboard', label: 'แดชบอร์ดหัวหน้างานและ HR', icon: LayoutDashboard },
                            { id: 'website_cms', label: 'จัดการเว็บไซต์ (CRUD)', icon: Globe },
                            ...(isAdminUser
                              ? [{ id: 'admin_console' as const, label: 'หลังบ้านแอดมิน (CRUD)', icon: Database }]
                              : []),
                          ] as const
                        ).map((modeBtn) => {
                          const Icon = modeBtn.icon;
                          const active = workspaceMode === modeBtn.id;
                          return (
                            <button
                              key={modeBtn.id}
                              type="button"
                              onClick={() => setWorkspaceMode(modeBtn.id)}
                              className={`relative inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                active ? 'text-violet-900 font-semibold' : 'text-slate-600 hover:text-violet-900'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="workspaceModePill"
                                  transition={{ duration: 0.18, ease: VIEW_EASE }}
                                  className="absolute inset-0 bg-white rounded-lg shadow-sm border border-violet-200/60"
                                />
                              )}
                              <Icon className="w-3.5 h-3.5 relative z-10" />
                              <span className="relative z-10">{modeBtn.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Registration confirmation / HR status banner */}
                {(registrationWelcomeBanner ||
                  (myRegistrations[0] && myRegistrations[0].reviewStatus !== 'verified')) && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 no-print">
                    {registrationWelcomeBanner ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900">
                        <span className="font-medium">{registrationWelcomeBanner}</span>
                        <button
                          type="button"
                          onClick={() => setRegistrationWelcomeBanner(null)}
                          className="text-emerald-700 font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          รับทราบ
                        </button>
                      </div>
                    ) : myRegistrations[0] ? (
                      <div
                        className={`rounded-2xl px-4 py-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          myRegistrations[0].reviewStatus === 'rejected'
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <div>
                          <span className="font-bold">
                            สถานะใบสมัครสมาชิก: {REGISTRATION_STATUS_LABELS[myRegistrations[0].reviewStatus]}
                          </span>
                          {myRegistrations[0].reviewerNote && (
                            <span className="ml-2 text-slate-700">
                              · หมายเหตุจาก HR: {myRegistrations[0].reviewerNote}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {workspaceMode === 'admin_console' && isAdminUser ? (
                    <motion.div
                      key="admin_console"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: VIEW_EASE }}
                    >
                      <AdminBackofficeView
                        currentUser={profile}
                        allUsers={allUsers}
                        allRequests={allRequests}
                        allAnnouncements={resolvedAllAnnouncements}
                        allAlbums={resolvedAllAlbums}
                        notificationLogs={notificationLogs}
                        staffingRules={staffingRules}
                        customHolidays={customHolidays}
                        bookingDeadlines={bookingDeadlines}
                        orgOptions={orgOptions}
                        dailyLeaveCounts={dailyLeaveCounts}
                        allShifts={allShifts}
                        allShiftSwaps={allShiftSwaps}
                        auditLogs={auditLogs}
                        allItaFeedbacks={allItaFeedbacks}
                        memberRegistrations={allRegistrations}
                        welcomePopupConfig={welcomePopupConfig}
                        popupEditorSignal={popupEditorSignal}
                      />
                    </motion.div>
                  ) : workspaceMode === 'hr_dashboard' && isPrivilegedRole ? (
                    <motion.div
                      key="hr_dashboard"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: VIEW_EASE }}
                    >
                      <ExecutiveHrDashboard
                        currentUser={profile}
                        allUsers={allUsers}
                        allRequests={allRequests}
                        notificationLogs={notificationLogs}
                        liveAnnouncements={liveAnnouncements}
                        staffingRules={staffingRules}
                        customHolidays={customHolidays}
                        bookingDeadlines={bookingDeadlines}
                        orgOptions={orgOptions}
                        dailyLeaveCounts={dailyLeaveCounts}
                        allShifts={allShifts}
                        allShiftSwaps={allShiftSwaps}
                        auditLogs={auditLogs}
                        allItaFeedbacks={allItaFeedbacks}
                        memberRegistrations={allRegistrations}
                        welcomePopupConfig={welcomePopupConfig}
                        popupEditorSignal={popupEditorSignal}
                      />
                    </motion.div>
                  ) : workspaceMode === 'website_cms' && isPrivilegedRole ? (
                    <motion.div
                      key="website_cms"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: VIEW_EASE }}
                    >
                      <WebsiteManagementView
                        currentUser={profile}
                        websiteContent={websiteContent}
                        liveAnnouncements={liveAnnouncements}
                        allAnnouncementsAdmin={resolvedAllAnnouncements}
                        liveAlbums={liveAlbums}
                        allAlbumsAdmin={resolvedAllAlbums}
                        welcomePopupConfig={welcomePopupConfig}
                        initialTab={websiteCmsTab}
                        onPreviewPublicTab={(tab) => switchView(tab)}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="my_leave"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: VIEW_EASE }}
                    >
                      <LeaveBookingView
                        profile={profile}
                        contact={contact}
                        myRequests={myRequests}
                        substituteRequests={substituteRequests}
                        customHolidays={customHolidays}
                        bookingDeadlines={bookingDeadlines}
                        orgOptions={orgOptions}
                        dailyLeaveCounts={dailyLeaveCounts}
                        teamLeaveSlots={teamLeaveSlots}
                        myShifts={myShifts}
                        myShiftSwaps={Array.from(
                          new Map(
                            [...myShiftSwapsAsRequester, ...myShiftSwapsAsTarget].map((s) => [s.swapId, s])
                          ).values()
                        ).sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Glossy Champagne-Trimmed Institutional Footer */}
        <footer className="border-t border-amber-300/35 bg-white/80 backdrop-blur-md py-6 mt-auto no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
            <p className="flex items-center gap-2">
              <RoyalSparkleEmblem className="w-3.5 h-3.5 text-amber-600 lux-diamond-glint" />
              <span>
                © {new Date().getFullYear() + 543} กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · สำนักงานปลัดกระทรวงสาธารณสุข
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleOpenWelcomePopup}
                className="hover:text-violet-950 font-medium cursor-pointer"
              >
                ประกาศต้อนรับ
              </button>
              <button
                type="button"
                onClick={() => switchView('about')}
                className="hover:text-violet-950 cursor-pointer"
              >
                เกี่ยวกับหน่วยงาน
              </button>
              <button
                type="button"
                onClick={() => switchView('news')}
                className="hover:text-violet-950 cursor-pointer"
              >
                ข่าวประชาสัมพันธ์และ ITA
              </button>
              <button
                type="button"
                onClick={() => switchView('gallery')}
                className="hover:text-violet-950 cursor-pointer"
              >
                อัลบั้มกิจกรรม
              </button>
              <button
                type="button"
                onClick={() => switchView('leave')}
                className="hover:text-violet-950 cursor-pointer"
              >
                ระบบจองวันลาออนไลน์
              </button>
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </footer>

        {/* Mobile Fixed Bottom Thumb-Zone Navigation (5 tabs) */}
        <nav
          aria-label="เมนูหลักมือถือ"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 backdrop-blur-xl border-t border-amber-300/40 shadow-[0_-8px_24px_-12px_rgba(46,16,101,0.2)] pb-safe no-print"
        >
          <div className="grid grid-cols-5 h-14 items-center">
            {(
              [
                { id: 'home', label: 'หน้าแรก', icon: Home },
                { id: 'about', label: 'หน่วยงาน', icon: Building2 },
                { id: 'news', label: 'ข่าว/PR', icon: FileText },
                { id: 'gallery', label: 'อัลบั้ม', icon: Camera },
                { id: 'leave', label: 'วันลา', icon: CalendarCheck },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive =
                activeView === item.id ||
                (item.id === 'about' && activeView === 'staff');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchView(item.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium cursor-pointer ${
                    isActive ? 'text-violet-950 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobileNavIndicator"
                      transition={{ duration: 0.18, ease: VIEW_EASE }}
                      className="absolute top-0 w-9 h-0.5 bg-gradient-to-r from-violet-900 via-amber-500 to-purple-700 rounded-md"
                    />
                  )}
                  <Icon className="w-5 h-5 mb-0.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Global Dual-Tab Sign-In Modal */}
        <AnimatePresence>
          {signInModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#0d051f]/75 backdrop-blur-md flex items-center justify-center p-4 no-print"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: VIEW_EASE }}
                className="w-full max-w-md lux-glass-card lux-champagne-frame rounded-3xl overflow-hidden"
              >
                <div className="px-6 py-5 lux-obsidian-stage lux-gloss-sheen text-white flex items-center justify-between gap-3 border-b border-amber-300/25">
                  <div className="flex items-center gap-2.5">
                    <RoyalSparkleEmblem className="w-5 h-5 text-amber-200 lux-diamond-glint" />
                    <div>
                      <h2 className="text-base font-bold">เข้าสู่ระบบเจ้าหน้าที่</h2>
                      <p className="text-[11px] text-violet-200">
                        กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSignInModalOpen(false)}
                    className="p-1.5 text-amber-100 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                    aria-label="ปิดหน้าต่างเข้าสู่ระบบ"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-violet-50 border border-violet-200/70 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginTab('credentials');
                        setAuthError(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                        loginTab === 'credentials'
                          ? 'bg-white text-violet-900 shadow-xs'
                          : 'text-slate-600 hover:text-violet-900'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Username / Password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginTab('google');
                        setAuthError(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                        loginTab === 'google'
                          ? 'bg-white text-violet-900 shadow-xs'
                          : 'text-slate-600 hover:text-violet-900'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      บัญชี Google
                    </button>
                  </div>

                  {resetSuccessBanner && (
                    <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      {resetSuccessBanner}
                    </p>
                  )}

                  {authError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                      {authError}
                    </p>
                  )}

                  {loginTab === 'credentials' ? (
                    showResetForm ? (
                      <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                        <div className="bg-violet-50/70 border border-violet-200/80 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed space-y-1">
                          <p>กรอกอีเมลที่ผูกกับบัญชี หรือ Username เพื่อส่งคำขอรีเซ็ตรหัสผ่าน</p>
                          <p className="text-[11px] text-slate-500">
                            ลิงก์มีอายุ 1 ชั่วโมงและใช้ได้ 1 ครั้ง · หากใช้ @gmail.com สามารถสลับไปแท็บ <strong>บัญชี Google</strong> ได้ทันที
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            อีเมล หรือ Username
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={resetIdentifier}
                              onChange={(e) => setResetIdentifier(e.target.value)}
                              placeholder="name@surinhospital.go.th หรือ username"
                              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            />
                          </div>
                        </div>

                        {resetFeedback && (
                          <p
                            className={`text-xs rounded-xl p-3 border ${
                              resetFeedback.type === 'ok'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {resetFeedback.text}
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowResetForm(false);
                              setResetFeedback(null);
                            }}
                            className="min-h-[44px] px-3.5 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                          >
                            กลับเข้าสู่ระบบ
                          </button>
                          <button
                            type="submit"
                            disabled={sendingReset}
                            className="flex-1 min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-sm font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 disabled:opacity-60 transition-all cursor-pointer"
                          >
                            {sendingReset ? 'กำลังส่งคำขอ...' : 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form
                        onSubmit={(e) => handleCredentialsSignIn(e)}
                        className="space-y-4"
                      >
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            เลือกรายชื่อสมาชิก (ดรอปดาวน์
                            {loginRoster.length > 0 ? ` · ${loginRoster.length} รายชื่อ` : ''})
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                              value={selectedLoginMode}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSelectedLoginMode(val);
                                setAuthError(null);
                                if (val === '__manual__') {
                                  if (loginRoster.some((r) => r.username && r.username === loginUsername)) {
                                    setLoginUsername('');
                                  }
                                } else if (val === '') {
                                  setLoginUsername('');
                                } else {
                                  const matched = loginRoster.find((r) => r.uid === val);
                                  setLoginUsername(matched?.username || '');
                                }
                              }}
                              required={selectedLoginMode !== '__manual__'}
                              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            >
                              <option value="">-- เลือกรายชื่อของท่านเพื่อเข้าสู่ระบบ --</option>
                              {loginRoster.map((entry) => (
                                <option key={entry.uid} value={entry.uid}>
                                  {entry.displayName}
                                  {entry.position ? ` — ${entry.position}` : ''}
                                  {entry.username ? ` (@${entry.username})` : ' (ใช้ Google / ยังไม่มีรหัสผ่าน)'}
                                </option>
                              ))}
                              <option value="__manual__">
                                -- กรอก Username / อีเมลด้วยตนเอง (สำหรับ Admin หรืออีเมล) --
                              </option>
                            </select>
                          </div>
                          {selectedRosterEntry ? (
                            selectedRosterEntry.username ? (
                              <p className="mt-1.5 text-[11px] font-medium text-violet-900 bg-violet-50 border border-violet-200/70 rounded-lg px-2.5 py-1.5">
                                บัญชีที่เลือก: <strong>@{selectedRosterEntry.username}</strong> · ใส่รหัสผ่านด้านล่างเพื่อเข้าสู่ระบบ
                              </p>
                            ) : (
                              <div className="mt-1.5 text-[11px] text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1.5">
                                <p>
                                  รายชื่อ <strong>{selectedRosterEntry.displayName}</strong> ยังไม่มี Username/รหัสผ่านในระบบ (ใช้บัญชี Google หรือให้แอดมินกด &ldquo;ออกรหัสผ่านให้สมาชิก&rdquo; ในหลังบ้าน)
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleGoogleSignIn()}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-300 text-amber-950 font-semibold rounded-lg hover:bg-amber-100/60 cursor-pointer"
                                >
                                  เข้าสู่ระบบด้วยบัญชี Google
                                </button>
                              </div>
                            )
                          ) : loginRoster.length === 0 && selectedLoginMode !== '__manual__' ? (
                            <p className="mt-1.5 text-[11px] text-slate-500">
                              กำลังซิงค์รายชื่อสมาชิก หรือยังไม่มีรายชื่อในระบบ — สามารถ{' '}
                              <button
                                type="button"
                                onClick={() => setSelectedLoginMode('__manual__')}
                                className="text-violet-900 font-semibold hover:underline cursor-pointer"
                              >
                                คลิกกรอก Username / อีเมลด้วยตนเอง
                              </button>
                            </p>
                          ) : null}
                        </div>

                        {selectedLoginMode === '__manual__' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              ชื่อผู้ใช้งาน (Username) หรืออีเมล
                            </label>
                            <div className="relative">
                              <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                required
                                autoComplete="username"
                                value={loginUsername}
                                onChange={(e) => setLoginUsername(e.target.value)}
                                placeholder="กรอก Username ที่ได้รับจากฝ่ายบุคคล"
                                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              รหัสผ่าน (Password)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setResetIdentifier(loginUsername);
                                setResetFeedback(null);
                                setShowResetForm(true);
                              }}
                              className="text-xs font-semibold text-violet-800 hover:text-violet-950 hover:underline cursor-pointer"
                            >
                              ลืมรหัสผ่าน?
                            </button>
                          </div>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type={showLoginPassword ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="กรอกรหัสผ่าน"
                              className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword((prev) => !prev)}
                              aria-label={showLoginPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-violet-800 cursor-pointer"
                            >
                              {showLoginPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={signingIn}
                          className="w-full min-h-[44px] px-5 py-2.5 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                        >
                          <KeyRound className="w-4 h-4 text-amber-200" />
                          {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                        </button>
                      </form>
                    )
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        ใช้บัญชี Google ของเจ้าหน้าที่โรงพยาบาลเพื่อยืนยันตัวตนและเข้าถึงระบบจองวันลาหรือส่งข้อเสนอแนะ ITA
                      </p>
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => handleGoogleSignIn()}
                        className="w-full min-h-[44px] px-5 py-2.5 lux-btn-royal lux-gloss-sheen text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <LogIn className="w-4 h-4 text-amber-200" />
                        {signingIn ? 'กำลังเชื่อมต่อบัญชี Google...' : 'ดำเนินการต่อด้วย Google'}
                      </button>
                    </div>
                  )}

                  <div className="pt-3 border-t border-violet-100 text-center">
                    <button
                      type="button"
                      onClick={() => openRegistrationModal(redirectToLeaveOnSignIn)}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-violet-900 hover:underline cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      ยังไม่มีบัญชีสมาชิก? สมัครสมาชิก (กรอกแบบฟอร์มการรับสมัคร)
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Self-Service Member Registration Form Modal */}
        <MemberRegistrationModal
          open={registrationModalOpen}
          onClose={() => setRegistrationModalOpen(false)}
          pendingGoogleUser={pendingGoogleRegistrationUser}
          orgOptions={orgOptions}
          onConnectGoogleForRegistration={handleConnectGoogleForRegistration}
          onCancelGoogleOnboarding={handleCancelGoogleOnboarding}
          onRegistrationSuccess={handleRegistrationSuccess}
          onSwitchToSignIn={() => openSignInModal(redirectToLeaveOnSignIn, 'credentials')}
        />

        {/* In-App Firebase Password Reset Action Modal (handles ?mode=resetPassword&oobCode=... and expired link recovery) */}
        <AnimatePresence>
          {actionResetModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#0d051f]/75 backdrop-blur-md flex items-center justify-center p-4 no-print"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: VIEW_EASE }}
                className="w-full max-w-md lux-glass-card lux-champagne-frame rounded-3xl overflow-hidden"
              >
                <div className="px-6 py-5 lux-obsidian-stage lux-gloss-sheen text-white flex items-center justify-between gap-3 border-b border-amber-300/25">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-5 h-5 text-amber-200 lux-diamond-glint" />
                    <div>
                      <h2 className="text-base font-bold">ตั้งรหัสผ่านใหม่</h2>
                      <p className="text-[11px] text-violet-200">
                        {actionResetEmail || 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionResetModalOpen(false)}
                    className="p-1.5 text-amber-100 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                    aria-label="ปิดหน้าต่างตั้งรหัสผ่านใหม่"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  {actionResetChecking ? (
                    <div className="py-6 text-center space-y-2 text-xs text-slate-600">
                      <div className="w-7 h-7 border-2 border-violet-900 border-t-transparent rounded-full animate-spin mx-auto" />
                      <p>กำลังตรวจสอบความถูกต้องของลิงก์รีเซ็ตรหัสผ่าน...</p>
                    </div>
                  ) : actionResetError && !actionResetEmail ? (
                    <div className="space-y-4">
                      <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800 leading-relaxed space-y-1.5">
                        <p className="font-bold">ลิงก์ตั้งรหัสผ่านหมดอายุหรือถูกใช้งานไปแล้ว</p>
                        <p>{actionResetError}</p>
                      </div>
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActionResetModalOpen(false);
                            setLoginTab('credentials');
                            setResetFeedback(null);
                            setShowResetForm(true);
                            setSignInModalOpen(true);
                          }}
                          className="w-full min-h-[44px] px-4 py-2.5 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-sm font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 cursor-pointer"
                        >
                          ขอลิงก์ตั้งรหัสผ่านใหม่ทันที
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionResetModalOpen(false);
                            handleGoogleSignIn(true);
                          }}
                          className="w-full min-h-[44px] px-4 py-2.5 border border-violet-200 bg-violet-50 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer"
                        >
                          เข้าสู่ระบบด้วยบัญชี Google แทน
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleCompleteActionPasswordReset} className="space-y-4">
                      {actionResetError && (
                        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                          {actionResetError}
                        </p>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={actionNewPassword}
                          onChange={(e) => setActionNewPassword(e.target.value)}
                          placeholder="กรอกรหัสผ่านใหม่"
                          className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          ยืนยันรหัสผ่านใหม่
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={actionConfirmPassword}
                          onChange={(e) => setActionConfirmPassword(e.target.value)}
                          placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                          className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={actionResetSaving}
                        className="w-full min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-sm font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 disabled:opacity-60 cursor-pointer"
                      >
                        {actionResetSaving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
                      </button>
                    </form>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pre-Entry PR Welcome Popup Modal */}
        <WelcomePrPopupModal
          open={welcomePopupOpen}
          config={welcomePopupConfig}
          dismissedToday={welcomeDismissedToday}
          onToggleDismissToday={handleToggleWelcomeDismissToday}
          onClose={() => setWelcomePopupOpen(false)}
          onAction={handleWelcomePopupAction}
        />

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
