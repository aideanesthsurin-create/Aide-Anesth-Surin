import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellRing,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  KeyRound,
  Megaphone,
  MessageSquareMore,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { LeaveCsvImportModal } from './LeaveCsvImportModal';
import { MonthlyMatrixReport } from './MonthlyMatrixReport';
import { OfficialLeavePrintModal } from './OfficialLeavePrintModal';
import { OrgOptionsManagerPanel } from './OrgOptionsManagerPanel';
import { PositionSelectField } from './PositionSelectField';
import { ResilientImage } from './ResilientImage';
import { StaffAvatar } from './StaffAvatar';
import { StaffCsvImportModal } from './StaffCsvImportModal';
import { WelcomePopupStudio } from './WelcomePopupStudio';
import { auth } from '../lib/firebase';
import { exportLeaveCsvTemplate } from '../lib/leaveCsv';
import { exportStaffCsvTemplate } from '../lib/staffCsv';
import {
  calculateMixedDaysForEntries,
  DEFAULT_THAI_HOLIDAYS,
} from '../data/thaiHolidays';
import {
  adminCreateLeaveRequest,
  adminCreateStaffMember,
  adminDeleteItaFeedback,
  adminDeleteLeaveRequest,
  adminDeleteNotificationLog,
  adminDeleteStaffMember,
  adminGetStaffContact,
  adminProvisionCredentialsForExistingStaff,
  adminSyncDailyLeaveCounts,
  adminUpdateAnnouncement,
  adminUpdateLeaveRequest,
  adminUpdateStaffMemberAndContact,
  broadcastNewsNotification,
  createActivityAlbum,
  createShiftAssignment,
  deleteActivityAlbum,
  deleteShiftAssignment,
  dispatchPreLeaveReminders,
  enumerateDateSpan,
  publishAnnouncement,
  removeAnnouncement,
  replyItaFeedback,
  reviewMemberRegistration,
  reviewShiftSwapRequest,
  runFiscalYearEndRollover,
  saveBookingDeadlines,
  saveCustomHolidays,
  saveStaffingRules,
  syncLoginRosterFromUsers,
  updateActivityAlbum,
  uploadPublicMediaImage,
} from '../lib/leaveService';
import {
  ACTIVITY_CATEGORY_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  DAILY_LEAVE_HARD_CAP,
  DAY_PORTION_LABELS,
  DEFAULT_BOOKING_DEADLINES,
  DEFAULT_ORG_OPTIONS_CONFIG,
  DEFAULT_WELCOME_POPUP_CONFIG,
  formatRequestDateSummary,
  formatRequestLeaveTypeSummary,
  formatThaiMonthYear,
  formatThaiShortDate,
  getAnnualCarryOverCap,
  getDefaultLeaveQuotasForEmployment,
  getMonthDeadlineStatus,
  getRequestDayDecisionSummary,
  getRequestUniqueLeaveTypes,
  hasMixedDayReasons,
  hasMixedLeaveTypes,
  isNonConsecutiveDates,
  ITA_CATEGORY_LABELS,
  ITA_STATUS_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  LEAVE_TYPE_SHORT_CODES,
  MAX_ALBUM_GALLERY_PHOTOS,
  MAX_MULTI_BOOKING_DATES,
  normalizeSelectedDates,
  REGISTRATION_STATUS_LABELS,
  resolveActiveRequestDates,
  resolveDayEntries,
  resolveDayLeaveType,
  resolveDayStatus,
  resolveDepartmentGroupLabel,
  resolveEmploymentTypeLabel,
  resolveRequestDates,
  ROLE_LABELS,
  SCHEMA_LIMITS,
  SHIFT_TYPE_LABELS,
  SWAP_SUPERVISOR_STATUS_LABELS,
  SWAP_TARGET_STATUS_LABELS,
  type ActivityAlbumItem,
  type ActivityCategory,
  type Announcement,
  type AnnouncementCategory,
  type AuditLogEntry,
  type BookingDeadlineCutoffBoundary,
  type BookingDeadlineOverride,
  type BookingDeadlineOverrideMode,
  type BookingDeadlinesConfig,
  type DailyLeaveCount,
  type DayPortion,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type HolidayItem,
  type ItaFeedbackItem,
  type ItaFeedbackStatus,
  type LeaveDayDetail,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type MemberRegistrationApplication,
  type NotificationLog,
  type ShiftAssignment,
  type ShiftSwapRequest,
  type ShiftType,
  type StaffingGuardrailConfig,
  type UserProfile,
  type UserRole,
  type WelcomePopupConfig,
} from '../types/anesthesiology';

interface AdminBackofficeViewProps {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  allRequests: LeaveRequest[];
  allAnnouncements: Announcement[];
  allAlbums: ActivityAlbumItem[];
  notificationLogs: NotificationLog[];
  staffingRules: StaffingGuardrailConfig;
  customHolidays: HolidayItem[];
  dailyLeaveCounts: DailyLeaveCount[];
  allShifts: ShiftAssignment[];
  allShiftSwaps: ShiftSwapRequest[];
  auditLogs: AuditLogEntry[];
  allItaFeedbacks: ItaFeedbackItem[];
  bookingDeadlines?: BookingDeadlinesConfig;
  memberRegistrations?: MemberRegistrationApplication[];
  welcomePopupConfig?: WelcomePopupConfig;
  popupEditorSignal?: number;
  orgOptions?: DepartmentOrgOptionsConfig;
}

type AdminTab =
  | 'users'
  | 'requests'
  | 'shifts'
  | 'matrix'
  | 'announcements'
  | 'albums'
  | 'policies'
  | 'logs'
  | 'governance';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function getTodayIso(): string {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
}

function getTomorrowIso(): string {
  const now = new Date();
  now.setDate(now.getDate() + 1);
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
}

export function AdminBackofficeView({
  currentUser,
  allUsers,
  allRequests,
  allAnnouncements,
  allAlbums,
  notificationLogs,
  staffingRules,
  customHolidays,
  dailyLeaveCounts,
  allShifts,
  allShiftSwaps,
  auditLogs,
  allItaFeedbacks,
  bookingDeadlines = DEFAULT_BOOKING_DEADLINES,
  memberRegistrations = [],
  welcomePopupConfig = DEFAULT_WELCOME_POPUP_CONFIG,
  popupEditorSignal = 0,
  orgOptions = DEFAULT_ORG_OPTIONS_CONFIG,
}: AdminBackofficeViewProps) {
  const todayIso = getTodayIso();
  const tomorrowIso = getTomorrowIso();
  const [adminTab, setAdminTab] = useState<AdminTab>('users');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (popupEditorSignal > 0) {
      setAdminTab('announcements');
    }
  }, [popupEditorSignal]);

  // Member registration review states
  const [regNoteById, setRegNoteById] = useState<Record<string, string>>({});
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);

  // Staff CRUD states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [showCreateStaff, setShowCreateStaff] = useState(false);
  const [showOrgOptionsModal, setShowOrgOptionsModal] = useState(false);
  const [syncingLoginRoster, setSyncingLoginRoster] = useState(false);
  const [showProvisionCredentialsModal, setShowProvisionCredentialsModal] = useState(false);
  const [bulkDefaultPassword, setBulkDefaultPassword] = useState('Surin@1234');
  const [provisioningCredentials, setProvisioningCredentials] = useState(false);
  const [provisionProgress, setProvisionProgress] = useState<{
    current: number;
    total: number;
    displayName: string;
  } | null>(null);
  const [provisionResult, setProvisionResult] = useState<{
    provisionedCount: number;
    failedCount: number;
    credentials: Array<{ displayName: string; username: string; uid: string }>;
    errors: string[];
  } | null>(null);
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [showLeaveCsvImportModal, setShowLeaveCsvImportModal] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [newStaffForm, setNewStaffForm] = useState({
    customUid: '',
    username: '',
    password: '',
    displayName: '',
    position: 'พยาบาลวิสัญญีปฏิบัติการ',
    departmentGroup: 'nurse_anesthetist' as DepartmentGroup,
    employmentType: 'civil_servant' as EmploymentType,
    role: 'staff' as UserRole,
    serviceTenureYears: 5,
    annualQuota: 10,
    annualCarryOver: 5,
    annualUsed: 0,
    sickQuota: 60,
    sickUsed: 0,
    personalQuota: 45,
    personalUsed: 0,
    email: '',
    phone: '',
    lineUserId: '',
  });

  const [editingStaff, setEditingStaff] = useState<UserProfile | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);
  const [savingStaffEdit, setSavingStaffEdit] = useState(false);
  const [editStaffForm, setEditStaffForm] = useState({
    displayName: '',
    position: '',
    departmentGroup: 'nurse_anesthetist' as DepartmentGroup,
    employmentType: 'civil_servant' as EmploymentType,
    role: 'staff' as UserRole,
    serviceTenureYears: 5,
    annualQuota: 10,
    annualCarryOver: 0,
    annualUsed: 0,
    sickQuota: 60,
    sickUsed: 0,
    personalQuota: 45,
    personalUsed: 0,
    trainingUsed: 0,
    maternityUsed: 0,
    ordinationUsed: 0,
    email: '',
    phone: '',
    lineUserId: '',
    emailNotifyEnabled: true,
    lineNotifyEnabled: true,
  });
  const [deletingStaff, setDeletingStaff] = useState<UserProfile | null>(null);
  const [processingDeleteStaff, setProcessingDeleteStaff] = useState(false);

  // Leave Request CRUD states
  const [reqSearch, setReqSearch] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState<'all' | LeaveStatus>('all');
  const [printingRequest, setPrintingRequest] = useState<LeaveRequest | null>(null);
  const [showCreateRequest, setShowCreateRequest] = useState(false);
  const [creatingReq, setCreatingReq] = useState(false);
  const [newReqForm, setNewReqForm] = useState({
    applicantUid: allUsers[0]?.uid || '',
    leaveType: 'annual' as LeaveType,
    dateMode: 'multi' as 'multi' | 'range',
    selectedDates: [todayIso] as string[],
    draftDate: todayIso,
    startDate: todayIso,
    endDate: todayIso,
    totalDays: 1,
    dayPortion: 'full' as DayPortion,
    reason: '',
    dayOverrides: {} as Record<string, { leaveType?: LeaveType; reason?: string }>,
    substituteName: '',
    contactDuringLeave: '',
    status: 'approved' as LeaveStatus,
    supervisorNote: 'บันทึกโดยผู้ดูแลระบบ',
  });

  const [editingRequest, setEditingRequest] = useState<LeaveRequest | null>(null);
  const [savingReqEdit, setSavingReqEdit] = useState(false);
  const [editReqForm, setEditReqForm] = useState({
    leaveType: 'annual' as LeaveType,
    dateMode: 'range' as 'multi' | 'range',
    selectedDates: [todayIso] as string[],
    draftDate: todayIso,
    startDate: todayIso,
    endDate: todayIso,
    totalDays: 1,
    dayPortion: 'full' as DayPortion,
    reason: '',
    dayOverrides: {} as Record<
      string,
      { leaveType?: LeaveType; reason?: string; status?: 'pending' | 'approved' | 'rejected' }
    >,
    substituteName: '',
    status: 'pending' as LeaveStatus,
    supervisorNote: '',
  });
  const [deletingRequest, setDeletingRequest] = useState<LeaveRequest | null>(null);
  const [processingDeleteReq, setProcessingDeleteReq] = useState(false);

  // Announcement CRUD states
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [savingAnn, setSavingAnn] = useState(false);
  const [uploadingAnnImg, setUploadingAnnImg] = useState(false);
  const [broadcastingAnnId, setBroadcastingAnnId] = useState<string | null>(null);
  const [annForm, setAnnForm] = useState({
    title: '',
    category: 'circular' as AnnouncementCategory,
    summary: '',
    imageUrl: '',
    publishedDate: todayIso,
    isPinned: true,
    isPublished: true,
  });

  // Activity Album CRUD states
  const [showAlbumModal, setShowAlbumModal] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<ActivityAlbumItem | null>(null);
  const [savingAlbum, setSavingAlbum] = useState(false);
  const [uploadingAlbumImg, setUploadingAlbumImg] = useState(false);
  const [albumForm, setAlbumForm] = useState({
    title: '',
    category: 'conference' as ActivityCategory,
    eventDate: todayIso,
    description: '',
    imageUrl: '',
    galleryImages: [] as string[],
    photographer: '',
    isPinned: false,
    isPublished: true,
  });

  // Policies & Holidays & Daily Sync & Fiscal Rollover states
  const [ruleAnes, setRuleAnes] = useState(staffingRules.maxAnesthesiologist);
  const [ruleNurse, setRuleNurse] = useState(staffingRules.maxNurseAnesthetist);
  const [ruleSupport, setRuleSupport] = useState(staffingRules.maxSupportStaff);
  const [savingRules, setSavingRules] = useState(false);
  const [holidayDate, setHolidayDate] = useState(todayIso);
  const [holidayName, setHolidayName] = useState('');
  const [editingHolidayDate, setEditingHolidayDate] = useState<string | null>(null);
  const [savingHolidays, setSavingHolidays] = useState(false);
  const [syncingCounts, setSyncingCounts] = useState(false);
  const [rolloverCap, setRolloverCap] = useState(20);
  const [useSeniorityCap, setUseSeniorityCap] = useState(true);
  const [confirmRollover, setConfirmRollover] = useState(false);
  const [runningRollover, setRunningRollover] = useState(false);

  // Booking Deadlines states
  const defaultNextMonthYm = useMemo(() => {
    const nowD = new Date();
    const nextD = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 1);
    return `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [deadlineEnabled, setDeadlineEnabled] = useState(bookingDeadlines.enabled);
  const [defaultCutoffDay, setDefaultCutoffDay] = useState(bookingDeadlines.defaultCutoffDay);
  const [cutoffBoundary, setCutoffBoundary] = useState<BookingDeadlineCutoffBoundary>(
    bookingDeadlines.cutoffBoundary
  );
  const [exemptLeaveTypes, setExemptLeaveTypes] = useState<LeaveType[]>(
    bookingDeadlines.exemptLeaveTypes
  );
  const [monthlyOverrides, setMonthlyOverrides] = useState<BookingDeadlineOverride[]>(
    bookingDeadlines.monthlyOverrides
  );
  const [savingDeadlines, setSavingDeadlines] = useState(false);
  const [ovMonth, setOvMonth] = useState(defaultNextMonthYm);
  const [ovMode, setOvMode] = useState<BookingDeadlineOverrideMode>('custom');
  const [ovDate, setOvDate] = useState(todayIso);
  const [ovTime, setOvTime] = useState('23:59');
  const [ovNote, setOvNote] = useState('');

  // Shifts & Swaps states
  const [shiftStaffUid, setShiftStaffUid] = useState(allUsers[0]?.uid || '');
  const [shiftDate, setShiftDate] = useState(todayIso);
  const [shiftType, setShiftType] = useState<ShiftType>('morning');
  const [shiftLocation, setShiftLocation] = useState('ห้องผ่าตัดหลัก (OR)');
  const [creatingShift, setCreatingShift] = useState(false);
  const [swapTargetUidBySwapId, setSwapTargetUidBySwapId] = useState<Record<string, string>>({});
  const [reviewingSwapId, setReviewingSwapId] = useState<string | null>(null);

  // Pre-leave reminder & Governance (Audit / ITA) states
  const [reminderTargetDate, setReminderTargetDate] = useState(tomorrowIso);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [itaReplyById, setItaReplyById] = useState<Record<string, string>>({});
  const [itaStatusById, setItaStatusById] = useState<Record<string, ItaFeedbackStatus>>({});
  const [savingItaId, setSavingItaId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    setRuleAnes(staffingRules.maxAnesthesiologist);
    setRuleNurse(staffingRules.maxNurseAnesthetist);
    setRuleSupport(staffingRules.maxSupportStaff);
  }, [staffingRules]);

  useEffect(() => {
    setDeadlineEnabled(bookingDeadlines.enabled);
    setDefaultCutoffDay(bookingDeadlines.defaultCutoffDay);
    setCutoffBoundary(bookingDeadlines.cutoffBoundary);
    setExemptLeaveTypes(bookingDeadlines.exemptLeaveTypes);
    setMonthlyOverrides(bookingDeadlines.monthlyOverrides);
  }, [bookingDeadlines]);

  useEffect(() => {
    if (!newReqForm.applicantUid && allUsers.length > 0) {
      setNewReqForm((prev) => ({ ...prev, applicantUid: allUsers[0].uid }));
    }
    if (!shiftStaffUid && allUsers.length > 0) {
      setShiftStaffUid(allUsers[0].uid);
    }
  }, [allUsers, newReqForm.applicantUid, shiftStaffUid]);

  const mergedHolidays = useMemo(
    () => [...DEFAULT_THAI_HOLIDAYS, ...customHolidays],
    [customHolidays]
  );

  const userPhotoByUid = useMemo(
    () => new Map(allUsers.map((u) => [u.uid, u.photoUrl])),
    [allUsers]
  );

  const dailyCountMap = useMemo(() => {
    const map = new Map<string, number>();
    dailyLeaveCounts.forEach((d) => map.set(d.date, d.count));
    return map;
  }, [dailyLeaveCounts]);

  const staffPendingCredentials = useMemo(
    () => allUsers.filter((u) => u.uid.startsWith('staff_') && !u.username),
    [allUsers]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [allUsers, userSearch, userRoleFilter]);

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return allRequests.filter((r) => {
      if (reqStatusFilter !== 'all' && r.status !== reqStatusFilter) return false;
      if (!q) return true;
      return (
        r.applicantName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        (r.dayDetails || []).some((d) => d.reason.toLowerCase().includes(q)) ||
        r.startDate.includes(q) ||
        resolveRequestDates(r, 90).some((d) => d.includes(q)) ||
        r.requestId.toLowerCase().includes(q)
      );
    });
  }, [allRequests, reqSearch, reqStatusFilter]);

  const activeDailyCountsSorted = useMemo(
    () =>
      dailyLeaveCounts
        .filter((d) => d.count > 0)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [dailyLeaveCounts]
  );

  const fullCapacityDaysCount = useMemo(
    () => dailyLeaveCounts.filter((d) => d.count >= DAILY_LEAVE_HARD_CAP).length,
    [dailyLeaveCounts]
  );

  // Handlers: Staff CRUD
  async function handleCreateStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newStaffForm.displayName.trim()) return;
    setCreatingStaff(true);
    setFeedback(null);
    try {
      await adminCreateStaffMember({
        allUsers,
        ...newStaffForm,
      });
      setFeedback({
        type: 'ok',
        text: `เพิ่มข้อมูลบุคลากร "${newStaffForm.displayName}" สำเร็จ`,
      });
      setShowCreateStaff(false);
      setNewStaffForm({
        customUid: '',
        username: '',
        password: '',
        displayName: '',
        position: 'พยาบาลวิสัญญีปฏิบัติการ',
        departmentGroup: 'nurse_anesthetist',
        employmentType: 'civil_servant',
        role: 'staff',
        serviceTenureYears: 5,
        annualQuota: 10,
        annualCarryOver: 5,
        annualUsed: 0,
        sickQuota: 60,
        sickUsed: 0,
        personalQuota: 45,
        personalUsed: 0,
        email: '',
        phone: '',
        lineUserId: '',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชีบุคลากรได้',
      });
    } finally {
      setCreatingStaff(false);
    }
  }

  async function openEditStaff(user: UserProfile) {
    setEditingStaff(user);
    setEditStaffForm({
      displayName: user.displayName,
      position: user.position,
      departmentGroup: user.departmentGroup,
      employmentType: user.employmentType,
      role: user.role,
      serviceTenureYears: user.serviceTenureYears ?? 5,
      annualQuota: user.annualQuota,
      annualCarryOver: user.annualCarryOver,
      annualUsed: user.annualUsed,
      sickQuota: user.sickQuota,
      sickUsed: user.sickUsed,
      personalQuota: user.personalQuota,
      personalUsed: user.personalUsed,
      trainingUsed: user.trainingUsed ?? 0,
      maternityUsed: user.maternityUsed ?? 0,
      ordinationUsed: user.ordinationUsed ?? 0,
      email: '',
      phone: '',
      lineUserId: '',
      emailNotifyEnabled: true,
      lineNotifyEnabled: true,
    });
    setLoadingContact(true);
    try {
      const contact = await adminGetStaffContact(user.uid);
      if (contact) {
        setEditStaffForm((prev) => ({
          ...prev,
          email: contact.email || '',
          phone: contact.phone || '',
          lineUserId: contact.lineUserId || '',
          emailNotifyEnabled: Boolean(contact.emailNotifyEnabled),
          lineNotifyEnabled: Boolean(contact.lineNotifyEnabled),
        }));
      }
    } catch {
      // Non-fatal fallback if contact doc does not exist yet
    } finally {
      setLoadingContact(false);
    }
  }

  async function handleUpdateStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff) return;
    setSavingStaffEdit(true);
    setFeedback(null);
    try {
      await adminUpdateStaffMemberAndContact({
        targetUser: editingStaff,
        allUsers,
        profileUpdates: {
          displayName: editStaffForm.displayName,
          position: editStaffForm.position,
          departmentGroup: editStaffForm.departmentGroup,
          employmentType: editStaffForm.employmentType,
          role: editStaffForm.role,
          serviceTenureYears: editStaffForm.serviceTenureYears,
          annualQuota: editStaffForm.annualQuota,
          annualCarryOver: editStaffForm.annualCarryOver,
          annualUsed: editStaffForm.annualUsed,
          sickQuota: editStaffForm.sickQuota,
          sickUsed: editStaffForm.sickUsed,
          personalQuota: editStaffForm.personalQuota,
          personalUsed: editStaffForm.personalUsed,
          trainingUsed: editStaffForm.trainingUsed,
          maternityUsed: editStaffForm.maternityUsed,
          ordinationUsed: editStaffForm.ordinationUsed,
        },
        contactUpdates: {
          email: editStaffForm.email,
          phone: editStaffForm.phone,
          lineUserId: editStaffForm.lineUserId,
          emailNotifyEnabled: editStaffForm.emailNotifyEnabled,
          lineNotifyEnabled: editStaffForm.lineNotifyEnabled,
        },
      });
      setFeedback({
        type: 'ok',
        text: `อัปเดตข้อมูลและสิทธิ์ของ "${editStaffForm.displayName}" สำเร็จ`,
      });
      setEditingStaff(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถแก้ไขข้อมูลบุคลากรได้',
      });
    } finally {
      setSavingStaffEdit(false);
    }
  }

  async function confirmDeleteStaff() {
    if (!deletingStaff) return;
    setProcessingDeleteStaff(true);
    setFeedback(null);
    try {
      await adminDeleteStaffMember(deletingStaff.uid, deletingStaff.username);
      setFeedback({
        type: 'ok',
        text: `ลบบัญชีบุคลากร "${deletingStaff.displayName}" ออกจากระบบแล้ว`,
      });
      setDeletingStaff(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบบัญชีบุคลากรได้',
      });
    } finally {
      setProcessingDeleteStaff(false);
    }
  }

  // Handlers: Leave Request CRUD
  const newReqResolvedDates = useMemo(() => {
    if (newReqForm.dateMode === 'multi') {
      return normalizeSelectedDates(newReqForm.selectedDates, MAX_MULTI_BOOKING_DATES);
    }
    return enumerateDateSpan(newReqForm.startDate, newReqForm.endDate, 90);
  }, [newReqForm.dateMode, newReqForm.selectedDates, newReqForm.startDate, newReqForm.endDate]);

  const editReqResolvedDates = useMemo(() => {
    if (editReqForm.dateMode === 'multi') {
      return normalizeSelectedDates(editReqForm.selectedDates, MAX_MULTI_BOOKING_DATES);
    }
    return enumerateDateSpan(editReqForm.startDate, editReqForm.endDate, 90);
  }, [editReqForm.dateMode, editReqForm.selectedDates, editReqForm.startDate, editReqForm.endDate]);

  const newReqBlockedDates = useMemo(() => {
    if (newReqForm.status !== 'pending' && newReqForm.status !== 'approved') return [];
    return newReqResolvedDates.filter(
      (d) => (dailyCountMap.get(d) || 0) >= DAILY_LEAVE_HARD_CAP
    );
  }, [newReqResolvedDates, newReqForm.status, dailyCountMap]);

  function computeAdminFormDays(
    dates: string[],
    defaultLt: LeaveType,
    portion: DayPortion,
    overrides: Record<string, { leaveType?: LeaveType; reason?: string }> = {}
  ): number {
    if (dates.length === 0) return 0;
    if (dates.length === 1 && portion !== 'full') return 0.5;
    const entries = dates.map((d) => ({
      date: d,
      leaveType: overrides[d]?.leaveType || defaultLt,
    }));
    const bd = calculateMixedDaysForEntries(entries, mergedHolidays, false, portion);
    return Math.max(0.5, bd.workingDays || dates.length);
  }

  function buildAdminDayDetails(
    dates: string[],
    defaultLt: LeaveType,
    defaultReason: string,
    overrides: Record<
      string,
      { leaveType?: LeaveType; reason?: string; status?: 'pending' | 'approved' | 'rejected' }
    >
  ): LeaveDayDetail[] | undefined {
    const entries: LeaveDayDetail[] = dates.map((d) => {
      const ov = overrides[d];
      const lt = ov?.leaveType || defaultLt;
      const rsn =
        ov?.reason !== undefined && ov.reason.trim()
          ? ov.reason.trim()
          : defaultReason.trim() || LEAVE_TYPE_SHORT_CODES[lt]?.shortLabel || 'ลาราชการ';
      return {
        date: d,
        leaveType: lt,
        reason: rsn,
        ...(ov?.status ? { status: ov.status } : {}),
      };
    });
    const hasCustom = Object.values(overrides).some(
      (ov) =>
        ov.leaveType !== undefined ||
        (ov.reason !== undefined && ov.reason.trim().length > 0) ||
        ov.status !== undefined
    );
    const hasMixed = new Set(entries.map((e) => e.leaveType)).size > 1;
    return hasCustom || hasMixed ? entries : undefined;
  }

  async function handleCreateRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    const applicant = allUsers.find((u) => u.uid === newReqForm.applicantUid);
    if (!applicant) {
      setFeedback({ type: 'err', text: 'กรุณาเลือกเจ้าหน้าที่ผู้ลา' });
      return;
    }
    if (newReqResolvedDates.length === 0) {
      setFeedback({ type: 'err', text: 'กรุณาเลือกวันที่อย่างน้อย 1 วัน' });
      return;
    }
    const dayDetails = buildAdminDayDetails(
      newReqResolvedDates,
      newReqForm.leaveType,
      newReqForm.reason || 'ลาราชการ (บันทึกโดยแอดมิน)',
      newReqForm.dayOverrides
    );
    const primaryType = dayDetails?.[0]?.leaveType || newReqForm.leaveType;
    setCreatingReq(true);
    setFeedback(null);
    try {
      await adminCreateLeaveRequest({
        applicant,
        adminUser: currentUser,
        leaveType: primaryType,
        startDate: newReqResolvedDates[0],
        endDate: newReqResolvedDates[newReqResolvedDates.length - 1],
        selectedDates: newReqResolvedDates,
        dayDetails,
        totalDays: newReqForm.totalDays,
        dayPortion: newReqResolvedDates.length === 1 ? newReqForm.dayPortion : 'full',
        reason:
          newReqForm.reason.trim() ||
          dayDetails?.map((d) => `${formatThaiShortDate(d.date)}: ${d.reason}`).join(' | ') ||
          'ลาราชการ (บันทึกโดยแอดมิน)',
        substituteName: newReqForm.substituteName,
        contactDuringLeave: newReqForm.contactDuringLeave,
        status: newReqForm.status,
        supervisorNote: newReqForm.supervisorNote,
      });
      setFeedback({
        type: 'ok',
        text: `สร้างรายการวันลาให้ "${applicant.displayName}" เรียบร้อยแล้ว`,
      });
      setNewReqForm((prev) => ({ ...prev, reason: '', dayOverrides: {} }));
      setShowCreateRequest(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างคำขอลาได้',
      });
    } finally {
      setCreatingReq(false);
    }
  }

  function openEditRequest(req: LeaveRequest) {
    const resolved = resolveRequestDates(req, 90);
    const nonConsec = isNonConsecutiveDates(resolved);
    const initialOverrides: Record<
      string,
      { leaveType?: LeaveType; reason?: string; status?: 'pending' | 'approved' | 'rejected' }
    > = {};
    if (Array.isArray(req.dayDetails)) {
      req.dayDetails.forEach((d) => {
        initialOverrides[d.date] = {
          leaveType: d.leaveType,
          reason: d.reason,
          ...(d.status ? { status: d.status } : {}),
        };
      });
    }
    setEditingRequest(req);
    setEditReqForm({
      leaveType: req.leaveType,
      dateMode: nonConsec ? 'multi' : 'range',
      selectedDates: resolved,
      draftDate: resolved[0] || req.startDate,
      startDate: req.startDate,
      endDate: req.endDate,
      totalDays: req.totalDays,
      dayPortion: req.dayPortion || 'full',
      reason: req.reason,
      dayOverrides: initialOverrides,
      substituteName: req.substituteName || '',
      status: req.status,
      supervisorNote: req.supervisorNote || '',
    });
  }

  async function handleUpdateRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRequest) return;
    const resolvedDates = editReqResolvedDates;
    if (resolvedDates.length === 0) {
      setFeedback({ type: 'err', text: 'กรุณาเลือกวันที่อย่างน้อย 1 วัน' });
      return;
    }
    const dayDetails = buildAdminDayDetails(
      resolvedDates,
      editReqForm.leaveType,
      editReqForm.reason || 'ลาราชการ',
      editReqForm.dayOverrides
    );
    const primaryType = dayDetails?.[0]?.leaveType || editReqForm.leaveType;
    setSavingReqEdit(true);
    setFeedback(null);
    try {
      await adminUpdateLeaveRequest({
        existingRequest: editingRequest,
        adminUser: currentUser,
        updates: {
          leaveType: primaryType,
          startDate: resolvedDates[0],
          endDate: resolvedDates[resolvedDates.length - 1],
          selectedDates: resolvedDates,
          dayDetails,
          totalDays: editReqForm.totalDays,
          dayPortion: resolvedDates.length === 1 ? editReqForm.dayPortion : 'full',
          reason:
            editReqForm.reason.trim() ||
            dayDetails?.map((d) => `${formatThaiShortDate(d.date)}: ${d.reason}`).join(' | ') ||
            'ลาราชการ',
          substituteName: editReqForm.substituteName,
          status: editReqForm.status,
          supervisorNote: editReqForm.supervisorNote,
        },
      });
      setFeedback({
        type: 'ok',
        text: `แก้ไขคำขอลาของ "${editingRequest.applicantName}" และปรับปรุงยอดวันลาเรียบร้อยแล้ว`,
      });
      setEditingRequest(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถแก้ไขคำขอลาได้',
      });
    } finally {
      setSavingReqEdit(false);
    }
  }

  async function confirmDeleteRequest() {
    if (!deletingRequest) return;
    setProcessingDeleteReq(true);
    setFeedback(null);
    try {
      await adminDeleteLeaveRequest(deletingRequest);
      setFeedback({
        type: 'ok',
        text: `ลบคำขอลาของ "${deletingRequest.applicantName}" และคืนโควต้าวันลาแล้ว`,
      });
      setDeletingRequest(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบคำขอลาได้',
      });
    } finally {
      setProcessingDeleteReq(false);
    }
  }

  // Handlers: Announcement CRUD
  function openCreateAnn() {
    setEditingAnn(null);
    setAnnForm({
      title: '',
      category: 'circular',
      summary: '',
      imageUrl: '',
      publishedDate: todayIso,
      isPinned: true,
      isPublished: true,
    });
    setShowAnnModal(true);
  }

  function openEditAnn(ann: Announcement) {
    setEditingAnn(ann);
    setAnnForm({
      title: ann.title,
      category: ann.category,
      summary: ann.summary,
      imageUrl: ann.imageUrl || '',
      publishedDate: ann.publishedDate,
      isPinned: ann.isPinned,
      isPublished: ann.isPublished,
    });
    setShowAnnModal(true);
  }

  async function handleAdminAnnImgUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAnnImg(true);
    try {
      const res = await uploadPublicMediaImage(file);
      setAnnForm((p) => ({ ...p, imageUrl: res.url }));
      setFeedback({ type: 'ok', text: `อัปโหลดภาพปก "${res.name}" สำเร็จ` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      });
    } finally {
      setUploadingAnnImg(false);
      e.target.value = '';
    }
  }

  async function handleSaveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annForm.title.trim() || !annForm.summary.trim()) return;
    setSavingAnn(true);
    setFeedback(null);
    try {
      if (editingAnn) {
        await adminUpdateAnnouncement(editingAnn, annForm);
        setFeedback({ type: 'ok', text: `อัปเดตประกาศ "${annForm.title}" เรียบร้อยแล้ว` });
      } else {
        await publishAnnouncement({
          author: currentUser,
          ...annForm,
        });
        setFeedback({ type: 'ok', text: `เพิ่มประกาศ "${annForm.title}" เรียบร้อยแล้ว` });
      }
      setShowAnnModal(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกประกาศได้',
      });
    } finally {
      setSavingAnn(false);
    }
  }

  async function handleDeleteAnnouncement(ann: Announcement) {
    setFeedback(null);
    try {
      await removeAnnouncement(ann.announcementId);
      setFeedback({ type: 'ok', text: `ลบประกาศ "${ann.title}" แล้ว` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบประกาศได้',
      });
    }
  }

  async function handleAdminBroadcastAnnouncement(ann: Announcement) {
    setBroadcastingAnnId(ann.announcementId);
    setFeedback(null);
    try {
      const res = await broadcastNewsNotification({
        title: ann.title,
        category: ann.category,
        summary: ann.summary,
        publishedDate: ann.publishedDate,
        senderName: currentUser.displayName,
      });
      setFeedback({ type: 'ok', text: `ส่งแจ้งเตือนข่าวสาร "${ann.title}" แล้ว — ${res.detail}` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนข่าวสารได้',
      });
    } finally {
      setBroadcastingAnnId(null);
    }
  }

  // Handlers: Activity Album CRUD
  function openCreateAlbum() {
    setEditingAlbum(null);
    setAlbumForm({
      title: '',
      category: 'conference',
      eventDate: todayIso,
      description: '',
      imageUrl: '',
      galleryImages: [],
      photographer: currentUser.displayName,
      isPinned: false,
      isPublished: true,
    });
    setShowAlbumModal(true);
  }

  function openEditAlbum(album: ActivityAlbumItem) {
    setEditingAlbum(album);
    const mergedGallery = Array.from(
      new Set([album.imageUrl, ...(album.galleryImages || [])].filter(Boolean))
    );
    setAlbumForm({
      title: album.title,
      category: album.category,
      eventDate: album.eventDate,
      description: album.description,
      imageUrl: album.imageUrl,
      galleryImages: mergedGallery,
      photographer: album.photographer,
      isPinned: album.isPinned,
      isPublished: album.isPublished,
    });
    setShowAlbumModal(true);
  }

  async function handleAdminAlbumImgUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingAlbumImg(true);
    try {
      const remainingSlots = Math.max(0, MAX_ALBUM_GALLERY_PHOTOS - albumForm.galleryImages.length);
      const batch = files.slice(0, Math.max(1, remainingSlots));
      const uploadedUrls: string[] = [];
      for (const file of batch) {
        const res = await uploadPublicMediaImage(file);
        uploadedUrls.push(res.url);
      }
      setAlbumForm((p) => {
        const nextGallery = Array.from(
          new Set([...p.galleryImages, ...uploadedUrls])
        ).slice(0, MAX_ALBUM_GALLERY_PHOTOS);
        return {
          ...p,
          imageUrl: p.imageUrl || uploadedUrls[0] || '',
          galleryImages: nextGallery,
        };
      });
      setFeedback({
        type: 'ok',
        text: `อัปโหลดภาพกิจกรรม ${uploadedUrls.length} ภาพสำเร็จ`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพกิจกรรมได้',
      });
    } finally {
      setUploadingAlbumImg(false);
      e.target.value = '';
    }
  }

  async function handleSaveAlbum(e: React.FormEvent) {
    e.preventDefault();
    const coverUrl = albumForm.imageUrl.trim() || albumForm.galleryImages[0] || '';
    if (!albumForm.title.trim() || !coverUrl) return;
    setSavingAlbum(true);
    setFeedback(null);
    const mergedGallery = Array.from(
      new Set([coverUrl, ...albumForm.galleryImages].filter(Boolean))
    ).slice(0, MAX_ALBUM_GALLERY_PHOTOS);
    try {
      if (editingAlbum) {
        await updateActivityAlbum(editingAlbum, {
          ...albumForm,
          imageUrl: coverUrl,
          galleryImages: mergedGallery,
        });
        setFeedback({ type: 'ok', text: `แก้ไขอัลบั้ม "${albumForm.title}" เรียบร้อยแล้ว` });
      } else {
        await createActivityAlbum({
          author: currentUser,
          ...albumForm,
          imageUrl: coverUrl,
          galleryImages: mergedGallery,
        });
        setFeedback({ type: 'ok', text: `เพิ่มภาพกิจกรรม "${albumForm.title}" เรียบร้อยแล้ว` });
      }
      setShowAlbumModal(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกอัลบั้มภาพได้',
      });
    } finally {
      setSavingAlbum(false);
    }
  }

  async function handleDeleteAlbum(album: ActivityAlbumItem) {
    setFeedback(null);
    try {
      await deleteActivityAlbum(album.albumId);
      setFeedback({ type: 'ok', text: `ลบภาพกิจกรรม "${album.title}" แล้ว` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบภาพกิจกรรมได้',
      });
    }
  }

  // Handlers: Policies / Holidays / Daily Cap Sync
  async function handleSaveStaffingRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    setFeedback(null);
    try {
      await saveStaffingRules({
        maxAnesthesiologist: ruleAnes,
        maxNurseAnesthetist: ruleNurse,
        maxSupportStaff: ruleSupport,
      });
      setFeedback({ type: 'ok', text: 'บันทึกเกณฑ์อัตรากำลังห้องผ่าตัดเรียบร้อยแล้ว' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกเกณฑ์กำลังคนได้',
      });
    } finally {
      setSavingRules(false);
    }
  }

  async function handleSaveHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!holidayDate || !holidayName.trim()) return;
    setSavingHolidays(true);
    setFeedback(null);
    try {
      const updated = [
        ...customHolidays.filter((h) => h.date !== holidayDate && h.date !== editingHolidayDate),
        { date: holidayDate, name: holidayName.trim() },
      ].sort((a, b) => a.date.localeCompare(b.date));
      await saveCustomHolidays(updated);
      setFeedback({
        type: 'ok',
        text: editingHolidayDate ? 'แก้ไขวันหยุดพิเศษเรียบร้อยแล้ว' : 'เพิ่มวันหยุดพิเศษเรียบร้อยแล้ว',
      });
      setHolidayName('');
      setEditingHolidayDate(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกวันหยุดได้',
      });
    } finally {
      setSavingHolidays(false);
    }
  }

  async function handleDeleteHoliday(dateIso: string) {
    setSavingHolidays(true);
    try {
      await saveCustomHolidays(customHolidays.filter((h) => h.date !== dateIso));
      setFeedback({ type: 'ok', text: `ลบวันหยุดวันที่ ${dateIso} แล้ว` });
    } finally {
      setSavingHolidays(false);
    }
  }

  async function handleSyncDailyCounts() {
    setSyncingCounts(true);
    setFeedback(null);
    try {
      const count = await adminSyncDailyLeaveCounts(allRequests, dailyLeaveCounts);
      setFeedback({
        type: 'ok',
        text: `ซิงค์ยอดผู้จองวันลาต่อวันจากคำขอจริงสำเร็จ (${count} วันปฏิทิน)`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถซิงค์ยอดผู้จองต่อวันได้',
      });
    } finally {
      setSyncingCounts(false);
    }
  }

  function handleToggleExemptLeaveType(lt: LeaveType) {
    setExemptLeaveTypes((prev) =>
      prev.includes(lt) ? prev.filter((item) => item !== lt) : [...prev, lt]
    );
  }

  async function handleSaveBookingDeadlinesConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingDeadlines(true);
    setFeedback(null);
    try {
      await saveBookingDeadlines({
        enabled: deadlineEnabled,
        defaultCutoffDay,
        cutoffBoundary,
        exemptLeaveTypes,
        monthlyOverrides,
      });
      setFeedback({
        type: 'ok',
        text: 'บันทึกการตั้งค่าวันหมดเขตขอหยุด/ขอลาประจำเดือนเรียบร้อยแล้ว',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าวันหมดเขตได้',
      });
    } finally {
      setSavingDeadlines(false);
    }
  }

  async function handleUpsertMonthlyOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{4}-[0-9]{2}$/.test(ovMonth)) {
      setFeedback({ type: 'err', text: 'กรุณาเลือกเดือนเป้าหมายให้ถูกต้อง' });
      return;
    }
    if (ovMode === 'custom' && !SCHEMA_LIMITS.DATE_PATTERN.test(ovDate)) {
      setFeedback({ type: 'err', text: 'กรุณาระบุวันที่ปิดรับสำหรับเดือนนี้' });
      return;
    }
    const nextItem: BookingDeadlineOverride = {
      month: ovMonth,
      mode: ovMode,
      deadlineDate: ovMode === 'custom' ? ovDate : '',
      deadlineTime: ovMode === 'custom' ? ovTime || '23:59' : '23:59',
      note: ovNote.trim(),
    };
    const nextList = [
      ...monthlyOverrides.filter((item) => item.month !== ovMonth),
      nextItem,
    ].sort((a, b) => a.month.localeCompare(b.month));

    setSavingDeadlines(true);
    setFeedback(null);
    try {
      await saveBookingDeadlines({
        enabled: deadlineEnabled,
        defaultCutoffDay,
        cutoffBoundary,
        exemptLeaveTypes,
        monthlyOverrides: nextList,
      });
      setMonthlyOverrides(nextList);
      setOvNote('');
      setFeedback({
        type: 'ok',
        text: `บันทึกกำหนดการปิดรับเฉพาะเดือน ${formatThaiMonthYear(ovMonth, true)} เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกกำหนดการเฉพาะเดือนได้',
      });
    } finally {
      setSavingDeadlines(false);
    }
  }

  async function handleDeleteMonthlyOverride(targetMonth: string) {
    const nextList = monthlyOverrides.filter((item) => item.month !== targetMonth);
    setSavingDeadlines(true);
    setFeedback(null);
    try {
      await saveBookingDeadlines({
        enabled: deadlineEnabled,
        defaultCutoffDay,
        cutoffBoundary,
        exemptLeaveTypes,
        monthlyOverrides: nextList,
      });
      setMonthlyOverrides(nextList);
      setFeedback({
        type: 'ok',
        text: `ลบกำหนดการพิเศษของเดือน ${formatThaiMonthYear(targetMonth, true)} แล้ว (กลับไปใช้เกณฑ์ปกติ)`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบกำหนดการเฉพาะเดือนได้',
      });
    } finally {
      setSavingDeadlines(false);
    }
  }

  // Handlers: OR Shifts, Swaps, Fiscal Rollover, Pre-Leave Reminder & Governance
  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const duePreLeaveRequests = useMemo(
    () =>
      allRequests.filter(
        (r) => r.status === 'approved' && resolveActiveRequestDates(r, 90).includes(reminderTargetDate)
      ),
    [allRequests, reminderTargetDate]
  );

  async function handleAdminCreateShift(e: React.FormEvent) {
    e.preventDefault();
    const staff = allUsers.find((u) => u.uid === shiftStaffUid);
    if (!staff) {
      setFeedback({ type: 'err', text: 'กรุณาเลือกบุคลากรผู้เข้าเวร' });
      return;
    }
    setCreatingShift(true);
    setFeedback(null);
    try {
      await createShiftAssignment({
        staff,
        date: shiftDate,
        shiftType,
        location: shiftLocation,
        actor: currentUser,
      });
      setFeedback({
        type: 'ok',
        text: `จัดตารางเวรวันที่ ${shiftDate} ให้ "${staff.displayName}" เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างตารางเวรได้',
      });
    } finally {
      setCreatingShift(false);
    }
  }

  async function handleAdminDeleteShift(shift: ShiftAssignment) {
    setFeedback(null);
    try {
      await deleteShiftAssignment(shift, currentUser);
      setFeedback({
        type: 'ok',
        text: `ลบเวรวันที่ ${shift.date} ของ "${shift.staffName}" แล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบเวรได้',
      });
    }
  }

  async function handleAdminReviewSwap(swap: ShiftSwapRequest, decision: 'approved' | 'rejected') {
    setReviewingSwapId(swap.swapId);
    setFeedback(null);
    try {
      const chosenUid = swapTargetUidBySwapId[swap.swapId] || swap.targetUid || '';
      const resolvedTargetUser = chosenUid
        ? allUsers.find((u) => u.uid === chosenUid) || null
        : null;
      await reviewShiftSwapRequest({
        swap,
        reviewer: currentUser,
        decision,
        resolvedTargetUser,
      });
      setFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? `อนุมัติสลับเวรวันที่ ${swap.shiftDate} และโอนสิทธิผู้เข้าเวรแล้ว`
            : `ปฏิเสธคำขอสลับเวรวันที่ ${swap.shiftDate} แล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถพิจารณาคำขอสลับเวรได้',
      });
    } finally {
      setReviewingSwapId(null);
    }
  }

  async function handleAdminFiscalRollover() {
    setRunningRollover(true);
    setFeedback(null);
    try {
      const res = await runFiscalYearEndRollover({
        allUsers,
        maxCarryOverCap: rolloverCap,
        useSeniorityCap,
        actor: currentUser,
      });
      setConfirmRollover(false);
      setFeedback({
        type: 'ok',
        text: `ยกยอดวันลาปีงบประมาณใหม่สำเร็จ (${res.updatedUsersCount} คน, สะสมรวม ${res.totalCarriedDays} วัน)`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถประมวลผลยกยอดวันลาสิ้นปีได้',
      });
    } finally {
      setRunningRollover(false);
    }
  }

  async function handleAdminDispatchReminders() {
    setSendingReminders(true);
    setFeedback(null);
    try {
      const res = await dispatchPreLeaveReminders({
        requests: allRequests,
        targetDate: reminderTargetDate,
        actor: currentUser,
      });
      setFeedback({
        type: 'ok',
        text: `ส่งแจ้งเตือนล่วงหน้า 1 วัน (${reminderTargetDate}) จำนวน ${res.totalTargets} ราย — Email ${res.emailsSent}, LINE ${res.linesSent}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนล่วงหน้าได้',
      });
    } finally {
      setSendingReminders(false);
    }
  }

  async function handleAdminReplyIta(fb: ItaFeedbackItem) {
    setSavingItaId(fb.feedbackId);
    setFeedback(null);
    try {
      await replyItaFeedback({
        feedback: fb,
        status: itaStatusById[fb.feedbackId] || fb.status,
        adminReply:
          itaReplyById[fb.feedbackId] !== undefined
            ? itaReplyById[fb.feedbackId]
            : fb.adminReply,
        actor: currentUser,
      });
      setFeedback({
        type: 'ok',
        text: `บันทึกคำชี้แจง ITA เรื่อง "${fb.subject}" แล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกคำชี้แจง ITA ได้',
      });
    } finally {
      setSavingItaId(null);
    }
  }

  async function handleAdminDeleteIta(fb: ItaFeedbackItem) {
    setFeedback(null);
    try {
      await adminDeleteItaFeedback(fb.feedbackId);
      setFeedback({
        type: 'ok',
        text: `ลบรายการ ITA "${fb.subject}" แล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบรายการ ITA ได้',
      });
    }
  }

  const pendingRegistrationsCount = useMemo(
    () => memberRegistrations.filter((r) => r.reviewStatus === 'pending_hr_review').length,
    [memberRegistrations]
  );

  async function handleReviewMemberRegistration(
    app: MemberRegistrationApplication,
    reviewStatus: 'verified' | 'rejected'
  ) {
    setReviewingRegId(app.registrationId);
    setFeedback(null);
    try {
      const note =
        regNoteById[app.registrationId] !== undefined
          ? regNoteById[app.registrationId]
          : app.reviewerNote;
      await reviewMemberRegistration({
        application: app,
        reviewer: currentUser,
        reviewStatus,
        reviewerNote: note,
      });
      setFeedback({
        type: 'ok',
        text:
          reviewStatus === 'verified'
            ? `ยืนยันข้อมูลสมาชิก "${app.displayName}" เรียบร้อยแล้ว`
            : `บันทึกแจ้งแก้ไขข้อมูลของ "${app.displayName}" แล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลการตรวจสอบใบสมัครได้',
      });
    } finally {
      setReviewingRegId(null);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Soft Obsidian Command Header */}
      <section className="lux-obsidian-stage lux-gloss-sheen text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 no-print">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-200">
            <Database className="w-4 h-4 lux-diamond-glint text-amber-300" />
            ระบบหลังบ้านบริหารจัดการเต็มรูปแบบสำหรับผู้ดูแลระบบ (Full Admin CRUD Console)
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            ศูนย์ควบคุมระบบหลังบ้าน · กลุ่มงานวิสัญญี โรงพยาบาลสุรินทร์
          </h1>
          <p className="text-sm text-violet-100/85">
            จัดการบัญชีบุคลากร สิทธิการเข้าถึง ข้อมูลคำขอลา รายงานเมทริกซ์ PDF/Excel Popup ประชาสัมพันธ์ และโควต้าวันลาสูงสุด {DAILY_LEAVE_HARD_CAP} คน/วัน
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs shrink-0">
          <div className="bg-white/10 border border-amber-300/25 rounded-2xl px-3.5 py-2.5 backdrop-blur-sm">
            <span className="block text-violet-200">บุคลากรทั้งหมด</span>
            <span className="text-xl font-bold text-white font-mono-nums">
              <AnimatedNumber value={allUsers.length} />
            </span>
          </div>
          <div className="bg-white/10 border border-amber-300/25 rounded-2xl px-3.5 py-2.5 backdrop-blur-sm">
            <span className="block text-violet-200">คำขอลาในระบบ</span>
            <span className="text-xl font-bold text-violet-100 font-mono-nums">
              <AnimatedNumber value={allRequests.length} />
            </span>
          </div>
          <div className="bg-white/10 border border-amber-300/25 rounded-2xl px-3.5 py-2.5 backdrop-blur-sm">
            <span className="block text-violet-200">วันที่จองเต็ม 3/3</span>
            <span className="text-xl font-bold text-amber-300 font-mono-nums">
              <AnimatedNumber value={fullCapacityDaysCount} />
            </span>
          </div>
          <div className="bg-white/10 border border-amber-300/25 rounded-2xl px-3.5 py-2.5 backdrop-blur-sm">
            <span className="block text-violet-200">ประกาศทั้งหมด</span>
            <span className="text-xl font-bold text-white font-mono-nums">
              <AnimatedNumber value={allAnnouncements.length} />
            </span>
          </div>
        </div>
      </section>

      {/* Glossy Admin Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1.5 bg-violet-100/75 border border-amber-300/35 rounded-2xl no-print">
        {(
          [
            {
              id: 'users',
              label: `1. บุคลากร & สิทธิ (${allUsers.length}${
                pendingRegistrationsCount > 0 ? ` · สมัครใหม่ ${pendingRegistrationsCount}` : ''
              })`,
              icon: Users,
            },
            { id: 'requests', label: `2. คำขอลาทั้งหมด (${allRequests.length})`, icon: CalendarDays },
            { id: 'shifts', label: `3. เวร OR & สลับเวร (${allShiftSwaps.filter((s) => s.supervisorStatus === 'pending').length})`, icon: ArrowLeftRight },
            { id: 'matrix', label: '4. รายงานเมทริกซ์ PDF/Excel', icon: FileSpreadsheet },
            { id: 'announcements', label: `5. Popup ต้อนรับ & ข่าว PR (${allAnnouncements.length})`, icon: Megaphone },
            { id: 'albums', label: `6. อัลบั้มกิจกรรม (${allAlbums.length})`, icon: Camera },
            { id: 'policies', label: '7. วันหมดเขต & วันหยุด 1 ต.ค.', icon: Shield },
            { id: 'logs', label: `8. แจ้งเตือน & เตือนล่วงหน้า (${notificationLogs.length})`, icon: BellRing },
            { id: 'governance', label: `9. Audit Log & ITA (${allItaFeedbacks.filter((f) => f.status === 'new').length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = adminTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminTab(tab.id)}
              className={`relative inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active ? 'text-violet-950 font-semibold' : 'text-slate-600 hover:text-violet-950'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="adminTabPill"
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="absolute inset-0 bg-white rounded-xl shadow-sm border border-amber-300/40"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`rounded-xl p-4 text-sm font-medium border flex items-center justify-between gap-4 no-print ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs hover:underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB 1: USERS & RBAC CRUD */}
      {adminTab === 'users' && (
        <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                บริหารจัดการบุคลากรและแบ่งสิทธิการเข้าถึงข้อมูล (RBAC)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                สร้าง แก้ไข หรือลบบัญชีบุคลากร พร้อมกำหนดบทบาท (เจ้าหน้าที่ / หัวหน้างาน / HR / แอดมิน) และสิทธิวันลารายบุคคล
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setShowOrgOptionsModal(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-amber-50 border border-amber-300/70 text-amber-950 text-xs font-semibold rounded-xl hover:bg-amber-100/80 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-800" />
                เพิ่มประเภทบุคลากร / สายงาน
              </motion.button>
              {staffPendingCredentials.length > 0 && (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => {
                    setProvisionResult(null);
                    setShowProvisionCredentialsModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-amber-600 text-white text-xs font-semibold rounded-xl hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-4 h-4" />
                  ออกรหัสผ่านให้สมาชิก ({staffPendingCredentials.length} คน)
                </motion.button>
              )}
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                disabled={syncingLoginRoster}
                onClick={async () => {
                  setSyncingLoginRoster(true);
                  setFeedback(null);
                  try {
                    const count = await syncLoginRosterFromUsers(allUsers);
                    setFeedback({
                      type: 'ok',
                      text: `ดึงรายชื่อสมาชิกทั้งหมดเข้าสู่เมนูดรอปดาวน์หน้าเข้าสู่ระบบเรียบร้อยแล้ว (${count} รายชื่อ)`,
                    });
                  } catch (err) {
                    setFeedback({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'ไม่สามารถอัปเดตรายชื่อเข้าสู่ระบบได้',
                    });
                  } finally {
                    setSyncingLoginRoster(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 text-violet-800 ${syncingLoginRoster ? 'animate-spin' : ''}`} />
                อัปเดตรายชื่อเข้าสู่ระบบ ({allUsers.length})
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={exportStaffCsvTemplate}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-violet-800" />
                ตัวอย่าง CSV บุคลากร
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setShowCsvImportModal(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                นำเข้าบุคลากร CSV
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setShowCreateStaff(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                เพิ่มบุคลากรใหม่
              </motion.button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ค้นหาชื่อ-นามสกุล, ตำแหน่ง หรือ UID..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value as 'all' | UserRole)}
              className="min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="all">ทุกสิทธิการใช้งาน</option>
              <option value="staff">เจ้าหน้าที่ (เห็นเฉพาะข้อมูลตนเอง)</option>
              <option value="supervisor">หัวหน้างาน / หัวหน้าเวร</option>
              <option value="hr">ฝ่ายบุคคล (HR)</option>
              <option value="admin">ผู้ดูแลระบบ (Admin)</option>
            </select>
          </div>

          {memberRegistrations.length > 0 && (
            <div className="bg-violet-50/60 border border-violet-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-violet-800" />
                    ใบสมัครสมาชิกใหม่จากแบบฟอร์มการรับสมัคร ({memberRegistrations.length})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ตรวจสอบข้อมูลผู้สมัคร แก้ไขวันลาพักผ่อนสะสมยกมา (ถ้ามี) และกดยืนยันสมาชิก
                  </p>
                </div>
                {pendingRegistrationsCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold font-mono-nums">
                    รอตรวจสอบ {pendingRegistrationsCount} รายการ
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {memberRegistrations.map((app) => {
                  const matchedUser = allUsers.find((u) => u.uid === app.applicantUid);
                  const noteValue =
                    regNoteById[app.registrationId] !== undefined
                      ? regNoteById[app.registrationId]
                      : app.reviewerNote;
                  const isBusy = reviewingRegId === app.registrationId;
                  return (
                    <div
                      key={app.registrationId}
                      className="bg-white border border-violet-200/70 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <StaffAvatar
                            photoUrl={matchedUser?.photoUrl}
                            name={app.displayName}
                            size="sm"
                          />
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">
                                {app.displayName}
                              </span>
                              {app.username && (
                                <span className="font-mono text-xs text-violet-900 font-semibold">
                                  @{app.username}
                                </span>
                              )}
                              <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {app.authMethod === 'google' ? 'Google Account' : 'Username / Password'}
                              </span>
                            </div>
                          <p className="text-xs text-slate-600">
                            {app.position} · {resolveDepartmentGroupLabel(app.departmentGroup, orgOptions)} ·{' '}
                            {resolveEmploymentTypeLabel(app.employmentType, orgOptions)} · อายุราชการ{' '}
                            <span className="font-mono-nums font-semibold">
                              {app.serviceTenureYears}
                            </span>{' '}
                            ปี (เพดานสะสม {getAnnualCarryOverCap(app.serviceTenureYears, app.employmentType)} วัน)
                          </p>
                          {app.note && (
                            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-1.5">
                              หมายเหตุจากผู้สมัคร: {app.note}
                            </p>
                          )}
                          </div>
                        </div>
                        <div className="text-left sm:text-right shrink-0 space-y-1">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              app.reviewStatus === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : app.reviewStatus === 'rejected'
                                ? 'bg-red-50 text-red-800 border-red-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {REGISTRATION_STATUS_LABELS[app.reviewStatus]}
                          </span>
                          {app.reviewedByName && (
                            <p className="text-[10px] text-slate-500">
                              ผู้ตรวจ: {app.reviewedByName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col lg:flex-row lg:items-center gap-2 pt-2 border-t border-slate-100">
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.NOTE_MAX}
                          value={noteValue}
                          onChange={(e) =>
                            setRegNoteById((prev) => ({
                              ...prev,
                              [app.registrationId]: e.target.value,
                            }))
                          }
                          placeholder="หมายเหตุการตรวจสิทธิ์ / วันลาสะสมยกมา (ถึงผู้สมัคร)"
                          className="flex-1 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                        />
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {matchedUser && (
                            <button
                              type="button"
                              onClick={() => openEditStaff(matchedUser)}
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-violet-900 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              ปรับวันลา / บทบาท
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReviewMemberRegistration(app, 'verified')}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ยืนยันสมาชิก
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReviewMemberRegistration(app, 'rejected')}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 rounded-lg cursor-pointer"
                          >
                            แจ้งแก้ไข
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 pr-4 font-medium">ชื่อ-นามสกุล / ตำแหน่ง</th>
                  <th className="py-3 px-3 font-medium">สายงาน / ประเภท</th>
                  <th className="py-3 px-3 font-medium">สิทธิการเข้าถึง</th>
                  <th className="py-3 px-3 font-medium text-right">พักผ่อนคงเหลือ</th>
                  <th className="py-3 px-3 font-medium text-right">ป่วยคงเหลือ</th>
                  <th className="py-3 px-3 font-medium text-right">กิจคงเหลือ</th>
                  <th className="py-3 pl-3 font-medium text-right">จัดการ (CRUD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.map((u) => {
                  const totalAnnual = (u.annualQuota || 0) + (u.annualCarryOver || 0);
                  const remAnnual = Math.max(0, totalAnnual - (u.annualUsed || 0));
                  const remSick = Math.max(0, (u.sickQuota || 0) - (u.sickUsed || 0));
                  const remPersonal = Math.max(0, (u.personalQuota || 0) - (u.personalUsed || 0));
                  const isSelf = u.uid === currentUser.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <StaffAvatar photoUrl={u.photoUrl} name={u.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{u.displayName}</p>
                            <p className="text-xs text-slate-500">
                              {u.position} ·{' '}
                              {u.username ? (
                                <span className="font-mono text-violet-900 font-semibold">@{u.username}</span>
                              ) : (
                                <span className="font-mono text-[11px]">{u.uid.slice(0, 12)}</span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs">
                        <p className="text-slate-800">{resolveDepartmentGroupLabel(u.departmentGroup, orgOptions)}</p>
                        <p className="text-slate-500">{resolveEmploymentTypeLabel(u.employmentType, orgOptions)}</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-semibold">
                        <span
                          className={
                            u.role === 'admin'
                              ? 'text-violet-900'
                              : u.role === 'hr' || u.role === 'supervisor'
                              ? 'text-slate-900'
                              : 'text-slate-600 font-normal'
                          }
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-nums font-bold text-violet-900">
                        {remAnnual} / {totalAnnual}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-nums text-slate-700">
                        {remSick} / {u.sickQuota}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-nums text-slate-700">
                        {remPersonal} / {u.personalQuota}
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditStaff(u)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-medium text-violet-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            แก้ไขทั้งหมด
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => setDeletingStaff(u)}
                            title={isSelf ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่' : 'ลบบุคลากร'}
                            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: LEAVE REQUESTS FULL CRUD */}
      {adminTab === 'requests' && (
        <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                จัดการคำขอลาทั้งหมดในระบบ (สร้าง / แก้ไข / อนุมัติ / ลบ)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                ทุกการเพิ่ม แก้ไข หรือลบคำขอลาจะปรับยอดวันลาคงเหลือและโควต้า 3 คน/วันให้อัตโนมัติแบบ Atomic Transaction
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={exportLeaveCsvTemplate}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-violet-800" />
                ตัวอย่าง CSV วันลา
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setShowLeaveCsvImportModal(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                นำเข้าวันลา CSV
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setShowCreateRequest(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                สร้างคำขอลาแทนเจ้าหน้าที่
              </motion.button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reqSearch}
                onChange={(e) => setReqSearch(e.target.value)}
                placeholder="ค้นหาชื่อผู้ขอลา, วันที่ (YYYY-MM-DD), หรือเหตุผล..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <select
              value={reqStatusFilter}
              onChange={(e) => setReqStatusFilter(e.target.value as 'all' | LeaveStatus)}
              className="min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="pending">รอหัวหน้างานพิจารณา</option>
              <option value="approved">อนุมัติแล้ว</option>
              <option value="rejected">ไม่อนุมัติ</option>
              <option value="cancelled">ยกเลิกคำขอ</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 pr-4 font-medium">ผู้ขอลา / ตำแหน่ง</th>
                  <th className="py-3 px-3 font-medium">ประเภทการลา</th>
                  <th className="py-3 px-3 font-medium">ช่วงวันที่ลา</th>
                  <th className="py-3 px-3 font-medium text-right">จำนวนวัน</th>
                  <th className="py-3 px-3 font-medium">สถานะ</th>
                  <th className="py-3 pl-3 font-medium text-right">จัดการ (CRUD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRequests.map((req) => {
                  const decisionSummary = getRequestDayDecisionSummary(req);
                  return (
                  <tr key={req.requestId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <StaffAvatar
                          photoUrl={userPhotoByUid.get(req.applicantUid)}
                          name={req.applicantName}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{req.applicantName}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[230px]">{req.reason}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-800">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {getRequestUniqueLeaveTypes(req).map((lt) => (
                          <span
                            key={lt}
                            className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${LEAVE_TYPE_SHORT_CODES[lt].badgeClass}`}
                          >
                            {LEAVE_TYPE_SHORT_CODES[lt].code}
                          </span>
                        ))}
                        <span>{formatRequestLeaveTypeSummary(req)}</span>
                      </div>
                      {(hasMixedLeaveTypes(req) || hasMixedDayReasons(req) || decisionSummary.isPartial) && (
                        <div className="mt-1 space-y-0.5">
                          {resolveDayEntries(req)
                            .slice(0, 3)
                            .map((d) => {
                              const ds = resolveDayStatus(req, d.date);
                              return (
                                <p key={d.date} className="text-[10px] text-slate-500 truncate max-w-[240px]">
                                  {formatThaiShortDate(d.date)} [{LEAVE_TYPE_SHORT_CODES[d.leaveType].code}]
                                  {ds === 'rejected' ? ' (ไม่อนุมัติ)' : ds === 'approved' && decisionSummary.isPartial ? ' (อนุมัติ)' : ''}
                                  : {d.reason}
                                </p>
                              );
                            })}
                          {resolveDayEntries(req).length > 3 && (
                            <p className="text-[10px] text-violet-800 font-medium">
                              +{resolveDayEntries(req).length - 3} วัน (กดแก้ไข/PDF เพื่อดูทั้งหมด)
                            </p>
                          )}
                        </div>
                      )}
                      {req.dayPortion && req.dayPortion !== 'full' && (
                        <span className="block text-[11px] text-violet-900 font-medium mt-0.5">
                          {DAY_PORTION_LABELS[req.dayPortion]}
                        </span>
                      )}
                      {req.createdAt?.toDate && (
                        <span className="block text-[10px] text-slate-400 font-mono-nums mt-0.5">
                          ยื่น{' '}
                          {req.createdAt.toDate().toLocaleString('th-TH', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          })}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono-nums text-slate-700">
                      <div>{formatRequestDateSummary(req, 4)}</div>
                      {isNonConsecutiveDates(resolveRequestDates(req)) && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-800 text-[10px] font-sans font-semibold">
                          หลายวันไม่ติดกัน
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-nums font-semibold text-slate-900">
                      {req.totalDays}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-semibold">
                      <span
                        className={
                          req.status === 'approved'
                            ? 'text-emerald-700'
                            : req.status === 'rejected'
                            ? 'text-red-700'
                            : req.status === 'pending'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }
                      >
                        {LEAVE_STATUS_LABELS[req.status]}
                      </span>
                      {decisionSummary.isPartial && (
                        <span className="block text-[10px] text-violet-800 font-mono-nums mt-0.5">
                          อนุมัติ {decisionSummary.approvedCount}/{decisionSummary.totalCount} วัน
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditRequest(req)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-violet-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintingRequest(req)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingRequest(req)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: OR SHIFTS & ONLINE SWAP BOARD CRUD */}
      {adminTab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-violet-900">
              <Clock className="w-5 h-5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  จัดการตารางเวรห้องผ่าตัด (OR Shift CRUD)
                </h2>
                <p className="text-xs text-slate-500">
                  เพิ่มหรือลบตารางเวรของบุคลากร เพื่อตรวจสอบความซ้ำซ้อนขณะยื่นใบลา
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAdminCreateShift}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">บุคลากร</label>
                <select
                  value={shiftStaffUid}
                  onChange={(e) => setShiftStaffUid(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  {allUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({resolveDepartmentGroupLabel(u.departmentGroup, orgOptions)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เข้าเวร</label>
                <input
                  type="date"
                  required
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">กะเวร</label>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value as ShiftType)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  {(Object.keys(SHIFT_TYPE_LABELS) as ShiftType[]).map((st) => (
                    <option key={st} value={st}>
                      {SHIFT_TYPE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">จุดปฏิบัติงาน</label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.LOCATION_MAX}
                  value={shiftLocation}
                  onChange={(e) => setShiftLocation(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creatingShift}
                  className="w-full min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                >
                  {creatingShift ? 'กำลังบันทึก...' : 'เพิ่มเวรลงตาราง'}
                </button>
              </div>
            </form>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
              {allShifts.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">ยังไม่มีตารางเวรในระบบ</p>
              ) : (
                allShifts.map((s) => (
                  <div key={s.shiftId} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {s.staffName} · <span className="font-mono-nums text-violet-900">{s.date}</span>
                      </p>
                      <p className="text-slate-600">
                        {SHIFT_TYPE_LABELS[s.shiftType]} · {s.location}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdminDeleteShift(s)}
                      className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
                      aria-label="ลบเวร"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-violet-900">
              <ArrowLeftRight className="w-5 h-5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  อนุมัติคำขอสลับเวรออนไลน์ ({allShiftSwaps.length})
                </h2>
                <p className="text-xs text-slate-500">
                  เมื่ออนุมัติ ระบบจะโอนสิทธิเวรในตารางจากผู้ขอไปยังผู้รับเวรแทนโดยอัตโนมัติ
                </p>
              </div>
            </div>

            {allShiftSwaps.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                ยังไม่มีคำขอสลับเวรในระบบ
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {allShiftSwaps.map((sw) => {
                  const selectedUid = swapTargetUidBySwapId[sw.swapId] ?? sw.targetUid ?? '';
                  const isPending = sw.supervisorStatus === 'pending';
                  return (
                    <div key={sw.swapId} className="py-4 first:pt-0 last:pb-0 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 text-sm">
                            {sw.requesterName} → {sw.targetName}
                          </p>
                          <p className="text-slate-600 font-mono-nums">
                            {sw.shiftDate} · {SHIFT_TYPE_LABELS[sw.shiftType]}
                          </p>
                        </div>
                        <span
                          className={`font-semibold ${
                            sw.supervisorStatus === 'approved'
                              ? 'text-emerald-700'
                              : sw.supervisorStatus === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {SWAP_SUPERVISOR_STATUS_LABELS[sw.supervisorStatus]}
                        </span>
                      </div>
                      <p className="text-slate-600">เหตุผล: {sw.reason}</p>
                      <p className="text-slate-500">
                        เพื่อนร่วมงาน: {SWAP_TARGET_STATUS_LABELS[sw.targetStatus]}
                      </p>
                      {isPending && (
                        <div className="pt-1 space-y-2">
                          {!sw.targetUid && (
                            <select
                              value={selectedUid}
                              onChange={(e) =>
                                setSwapTargetUidBySwapId((p) => ({ ...p, [sw.swapId]: e.target.value }))
                              }
                              className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                            >
                              <option value="">-- เลือกบัญชีผู้รับเวรแทน --</option>
                              {allUsers
                                .filter((u) => u.uid !== sw.requesterUid)
                                .map((u) => (
                                  <option key={u.uid} value={u.uid}>
                                    {u.displayName} ({resolveDepartmentGroupLabel(u.departmentGroup, orgOptions)})
                                  </option>
                                ))}
                            </select>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={reviewingSwapId === sw.swapId}
                              onClick={() => handleAdminReviewSwap(sw, 'approved')}
                              className="flex-1 min-h-[38px] px-3 py-1.5 bg-violet-900 text-white font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                            >
                              อนุมัติสลับเวร
                            </button>
                            <button
                              type="button"
                              disabled={reviewingSwapId === sw.swapId}
                              onClick={() => handleAdminReviewSwap(sw, 'rejected')}
                              className="min-h-[38px] px-3 py-1.5 border border-red-200 text-red-700 font-semibold rounded-xl hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                            >
                              ไม่อนุมัติ
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: MONTHLY MATRIX REPORT */}
      {adminTab === 'matrix' && (
        <MonthlyMatrixReport
          allUsers={allUsers}
          allRequests={allRequests}
          customHolidays={customHolidays}
          orgOptions={orgOptions}
        />
      )}

      {/* TAB 4: WELCOME POPUP STUDIO & ANNOUNCEMENTS CRUD */}
      {adminTab === 'announcements' && (
        <div className="space-y-8">
          <WelcomePopupStudio
            currentUser={currentUser}
            popupConfig={welcomePopupConfig}
          />

          <section className="lux-glass-card rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  จัดการประกาศราชการ คำสั่ง และข้อมูล ITA (CRUD)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  สร้าง แก้ไข ตั้งค่าสถานะเผยแพร่/ซ่อนฉบับร่าง ปักหมุด หรือลบประกาศของกลุ่มงาน
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={openCreateAnn}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 lux-btn-royal lux-gloss-sheen text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 text-amber-200" />
                สร้างประกาศใหม่
              </motion.button>
            </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {allAnnouncements.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">ยังไม่มีประกาศในระบบ</p>
            ) : (
              allAnnouncements.map((ann) => (
                <div
                  key={ann.announcementId}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-violet-900">
                        {ANNOUNCEMENT_CATEGORY_LABELS[ann.category]}
                      </span>
                      <span className="font-mono-nums text-slate-500">{ann.publishedDate}</span>
                      {ann.isPinned && (
                        <span className="text-amber-700 font-semibold">· ปักหมุดสำคัญ</span>
                      )}
                      {!ann.isPublished && (
                        <span className="text-red-700 font-semibold">· ฉบับร่าง (ยังไม่เผยแพร่)</span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{ann.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{ann.summary}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={broadcastingAnnId === ann.announcementId}
                      onClick={() => handleAdminBroadcastAnnouncement(ann)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-violet-900 border border-violet-200 bg-violet-50 rounded-lg hover:bg-violet-100 cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {broadcastingAnnId === ann.announcementId ? 'กำลังส่ง...' : 'แจ้งเตือน LINE'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditAnn(ann)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-violet-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(ann)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบ
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
        </div>
      )}

      {/* TAB 6: ACTIVITY ALBUMS CRUD */}
      {adminTab === 'albums' && (
        <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                จัดการอัลบั้มภาพกิจกรรมหน่วยงาน (CRUD)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                เพิ่มรูปภาพกิจกรรม แก้ไขคำบรรยาย ปักหมุดภาพเด่น หรือลบอัลบั้มบนระบบคลาวด์
              </p>
            </div>
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={openCreateAlbum}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              เพิ่มภาพกิจกรรมใหม่
            </motion.button>
          </div>

          {allAlbums.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              ยังไม่มีอัลบั้มภาพกิจกรรมที่บันทึกในระบบคลาวด์ (ระบบจะแสดงภาพกิจกรรมตั้งต้นจนกว่าแอดมินจะเพิ่มข้อมูลใหม่)
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {allAlbums.map((alb) => (
                <div
                  key={alb.albumId}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-40 bg-violet-950 overflow-hidden">
                      <ResilientImage
                        src={alb.imageUrl}
                        alt={alb.title}
                        fallbackTitle={alb.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-violet-900">
                          {ACTIVITY_CATEGORY_LABELS[alb.category]}
                        </span>
                        <span className="font-mono-nums">· {alb.eventDate}</span>
                        {!alb.isPublished && (
                          <span className="text-red-700 font-semibold">· ซ่อน</span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{alb.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{alb.description}</p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditAlbum(alb)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 text-xs font-medium text-violet-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAlbum(alb)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: BOOKING DEADLINES, HOLIDAYS, STAFFING GUARDRAILS & DAILY CAP SYNC */}
      {adminTab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-6 space-y-6">
            {/* Monthly Leave / Shift-Request Cutoff Deadlines */}
            <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5 border border-violet-200/80">
              <div className="flex items-start gap-2.5">
                <Clock className="w-5 h-5 text-violet-900 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    กำหนดวันหมดเวลาการขอหยุดแต่ละเดือน (Booking Deadlines)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    โดยปกติจะหมดเขตขอลาหยุดล่วงหน้าก่อนวันที่ 10 ของเดือนนี้ สำหรับการขอหยุดในเดือนถัดไป และแอดมินสามารถกำหนดวันปิดรับเฉพาะเดือนเพิ่มเติมได้
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveBookingDeadlinesConfig} className="space-y-4">
                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deadlineEnabled}
                    onChange={(e) => setDeadlineEnabled(e.target.checked)}
                    className="w-4 h-4 accent-violet-900"
                  />
                  เปิดใช้งานการล็อกวันหมดเวลาขอหยุด / ขอลาล่วงหน้ารายเดือน
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      วันที่หมดเขตปกติของเดือนก่อนหน้า (1–28)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={defaultCutoffDay}
                      onChange={(e) => setDefaultCutoffDay(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      เงื่อนไขเวลาหมดเขต
                    </label>
                    <select
                      value={cutoffBoundary}
                      onChange={(e) =>
                        setCutoffBoundary(e.target.value as BookingDeadlineCutoffBoundary)
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      <option value="before_day">
                        ก่อนวันที่ {defaultCutoffDay} (ยื่นได้ถึงสิ้นวันที่ {Math.max(1, defaultCutoffDay - 1)} เวลา 23:59)
                      </option>
                      <option value="end_of_day">
                        ถึงสิ้นวันที่ {defaultCutoffDay} เวลา 23:59 น.
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-700 mb-2">
                    ประเภทที่ยกเว้นวันหมดเขต (ยื่นฉุกเฉินได้ตลอดเวลา):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(LEAVE_TYPE_SHORT_CODES) as LeaveType[]).map((lt) => {
                      const checked = exemptLeaveTypes.includes(lt);
                      const meta = LEAVE_TYPE_SHORT_CODES[lt];
                      return (
                        <button
                          key={lt}
                          type="button"
                          onClick={() => handleToggleExemptLeaveType(lt)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-violet-900 text-white border-violet-900 font-semibold'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-bold">{meta.code}</span>
                          <span>{meta.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live status preview for upcoming months */}
                <div className="bg-violet-50/70 border border-violet-200/80 rounded-xl p-3 space-y-1.5 text-xs">
                  <p className="font-semibold text-violet-950">ตัวอย่างสถานะระบบตามกติกาปัจจุบัน:</p>
                  <div className="space-y-1">
                    {[0, 1, 2].map((offset) => {
                      const d = new Date();
                      const target = new Date(d.getFullYear(), d.getMonth() + offset, 1);
                      const ym = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}`;
                      const evalSt = getMonthDeadlineStatus(ym, {
                        enabled: deadlineEnabled,
                        defaultCutoffDay,
                        cutoffBoundary,
                        exemptLeaveTypes,
                        monthlyOverrides,
                      });
                      return (
                        <div key={ym} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-800">{formatThaiMonthYear(ym, true)}</span>
                          <span className={evalSt.allowed ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                            {evalSt.allowed ? `เปิดรับ (${evalSt.cutoffDescription})` : evalSt.reasonIfBlocked}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingDeadlines}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingDeadlines ? 'กำลังบันทึก...' : 'บันทึกกติกาวันหมดเขตหลัก'}
                </button>
              </form>

              {/* Per-Month Custom Override Form & List */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    กำหนดวันหมดเวลาเฉพาะเดือน (กรณีเลื่อนกำหนด / เปิด-ปิดพิเศษ)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ใช้สำหรับขยายเวลาปิดรับ, ปิดรับเร็วขึ้น, หรือเปิดรับเดือนปัจจุบันเพิ่มเติมเป็นกรณีพิเศษ
                  </p>
                </div>

                <form onSubmit={handleUpsertMonthlyOverride} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">เดือนที่ขอลา/หยุด</label>
                    <input
                      type="month"
                      required
                      value={ovMonth}
                      onChange={(e) => setOvMonth(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums bg-white"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">รูปแบบ</label>
                    <select
                      value={ovMode}
                      onChange={(e) => setOvMode(e.target.value as BookingDeadlineOverrideMode)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      <option value="custom">กำหนดวัน-เวลาปิดรับเอง</option>
                      <option value="open">เปิดรับตลอด (กรณีพิเศษ)</option>
                      <option value="closed">ปิดรับคำขอเดือนนี้ทันที</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="submit"
                      disabled={savingDeadlines}
                      className="w-full min-h-[40px] px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      เพิ่ม / อัปเดตเดือนนี้
                    </button>
                  </div>

                  {ovMode === 'custom' && (
                    <>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">ปิดรับวันที่</label>
                        <input
                          type="date"
                          required
                          value={ovDate}
                          onChange={(e) => setOvDate(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">เวลา (น.)</label>
                        <input
                          type="time"
                          required
                          value={ovTime}
                          onChange={(e) => setOvTime(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums bg-white"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">หมายเหตุ (ไม่บังคับ)</label>
                        <input
                          type="text"
                          maxLength={120}
                          value={ovNote}
                          onChange={(e) => setOvNote(e.target.value)}
                          placeholder="เช่น ขยายเวลาจัดเวรปีใหม่"
                          className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                        />
                      </div>
                    </>
                  )}
                  {ovMode !== 'custom' && (
                    <div className="sm:col-span-12">
                      <input
                        type="text"
                        maxLength={120}
                        value={ovNote}
                        onChange={(e) => setOvNote(e.target.value)}
                        placeholder="หมายเหตุสำหรับบุคลากร (ไม่บังคับ)"
                        className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                    </div>
                  )}
                </form>

                {monthlyOverrides.length > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3.5 bg-white">
                    {monthlyOverrides.map((ov) => (
                      <div key={ov.month} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-violet-950 mr-2">
                            {formatThaiMonthYear(ov.month, true)}
                          </span>
                          <span className="text-slate-700">
                            {ov.mode === 'open'
                              ? 'เปิดรับเป็นกรณีพิเศษ'
                              : ov.mode === 'closed'
                              ? 'ปิดรับทันที'
                              : `ปิดรับ ${ov.deadlineDate} เวลา ${ov.deadlineTime} น.`}
                            {ov.note ? ` · ${ov.note}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setOvMonth(ov.month);
                              setOvMode(ov.mode);
                              if (ov.deadlineDate) setOvDate(ov.deadlineDate);
                              setOvTime(ov.deadlineTime || '23:59');
                              setOvNote(ov.note || '');
                            }}
                            className="p-1.5 text-violet-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            aria-label="แก้ไขกำหนดการเดือน"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={savingDeadlines}
                            onClick={() => handleDeleteMonthlyOverride(ov.month)}
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            aria-label="ลบกำหนดการเดือน"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Staffing Guardrails */}
            <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                เกณฑ์เตือนกำลังคนแยกตามสายงาน (OR Guardrail)
              </h2>
              <form onSubmit={handleSaveStaffingRules} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วิสัญญีแพทย์
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={ruleAnes}
                    onChange={(e) => setRuleAnes(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    พยาบาลวิสัญญี
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={ruleNurse}
                    onChange={(e) => setRuleNurse(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สนับสนุนบริการ
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={ruleSupport}
                    onChange={(e) => setRuleSupport(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                  />
                </div>
                <div className="sm:col-span-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingRules}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingRules ? 'กำลังบันทึก...' : 'บันทึกเกณฑ์กำลังคน'}
                  </button>
                </div>
              </form>
            </div>

            {/* Custom Hospital Holidays CRUD */}
            <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
              <h2 className="text-lg font-bold text-slate-900">
                จัดการวันหยุดพิเศษโรงพยาบาล (CRUD)
              </h2>

              <form onSubmit={handleSaveHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่</label>
                  <input
                    type="date"
                    required
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อวันหยุดพิเศษ</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    placeholder="เช่น วันสถาปนาโรงพยาบาลสุรินทร์"
                    className="w-full min-h-[42px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div className="sm:col-span-3 flex gap-1.5">
                  <button
                    type="submit"
                    disabled={savingHolidays}
                    className="flex-1 min-h-[42px] px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer"
                  >
                    {editingHolidayDate ? 'บันทึกแก้' : 'เพิ่ม'}
                  </button>
                  {editingHolidayDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHolidayDate(null);
                        setHolidayName('');
                      }}
                      className="min-h-[42px] px-2.5 border border-slate-200 rounded-xl text-xs cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  )}
                </div>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
                {customHolidays.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">ยังไม่มีวันหยุดพิเศษเพิ่มเติม</p>
                ) : (
                  customHolidays.map((h) => (
                    <div key={h.date} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono-nums font-semibold text-violet-900 mr-3">{h.date}</span>
                        <span className="text-slate-800">{h.name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHolidayDate(h.date);
                            setHolidayDate(h.date);
                            setHolidayName(h.name);
                          }}
                          className="p-1.5 text-violet-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                          aria-label="แก้ไขวันหยุด"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h.date)}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          aria-label="ลบวันหยุด"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Daily 3/3 Cap Registry, Sync & Fiscal Rollover */}
          <section className="lg:col-span-6 space-y-6">
            <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    ตารางโควต้าวันลาสูงสุด {DAILY_LEAVE_HARD_CAP} คน/วัน (Daily Cap)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ระบบบล็อกไม่ให้เจ้าหน้าที่จองเพิ่มทันทีเมื่อมียอดจองครบ {DAILY_LEAVE_HARD_CAP}/{DAILY_LEAVE_HARD_CAP} คนในวันนั้น
                  </p>
                </div>
                <button
                  type="button"
                  disabled={syncingCounts}
                  onClick={handleSyncDailyCounts}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingCounts ? 'animate-spin' : ''}`} />
                  {syncingCounts ? 'กำลังซิงค์...' : 'ซิงค์ยอดจากคำขอจริง'}
                </button>
              </div>

              <div className="max-h-[340px] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {activeDailyCountsSorted.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    ยังไม่มีวันที่มีผู้จองลาในระบบ
                  </p>
                ) : (
                  activeDailyCountsSorted.map((entry) => {
                    const isFull = entry.count >= DAILY_LEAVE_HARD_CAP;
                    return (
                      <div
                        key={entry.date}
                        className="px-4 py-3 flex items-center justify-between text-xs"
                      >
                        <span className="font-mono-nums font-semibold text-slate-800">
                          {entry.date}
                        </span>
                        <span
                          className={`font-mono-nums font-bold ${
                            isFull ? 'text-red-700' : 'text-violet-900'
                          }`}
                        >
                          {entry.count} / {DAILY_LEAVE_HARD_CAP}{' '}
                          {isFull ? '· เต็มแล้ว (ปิดรับจอง)' : '· ยังจองเพิ่มได้'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-violet-900">
                <RefreshCw className="w-5 h-5" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    ประมวลผลยกยอดวันลาสิ้นปีงบประมาณ (1 ต.ค.)
                  </h2>
                  <p className="text-xs text-slate-500">
                    ยกยอดวันลาพักผ่อนคงเหลือของบุคลากรทั้ง {allUsers.length} คน และรีเซ็ตยอดใช้แล้วปีงบประมาณ
                  </p>
                </div>
              </div>
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useSeniorityCap}
                    onChange={(e) => setUseSeniorityCap(e.target.checked)}
                    className="w-4 h-4 accent-violet-900"
                  />
                  <span>
                    คำนวณเพดานสะสมตามประเภทบุคลากรและอายุงานอัตโนมัติ (พกส. รวมไม่เกิน 15 วัน / ข้าราชการ &lt; 10 ปี 20 วัน / ≥ 10 ปี 30 วัน)
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-700">เพดานสะสมกำหนดเอง (วัน):</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      disabled={useSeniorityCap}
                      value={rolloverCap}
                      onChange={(e) => setRolloverCap(Number(e.target.value))}
                      className="w-20 min-h-[38px] px-2.5 py-1 border border-slate-200 rounded-xl text-sm font-mono-nums text-right disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  {!confirmRollover ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRollover(true)}
                      className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer"
                    >
                      เตรียมยกยอดปีงบประมาณใหม่
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRollover(false)}
                        className="min-h-[38px] px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={runningRollover}
                        onClick={handleAdminFiscalRollover}
                        className="min-h-[38px] px-4 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                      >
                        {runningRollover ? 'กำลังประมวลผล...' : 'ยืนยันยกยอดทั้งกลุ่มงาน'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="lg:col-span-12 surface-soft rounded-3xl p-6 sm:p-8 border border-amber-300/40">
            <OrgOptionsManagerPanel
              orgOptions={orgOptions}
              actorName={currentUser.displayName}
            />
          </section>
        </div>
      )}

      {/* TAB 7: NOTIFICATION LOGS & PRE-LEAVE 1-DAY REMINDERS */}
      {adminTab === 'logs' && (
        <div className="space-y-6">
          <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-violet-900" />
                  ส่งแจ้งเตือนล่วงหน้า 1 วันก่อนเริ่มวันลา (LINE & Email)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  เลือกวันที่เริ่มลา (ค่าเริ่มต้นวันพรุ่งนี้) เพื่อส่งเตือนรายบุคคลและสรุปเข้ากลุ่ม LINE หัวหน้าเวร
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={reminderTargetDate}
                  onChange={(e) => setReminderTargetDate(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums bg-white"
                />
                <button
                  type="button"
                  disabled={sendingReminders}
                  onClick={handleAdminDispatchReminders}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingReminders
                    ? 'กำลังส่ง...'
                    : `ส่งเตือน (${duePreLeaveRequests.length} ราย)`}
                </button>
              </div>
            </div>
            {duePreLeaveRequests.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                {duePreLeaveRequests.map((r) => (
                  <p key={r.requestId}>
                    • <strong>{r.applicantName}</strong> ({LEAVE_TYPE_LABELS[resolveDayLeaveType(r, reminderTargetDate)]}
                    {r.substituteName ? ` · แทนโดย ${r.substituteName}` : ''})
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                บันทึกประวัติการส่งแจ้งเตือน Email & LINE
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                ตรวจสอบสถานะการส่งแจ้งเตือนอัตโนมัติและจัดการลบบันทึกย้อนหลัง
              </p>
            </div>

            {notificationLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">ยังไม่มีบันทึกการแจ้งเตือน</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {notificationLogs.map((log) => (
                  <div
                    key={log.logId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{log.recipientName}</span>
                        <span className="text-slate-500">
                          Email: {log.emailSent ? 'ส่งสำเร็จ' : 'ไม่ได้ส่ง'} · LINE:{' '}
                          {log.lineSent ? 'ส่งสำเร็จ' : 'ไม่ได้ส่ง'}
                        </span>
                      </div>
                      <p className="text-slate-600">{log.deliveryDetail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => adminDeleteNotificationLog(log.logId)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบบันทึก
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 8: IMMUTABLE AUDIT LOG & ITA FEEDBACK MANAGEMENT */}
      {adminTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-violet-900">
              <MessageSquareMore className="w-5 h-5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  กล่องรับข้อเสนอแนะ & ร้องเรียนความโปร่งใส (ITA)
                </h2>
                <p className="text-xs text-slate-500">
                  ชี้แจง อัปเดตสถานะ หรือลบรายการที่ไม่เหมาะสม (เฉพาะผู้ดูแลระบบ)
                </p>
              </div>
            </div>

            {allItaFeedbacks.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                ยังไม่มีเรื่องเสนอแนะเข้าสู่ระบบ
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {allItaFeedbacks.map((fb) => {
                  const currentStatus = itaStatusById[fb.feedbackId] || fb.status;
                  const currentReply =
                    itaReplyById[fb.feedbackId] !== undefined
                      ? itaReplyById[fb.feedbackId]
                      : fb.adminReply;
                  return (
                    <div key={fb.feedbackId} className="py-4 first:pt-0 last:pb-0 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 text-sm">{fb.subject}</p>
                          <p className="text-slate-500">
                            {ITA_CATEGORY_LABELS[fb.category]} · จาก {fb.senderName}
                          </p>
                        </div>
                        <span className="font-semibold text-violet-900">
                          {ITA_STATUS_LABELS[fb.status]}
                        </span>
                      </div>
                      <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        {fb.message}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            setItaStatusById((p) => ({
                              ...p,
                              [fb.feedbackId]: e.target.value as ItaFeedbackStatus,
                            }))
                          }
                          className="min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                        >
                          <option value="new">รับเรื่องใหม่</option>
                          <option value="in_review">อยู่ระหว่างตรวจสอบ</option>
                          <option value="resolved">ชี้แจง / ดำเนินการแล้ว</option>
                        </select>
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.NOTE_MAX}
                          value={currentReply}
                          onChange={(e) =>
                            setItaReplyById((p) => ({ ...p, [fb.feedbackId]: e.target.value }))
                          }
                          placeholder="คำชี้แจงตอบกลับ..."
                          className="sm:col-span-2 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleAdminDeleteIta(fb)}
                          className="min-h-[36px] px-3 py-1.5 text-red-700 border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
                        >
                          ลบเรื่อง
                        </button>
                        <button
                          type="button"
                          disabled={savingItaId === fb.feedbackId}
                          onClick={() => handleAdminReplyIta(fb)}
                          className="min-h-[36px] px-3.5 py-1.5 bg-violet-900 text-white font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                        >
                          {savingItaId === fb.feedbackId ? 'กำลังบันทึก...' : 'บันทึกคำชี้แจง'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-violet-900">
              <History className="w-5 h-5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  บันทึก Audit Log ถาวร ({auditLogs.length})
                </h2>
                <p className="text-xs text-slate-500">
                  ตรวจสอบประวัติการอนุมัติ ปรับสิทธิ์ และธุรกรรมระบบย้อนหลัง (แก้ไข/ลบไม่ได้)
                </p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="ค้นหาชื่อผู้ทำรายการ, action หรือรายละเอียด..."
                className="w-full min-h-[40px] pl-10 pr-3 py-1.5 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            {filteredAuditLogs.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">ไม่พบประวัติ Audit Log</p>
            ) : (
              <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
                {filteredAuditLogs.slice(0, 100).map((log) => {
                  const createdLabel = log.createdAt?.toDate
                    ? log.createdAt.toDate().toLocaleString('th-TH')
                    : 'เพิ่งบันทึก';
                  return (
                    <div key={log.auditId} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{log.actorName}</span>
                        <span className="font-mono text-[11px] text-violet-900">{log.action}</span>
                      </div>
                      <p className="text-slate-700">{log.summary}</p>
                      <p className="text-[11px] text-slate-400 font-mono-nums">{createdLabel}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODAL: CREATE STAFF */}
      <AnimatePresence>
        {showCreateStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">เพิ่มบัญชีบุคลากรใหม่</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateStaff(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateStaffSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล *</label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.NAME_MAX}
                      value={newStaffForm.displayName}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, displayName: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง *</label>
                    <PositionSelectField
                      value={newStaffForm.position}
                      onChange={(val) => setNewStaffForm((p) => ({ ...p, position: val }))}
                      positions={orgOptions.positions}
                      inputClassName="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สายงาน</label>
                    <select
                      value={newStaffForm.departmentGroup}
                      onChange={(e) =>
                        setNewStaffForm((p) => ({ ...p, departmentGroup: e.target.value as DepartmentGroup }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {!orgOptions.departmentGroups.some((g) => g.id === newStaffForm.departmentGroup) && (
                        <option value={newStaffForm.departmentGroup}>
                          {resolveDepartmentGroupLabel(newStaffForm.departmentGroup, orgOptions)}
                        </option>
                      )}
                      {orgOptions.departmentGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทบุคลากร</label>
                    <select
                      value={newStaffForm.employmentType}
                      onChange={(e) => {
                        const nextEmp = e.target.value as EmploymentType;
                        const defaults = getDefaultLeaveQuotasForEmployment(
                          nextEmp,
                          newStaffForm.serviceTenureYears
                        );
                        setNewStaffForm((p) => ({
                          ...p,
                          employmentType: nextEmp,
                          annualQuota: defaults.annualQuota,
                          sickQuota: defaults.sickQuota,
                          personalQuota: defaults.personalQuota,
                        }));
                      }}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {!orgOptions.employmentTypes.some((emp) => emp.id === newStaffForm.employmentType) && (
                        <option value={newStaffForm.employmentType}>
                          {resolveEmploymentTypeLabel(newStaffForm.employmentType, orgOptions)}
                        </option>
                      )}
                      {orgOptions.employmentTypes.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">บทบาท (RBAC)</label>
                    <select
                      value={newStaffForm.role}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, role: e.target.value as UserRole }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      <option value="staff">เจ้าหน้าที่</option>
                      <option value="supervisor">หัวหน้างาน / หัวหน้าเวร</option>
                      <option value="hr">ฝ่ายบุคคล (HR)</option>
                      <option value="admin">ผู้ดูแลระบบ</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username สำหรับเข้าสู่ระบบ (แนะนำ)
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.USERNAME_MAX}
                      value={newStaffForm.username}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, username: e.target.value }))}
                      placeholder="เช่น anesth_nicha (a-z, 0-9, ., _, -)"
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัวอักษร)
                    </label>
                    <input
                      type="password"
                      minLength={newStaffForm.username ? 6 : undefined}
                      value={newStaffForm.password}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, password: e.target.value }))}
                      placeholder="กำหนดรหัสผ่านให้เจ้าหน้าที่"
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัส UID (ใช้เฉพาะกรณีไม่กำหนด Username/Password)
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(newStaffForm.username || newStaffForm.password)}
                      value={newStaffForm.customUid}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, customUid: e.target.value }))}
                      placeholder="สร้าง UID อัตโนมัติหากเว้นว่าง"
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">อีเมล</label>
                    <input
                      type="email"
                      value={newStaffForm.email}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, email: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรศัพท์</label>
                    <input
                      type="text"
                      value={newStaffForm.phone}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สิทธิพักผ่อนปีนี้</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={newStaffForm.annualQuota}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, annualQuota: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">พักผ่อนสะสม</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={newStaffForm.annualCarryOver}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, annualCarryOver: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      อายุราชการ / อายุงาน (ปี)
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={newStaffForm.serviceTenureYears}
                        onChange={(e) => {
                          const nextTenure = Number(e.target.value);
                          const defaults = getDefaultLeaveQuotasForEmployment(
                            newStaffForm.employmentType,
                            nextTenure
                          );
                          setNewStaffForm((p) => ({
                            ...p,
                            serviceTenureYears: nextTenure,
                            sickQuota: defaults.sickQuota,
                            personalQuota: defaults.personalQuota,
                          }));
                        }}
                        className="w-28 min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                      />
                      <span className="text-xs text-violet-800 tabular-nums">
                        เกณฑ์มาตรฐาน ({getDefaultLeaveQuotasForEmployment(newStaffForm.employmentType, newStaffForm.serviceTenureYears).trackShortLabel}): ป่วย{' '}
                        <strong>{newStaffForm.sickQuota}</strong> วัน · กิจ{' '}
                        <strong>{newStaffForm.personalQuota}</strong> วัน · สะสมรวมสูงสุด{' '}
                        <strong className="font-mono-nums">
                          {getAnnualCarryOverCap(
                            newStaffForm.serviceTenureYears,
                            newStaffForm.employmentType
                          )}
                        </strong>{' '}
                        วัน
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateStaff(false)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={creatingStaff}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    {creatingStaff ? 'กำลังบันทึก...' : 'สร้างบัญชีบุคลากร'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: EDIT STAFF & CONTACT */}
      <AnimatePresence>
        {editingStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">
                  แก้ไขข้อมูลและสิทธิ: {editingStaff.displayName}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleUpdateStaffSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล</label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.NAME_MAX}
                      value={editStaffForm.displayName}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, displayName: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง</label>
                    <PositionSelectField
                      value={editStaffForm.position}
                      onChange={(val) => setEditStaffForm((p) => ({ ...p, position: val }))}
                      positions={orgOptions.positions}
                      inputClassName="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">บทบาท (RBAC)</label>
                    <select
                      value={editStaffForm.role}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, role: e.target.value as UserRole }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      <option value="staff">เจ้าหน้าที่</option>
                      <option value="supervisor">หัวหน้างาน / หัวหน้าเวร</option>
                      <option value="hr">ฝ่ายบุคคล (HR)</option>
                      <option value="admin">ผู้ดูแลระบบ</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สายงาน</label>
                    <select
                      value={editStaffForm.departmentGroup}
                      onChange={(e) =>
                        setEditStaffForm((p) => ({ ...p, departmentGroup: e.target.value as DepartmentGroup }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {!orgOptions.departmentGroups.some((g) => g.id === editStaffForm.departmentGroup) && (
                        <option value={editStaffForm.departmentGroup}>
                          {resolveDepartmentGroupLabel(editStaffForm.departmentGroup, orgOptions)}
                        </option>
                      )}
                      {orgOptions.departmentGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทบุคลากร</label>
                    <div className="flex items-center gap-2">
                      <select
                        value={editStaffForm.employmentType}
                        onChange={(e) =>
                          setEditStaffForm((p) => ({ ...p, employmentType: e.target.value as EmploymentType }))
                        }
                        className="flex-1 min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      >
                        {!orgOptions.employmentTypes.some((emp) => emp.id === editStaffForm.employmentType) && (
                          <option value={editStaffForm.employmentType}>
                            {resolveEmploymentTypeLabel(editStaffForm.employmentType, orgOptions)}
                          </option>
                        )}
                        {orgOptions.employmentTypes.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const d = getDefaultLeaveQuotasForEmployment(
                            editStaffForm.employmentType,
                            editStaffForm.serviceTenureYears
                          );
                          setEditStaffForm((p) => ({
                            ...p,
                            annualQuota: d.annualQuota,
                            sickQuota: d.sickQuota,
                            personalQuota: d.personalQuota,
                          }));
                        }}
                        title="ตั้งค่าเพดานลาพักผ่อน/ป่วย/กิจ ตามเกณฑ์มาตรฐานของประเภทบุคลากรที่เลือก"
                        className="min-h-[42px] px-2.5 py-2 border border-violet-200 bg-violet-50 text-violet-900 rounded-xl text-[11px] font-semibold hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                      >
                        ใช้เกณฑ์มาตรฐาน
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      อีเมลส่วนตัว {loadingContact ? '(กำลังโหลด...)' : ''}
                    </label>
                    <input
                      type="email"
                      value={editStaffForm.email}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, email: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรศัพท์</label>
                    <input
                      type="text"
                      value={editStaffForm.phone}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">LINE User ID</label>
                    <input
                      type="text"
                      value={editStaffForm.lineUserId}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, lineUserId: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">อายุราชการ (ปี)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={editStaffForm.serviceTenureYears}
                      onChange={(e) =>
                        setEditStaffForm((p) => ({ ...p, serviceTenureYears: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                    <span className="block text-[10px] text-violet-800 mt-0.5 tabular-nums">
                      เพดานรวม {getAnnualCarryOverCap(editStaffForm.serviceTenureYears, editStaffForm.employmentType)} วัน
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">พักผ่อน/ปี</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editStaffForm.annualQuota}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, annualQuota: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สะสมยกมา</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editStaffForm.annualCarryOver}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, annualCarryOver: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">พักผ่อนใช้ไป</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editStaffForm.annualUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, annualUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ป่วยใช้ไป</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editStaffForm.sickUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, sickUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เพดานป่วย</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editStaffForm.sickQuota}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, sickQuota: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เพดานลากิจ</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editStaffForm.personalQuota}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, personalQuota: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ลากิจใช้ไป</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editStaffForm.personalUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, personalUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">อบรม/ศึกษา (วัน)</label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={editStaffForm.trainingUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, trainingUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ลาคลอด (วัน)</label>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={editStaffForm.maternityUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, maternityUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">อุปสมบท/ฮัจญ์ (วัน)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editStaffForm.ordinationUsed}
                      onChange={(e) => setEditStaffForm((p) => ({ ...p, ordinationUsed: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingStaff(null)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingStaffEdit}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    {savingStaffEdit ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: CONFIRM DELETE STAFF */}
      <AnimatePresence>
        {deletingStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    ยืนยันการลบบัญชีบุคลากร
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    คุณต้องการลบข้อมูลของ <strong>{deletingStaff.displayName}</strong> ออกจากระบบฐานข้อมูลหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingStaff(null)}
                  className="min-h-[40px] px-4 py-2 text-xs text-slate-600 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={processingDeleteStaff}
                  onClick={confirmDeleteStaff}
                  className="min-h-[40px] px-4 py-2 bg-red-700 text-white text-xs font-semibold rounded-xl hover:bg-red-800 cursor-pointer"
                >
                  {processingDeleteStaff ? 'กำลังลบ...' : 'ยืนยันลบบุคลากร'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: CREATE LEAVE REQUEST ON BEHALF OF STAFF */}
      <AnimatePresence>
        {showCreateRequest && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">สร้างคำขอลาแทนเจ้าหน้าที่</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateRequest(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateRequestSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เจ้าหน้าที่ผู้ลา</label>
                  <select
                    value={newReqForm.applicantUid}
                    onChange={(e) => setNewReqForm((p) => ({ ...p, applicantUid: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    {allUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({resolveDepartmentGroupLabel(u.departmentGroup, orgOptions)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทการลา</label>
                    <select
                      value={newReqForm.leaveType}
                      onChange={(e) => {
                        const lt = e.target.value as LeaveType;
                        const dates =
                          newReqForm.dateMode === 'multi'
                            ? normalizeSelectedDates(newReqForm.selectedDates, MAX_MULTI_BOOKING_DATES)
                            : enumerateDateSpan(newReqForm.startDate, newReqForm.endDate, 90);
                        setNewReqForm((p) => ({
                          ...p,
                          leaveType: lt,
                          totalDays: computeAdminFormDays(dates, lt, dates.length === 1 ? p.dayPortion : 'full', p.dayOverrides),
                        }));
                      }}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((lt) => (
                        <option key={lt} value={lt}>
                          {LEAVE_TYPE_LABELS[lt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สถานะคำขอ</label>
                    <select
                      value={newReqForm.status}
                      onChange={(e) => setNewReqForm((p) => ({ ...p, status: e.target.value as LeaveStatus }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      <option value="approved">อนุมัติแล้ว (ตัดยอดทันที)</option>
                      <option value="pending">รอพิจารณา</option>
                      <option value="rejected">ไม่อนุมัติ</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2 space-y-2.5 border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">วันที่ขอลา / ขอหยุด</span>
                      <div className="inline-flex p-0.5 bg-white border border-slate-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => {
                            const fromSpan = enumerateDateSpan(newReqForm.startDate, newReqForm.endDate, MAX_MULTI_BOOKING_DATES);
                            const nextDates = fromSpan.length > 0 ? fromSpan : [todayIso];
                            setNewReqForm((p) => ({
                              ...p,
                              dateMode: 'multi',
                              selectedDates: nextDates,
                              totalDays: computeAdminFormDays(nextDates, p.leaveType, nextDates.length === 1 ? p.dayPortion : 'full', p.dayOverrides),
                            }));
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            newReqForm.dateMode === 'multi' ? 'bg-violet-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          หลายวัน (ไม่ติดกันได้)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const sorted = normalizeSelectedDates(newReqForm.selectedDates, MAX_MULTI_BOOKING_DATES);
                            const sd = sorted[0] || newReqForm.startDate;
                            const ed = sorted[sorted.length - 1] || sd;
                            const span = enumerateDateSpan(sd, ed, 90);
                            setNewReqForm((p) => ({
                              ...p,
                              dateMode: 'range',
                              startDate: sd,
                              endDate: ed,
                              dayPortion: span.length === 1 ? p.dayPortion : 'full',
                              totalDays: computeAdminFormDays(span, p.leaveType, span.length === 1 ? p.dayPortion : 'full', p.dayOverrides),
                            }));
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            newReqForm.dateMode === 'range' ? 'bg-violet-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          ช่วงวันต่อเนื่อง
                        </button>
                      </div>
                    </div>

                    {newReqForm.dateMode === 'multi' ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={newReqForm.draftDate}
                            onChange={(e) => setNewReqForm((p) => ({ ...p, draftDate: e.target.value }))}
                            className="flex-1 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono-nums bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!SCHEMA_LIMITS.DATE_PATTERN.test(newReqForm.draftDate)) return;
                              const nextDates = normalizeSelectedDates(
                                [...newReqForm.selectedDates, newReqForm.draftDate],
                                MAX_MULTI_BOOKING_DATES
                              );
                              const nextPortion: DayPortion = nextDates.length === 1 ? newReqForm.dayPortion : 'full';
                              setNewReqForm((p) => ({
                                ...p,
                                selectedDates: nextDates,
                                startDate: nextDates[0] || p.startDate,
                                endDate: nextDates[nextDates.length - 1] || p.endDate,
                                dayPortion: nextPortion,
                                totalDays: computeAdminFormDays(nextDates, p.leaveType, nextPortion, p.dayOverrides),
                              }));
                            }}
                            className="min-h-[38px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-lg hover:bg-violet-800 cursor-pointer shrink-0"
                          >
                            + เพิ่มวัน
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {newReqForm.selectedDates.map((iso) => (
                            <span
                              key={iso}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-violet-200 text-xs font-mono-nums text-violet-950"
                            >
                              {formatThaiShortDate(iso)}
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDates = newReqForm.selectedDates.filter((d) => d !== iso);
                                  const nextPortion: DayPortion = nextDates.length === 1 ? newReqForm.dayPortion : 'full';
                                  setNewReqForm((p) => ({
                                    ...p,
                                    selectedDates: nextDates,
                                    dayPortion: nextPortion,
                                    totalDays: computeAdminFormDays(nextDates, p.leaveType, nextPortion, p.dayOverrides),
                                  }));
                                }}
                                className="text-slate-400 hover:text-red-700 font-bold cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          {newReqForm.selectedDates.length === 0 && (
                            <span className="text-[11px] text-slate-500">ยังไม่ได้เลือกวันที่</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">ตั้งแต่วันที่</label>
                          <input
                            type="date"
                            required
                            value={newReqForm.startDate}
                            onChange={(e) => {
                              const sd = e.target.value;
                              const ed = sd > newReqForm.endDate ? sd : newReqForm.endDate;
                              const span = enumerateDateSpan(sd, ed, 90);
                              const nextPortion: DayPortion = span.length === 1 ? newReqForm.dayPortion : 'full';
                              setNewReqForm((p) => ({
                                ...p,
                                startDate: sd,
                                endDate: ed,
                                dayPortion: nextPortion,
                                totalDays: computeAdminFormDays(span, p.leaveType, nextPortion, p.dayOverrides),
                              }));
                            }}
                            className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">ถึงวันที่</label>
                          <input
                            type="date"
                            required
                            min={newReqForm.startDate}
                            value={newReqForm.endDate}
                            onChange={(e) => {
                              const ed = e.target.value;
                              const span = enumerateDateSpan(newReqForm.startDate, ed, 90);
                              const nextPortion: DayPortion = span.length === 1 ? newReqForm.dayPortion : 'full';
                              setNewReqForm((p) => ({
                                ...p,
                                endDate: ed,
                                dayPortion: nextPortion,
                                totalDays: computeAdminFormDays(span, p.leaveType, nextPortion, p.dayOverrides),
                              }));
                            }}
                            className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {newReqResolvedDates.length > 0 && (
                    <div className="sm:col-span-2 border border-violet-200/80 rounded-xl p-3 bg-violet-50/35 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-violet-950">
                          กำหนดประเภทและวัตถุประสงค์แยกตามวัน ({newReqResolvedDates.length} วัน)
                        </span>
                        {Object.keys(newReqForm.dayOverrides).length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setNewReqForm((p) => ({
                                ...p,
                                dayOverrides: {},
                                totalDays: computeAdminFormDays(newReqResolvedDates, p.leaveType, p.dayPortion, {}),
                              }))
                            }
                            className="text-[11px] font-semibold text-violet-800 hover:underline cursor-pointer"
                          >
                            รีเซ็ตให้เหมือนค่าหลักทุกวัน
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                        {newReqResolvedDates.map((iso) => {
                          const ov = newReqForm.dayOverrides[iso];
                          const effLt = ov?.leaveType || newReqForm.leaveType;
                          return (
                            <div
                              key={iso}
                              className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 font-mono-nums">
                                  {formatThaiShortDate(iso)}
                                </span>
                                <select
                                  value={effLt}
                                  onChange={(e) => {
                                    const nextLt = e.target.value as LeaveType;
                                    setNewReqForm((p) => {
                                      const nextOverrides = {
                                        ...p.dayOverrides,
                                        [iso]: { ...p.dayOverrides[iso], leaveType: nextLt },
                                      };
                                      return {
                                        ...p,
                                        dayOverrides: nextOverrides,
                                        totalDays: computeAdminFormDays(
                                          newReqResolvedDates,
                                          p.leaveType,
                                          newReqResolvedDates.length === 1 ? p.dayPortion : 'full',
                                          nextOverrides
                                        ),
                                      };
                                    });
                                  }}
                                  className="min-h-[32px] px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white"
                                >
                                  {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((lt) => (
                                    <option key={lt} value={lt}>
                                      {LEAVE_TYPE_LABELS[lt]}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                maxLength={SCHEMA_LIMITS.DAY_REASON_MAX}
                                value={ov?.reason ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNewReqForm((p) => ({
                                    ...p,
                                    dayOverrides: {
                                      ...p.dayOverrides,
                                      [iso]: { ...p.dayOverrides[iso], reason: val },
                                    },
                                  }));
                                }}
                                placeholder="เหตุผลเฉพาะวันนี้ (เว้นว่างเพื่อใช้เหตุผลหลักด้านล่าง)"
                                className="w-full min-h-[32px] px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-slate-50/70 focus:bg-white"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {newReqResolvedDates.length === 1 && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ช่วงเวลาการลา (เต็มวัน / ครึ่งวัน 0.5 วัน)
                      </label>
                      <select
                        value={newReqForm.dayPortion}
                        onChange={(e) => {
                          const portion = e.target.value as DayPortion;
                          setNewReqForm((p) => ({
                            ...p,
                            dayPortion: portion,
                            totalDays: portion === 'full' ? 1 : 0.5,
                          }));
                        }}
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      >
                        {(Object.keys(DAY_PORTION_LABELS) as DayPortion[]).map((dp) => (
                          <option key={dp} value={dp}>
                            {DAY_PORTION_LABELS[dp]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนวันลา (วัน)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={180}
                      value={newReqForm.totalDays}
                      onChange={(e) => setNewReqForm((p) => ({ ...p, totalDays: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ปฏิบัติงานแทน</label>
                    <input
                      type="text"
                      value={newReqForm.substituteName}
                      onChange={(e) => setNewReqForm((p) => ({ ...p, substituteName: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
                {newReqBlockedDates.length > 0 && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
                    ไม่สามารถบันทึกได้: วันที่ {newReqBlockedDates.join(', ')} มีผู้จองครบ {DAILY_LEAVE_HARD_CAP} คนแล้ว
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เหตุผลการลา (หลัก)</label>
                  <textarea
                    rows={2}
                    required={newReqResolvedDates.some(
                      (d) => !(newReqForm.dayOverrides[d]?.reason || '').trim()
                    )}
                    value={newReqForm.reason}
                    onChange={(e) => setNewReqForm((p) => ({ ...p, reason: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateRequest(false)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={creatingReq || newReqBlockedDates.length > 0 || newReqResolvedDates.length === 0}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-50 cursor-pointer"
                  >
                    {creatingReq ? 'กำลังบันทึก...' : 'บันทึกรายการลา'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: EDIT LEAVE REQUEST */}
      <AnimatePresence>
        {editingRequest && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">
                  แก้ไขคำขอลา: {editingRequest.applicantName}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingRequest(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleUpdateRequestSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทการลา</label>
                    <select
                      value={editReqForm.leaveType}
                      onChange={(e) => {
                        const lt = e.target.value as LeaveType;
                        setEditReqForm((p) => ({
                          ...p,
                          leaveType: lt,
                          totalDays: computeAdminFormDays(
                            editReqResolvedDates,
                            lt,
                            editReqResolvedDates.length === 1 ? p.dayPortion : 'full',
                            p.dayOverrides
                          ),
                        }));
                      }}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((lt) => (
                        <option key={lt} value={lt}>
                          {LEAVE_TYPE_LABELS[lt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">สถานะ</label>
                    <select
                      value={editReqForm.status}
                      onChange={(e) => setEditReqForm((p) => ({ ...p, status: e.target.value as LeaveStatus }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(LEAVE_STATUS_LABELS) as LeaveStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {LEAVE_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2 space-y-2.5 border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">วันที่ขอลา / ขอหยุด</span>
                      <div className="inline-flex p-0.5 bg-white border border-slate-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => {
                            const fromSpan = enumerateDateSpan(editReqForm.startDate, editReqForm.endDate, MAX_MULTI_BOOKING_DATES);
                            const nextDates = fromSpan.length > 0 ? fromSpan : editReqForm.selectedDates;
                            setEditReqForm((p) => ({
                              ...p,
                              dateMode: 'multi',
                              selectedDates: nextDates,
                              totalDays: computeAdminFormDays(nextDates, p.leaveType, nextDates.length === 1 ? p.dayPortion : 'full', p.dayOverrides),
                            }));
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            editReqForm.dateMode === 'multi' ? 'bg-violet-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          หลายวัน (ไม่ติดกันได้)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const sorted = normalizeSelectedDates(editReqForm.selectedDates, MAX_MULTI_BOOKING_DATES);
                            const sd = sorted[0] || editReqForm.startDate;
                            const ed = sorted[sorted.length - 1] || sd;
                            const span = enumerateDateSpan(sd, ed, 90);
                            setEditReqForm((p) => ({
                              ...p,
                              dateMode: 'range',
                              startDate: sd,
                              endDate: ed,
                              dayPortion: span.length === 1 ? p.dayPortion : 'full',
                              totalDays: computeAdminFormDays(span, p.leaveType, span.length === 1 ? p.dayPortion : 'full', p.dayOverrides),
                            }));
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            editReqForm.dateMode === 'range' ? 'bg-violet-900 text-white' : 'text-slate-600'
                          }`}
                        >
                          ช่วงวันต่อเนื่อง
                        </button>
                      </div>
                    </div>

                    {editReqForm.dateMode === 'multi' ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={editReqForm.draftDate}
                            onChange={(e) => setEditReqForm((p) => ({ ...p, draftDate: e.target.value }))}
                            className="flex-1 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono-nums bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!SCHEMA_LIMITS.DATE_PATTERN.test(editReqForm.draftDate)) return;
                              const nextDates = normalizeSelectedDates(
                                [...editReqForm.selectedDates, editReqForm.draftDate],
                                MAX_MULTI_BOOKING_DATES
                              );
                              const nextPortion: DayPortion = nextDates.length === 1 ? editReqForm.dayPortion : 'full';
                              setEditReqForm((p) => ({
                                ...p,
                                selectedDates: nextDates,
                                startDate: nextDates[0] || p.startDate,
                                endDate: nextDates[nextDates.length - 1] || p.endDate,
                                dayPortion: nextPortion,
                                totalDays: computeAdminFormDays(nextDates, p.leaveType, nextPortion, p.dayOverrides),
                              }));
                            }}
                            className="min-h-[38px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-lg hover:bg-violet-800 cursor-pointer shrink-0"
                          >
                            + เพิ่มวัน
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {editReqForm.selectedDates.map((iso) => (
                            <span
                              key={iso}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-violet-200 text-xs font-mono-nums text-violet-950"
                            >
                              {formatThaiShortDate(iso)}
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDates = editReqForm.selectedDates.filter((d) => d !== iso);
                                  const nextPortion: DayPortion = nextDates.length === 1 ? editReqForm.dayPortion : 'full';
                                  setEditReqForm((p) => ({
                                    ...p,
                                    selectedDates: nextDates,
                                    dayPortion: nextPortion,
                                    totalDays: computeAdminFormDays(nextDates, p.leaveType, nextPortion, p.dayOverrides),
                                  }));
                                }}
                                className="text-slate-400 hover:text-red-700 font-bold cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">ตั้งแต่วันที่</label>
                          <input
                            type="date"
                            required
                            value={editReqForm.startDate}
                            onChange={(e) => {
                              const sd = e.target.value;
                              setEditReqForm((p) => {
                                const ed = sd > p.endDate ? sd : p.endDate;
                                const span = enumerateDateSpan(sd, ed, 90);
                                const nextPortion: DayPortion = span.length === 1 ? p.dayPortion : 'full';
                                return {
                                  ...p,
                                  startDate: sd,
                                  endDate: ed,
                                  dayPortion: nextPortion,
                                  totalDays: computeAdminFormDays(span, p.leaveType, nextPortion, p.dayOverrides),
                                };
                              });
                            }}
                            className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">ถึงวันที่</label>
                          <input
                            type="date"
                            required
                            min={editReqForm.startDate}
                            value={editReqForm.endDate}
                            onChange={(e) => {
                              const ed = e.target.value;
                              setEditReqForm((p) => {
                                const span = enumerateDateSpan(p.startDate, ed, 90);
                                const nextPortion: DayPortion = span.length === 1 ? p.dayPortion : 'full';
                                return {
                                  ...p,
                                  endDate: ed,
                                  dayPortion: nextPortion,
                                  totalDays: computeAdminFormDays(span, p.leaveType, nextPortion, p.dayOverrides),
                                };
                              });
                            }}
                            className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-sm font-mono-nums bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {editReqResolvedDates.length > 0 && (
                    <div className="sm:col-span-2 border border-violet-200/80 rounded-xl p-3 bg-violet-50/35 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-violet-950">
                          กำหนดประเภทและวัตถุประสงค์แยกตามวัน ({editReqResolvedDates.length} วัน)
                        </span>
                        {Object.keys(editReqForm.dayOverrides).length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditReqForm((p) => ({
                                ...p,
                                dayOverrides: {},
                                totalDays: computeAdminFormDays(editReqResolvedDates, p.leaveType, p.dayPortion, {}),
                              }))
                            }
                            className="text-[11px] font-semibold text-violet-800 hover:underline cursor-pointer"
                          >
                            รีเซ็ตให้เหมือนค่าหลักทุกวัน
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                        {editReqResolvedDates.map((iso) => {
                          const ov = editReqForm.dayOverrides[iso];
                          const effLt = ov?.leaveType || editReqForm.leaveType;
                          return (
                            <div
                              key={iso}
                              className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 font-mono-nums">
                                  {formatThaiShortDate(iso)}
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={ov?.status || (editReqForm.status === 'rejected' ? 'rejected' : editReqForm.status === 'approved' ? 'approved' : 'pending')}
                                    onChange={(e) => {
                                      const nextSt = e.target.value as 'pending' | 'approved' | 'rejected';
                                      setEditReqForm((p) => {
                                        const nextOverrides = {
                                          ...p.dayOverrides,
                                          [iso]: { ...p.dayOverrides[iso], status: nextSt },
                                        };
                                        const activeDates = editReqResolvedDates.filter(
                                          (d) => (nextOverrides[d]?.status || (p.status === 'rejected' ? 'rejected' : 'approved')) !== 'rejected'
                                        );
                                        return {
                                          ...p,
                                          dayOverrides: nextOverrides,
                                          totalDays:
                                            activeDates.length > 0
                                              ? computeAdminFormDays(
                                                  activeDates,
                                                  p.leaveType,
                                                  activeDates.length === 1 ? p.dayPortion : 'full',
                                                  nextOverrides
                                                )
                                              : p.totalDays,
                                        };
                                      });
                                    }}
                                    className="min-h-[32px] px-2 py-1 border border-slate-200 rounded-lg text-[11px] bg-white"
                                  >
                                    <option value="pending">รอพิจารณา</option>
                                    <option value="approved">อนุมัติ</option>
                                    <option value="rejected">ไม่อนุมัติ</option>
                                  </select>
                                  <select
                                    value={effLt}
                                    onChange={(e) => {
                                      const nextLt = e.target.value as LeaveType;
                                      setEditReqForm((p) => {
                                        const nextOverrides = {
                                          ...p.dayOverrides,
                                          [iso]: { ...p.dayOverrides[iso], leaveType: nextLt },
                                        };
                                        return {
                                          ...p,
                                          dayOverrides: nextOverrides,
                                          totalDays: computeAdminFormDays(
                                            editReqResolvedDates,
                                            p.leaveType,
                                            editReqResolvedDates.length === 1 ? p.dayPortion : 'full',
                                            nextOverrides
                                          ),
                                        };
                                      });
                                    }}
                                    className="min-h-[32px] px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white"
                                  >
                                    {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((lt) => (
                                      <option key={lt} value={lt}>
                                        {LEAVE_TYPE_LABELS[lt]}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <input
                                type="text"
                                maxLength={SCHEMA_LIMITS.DAY_REASON_MAX}
                                value={ov?.reason ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditReqForm((p) => ({
                                    ...p,
                                    dayOverrides: {
                                      ...p.dayOverrides,
                                      [iso]: { ...p.dayOverrides[iso], reason: val },
                                    },
                                  }));
                                }}
                                placeholder="เหตุผลเฉพาะวันนี้ (เว้นว่างเพื่อใช้เหตุผลหลักด้านล่าง)"
                                className="w-full min-h-[32px] px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-slate-50/70 focus:bg-white"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {((editReqForm.dateMode === 'multi' && editReqForm.selectedDates.length === 1) ||
                    (editReqForm.dateMode === 'range' && editReqForm.startDate === editReqForm.endDate)) && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ช่วงเวลาการลา (เต็มวัน / ครึ่งวัน 0.5 วัน)
                      </label>
                      <select
                        value={editReqForm.dayPortion}
                        onChange={(e) => {
                          const portion = e.target.value as DayPortion;
                          setEditReqForm((p) => ({
                            ...p,
                            dayPortion: portion,
                            totalDays: portion === 'full' ? (p.totalDays === 0.5 ? 1 : p.totalDays) : 0.5,
                          }));
                        }}
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      >
                        {(Object.keys(DAY_PORTION_LABELS) as DayPortion[]).map((dp) => (
                          <option key={dp} value={dp}>
                            {DAY_PORTION_LABELS[dp]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนวันลา</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={180}
                      value={editReqForm.totalDays}
                      onChange={(e) => setEditReqForm((p) => ({ ...p, totalDays: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ปฏิบัติงานแทน</label>
                    <input
                      type="text"
                      value={editReqForm.substituteName}
                      onChange={(e) => setEditReqForm((p) => ({ ...p, substituteName: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เหตุผลการลา (หลัก)</label>
                  <textarea
                    rows={2}
                    required={editReqResolvedDates.some(
                      (d) => !(editReqForm.dayOverrides[d]?.reason || '').trim()
                    )}
                    value={editReqForm.reason}
                    onChange={(e) => setEditReqForm((p) => ({ ...p, reason: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุหัวหน้างาน / แอดมิน</label>
                  <input
                    type="text"
                    value={editReqForm.supervisorNote}
                    onChange={(e) => setEditReqForm((p) => ({ ...p, supervisorNote: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingRequest(null)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingReqEdit || (editReqForm.dateMode === 'multi' && editReqForm.selectedDates.length === 0)}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingReqEdit ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: CONFIRM DELETE LEAVE REQUEST */}
      <AnimatePresence>
        {deletingRequest && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">ยืนยันการลบคำขอลา</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    คุณต้องการลบคำขอลาของ <strong>{deletingRequest.applicantName}</strong> ({formatRequestDateSummary(deletingRequest, 6)}) หรือไม่? ระบบจะคืนโควต้าวันลาและจำนวนผู้ลาต่อวันให้อัตโนมัติ
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingRequest(null)}
                  className="min-h-[40px] px-4 py-2 text-xs text-slate-600 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={processingDeleteReq}
                  onClick={confirmDeleteRequest}
                  className="min-h-[40px] px-4 py-2 bg-red-700 text-white text-xs font-semibold rounded-xl hover:bg-red-800 cursor-pointer"
                >
                  {processingDeleteReq ? 'กำลังลบ...' : 'ยืนยันลบคำขอลา'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: CREATE/EDIT ANNOUNCEMENT */}
      <AnimatePresence>
        {showAnnModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingAnn ? 'แก้ไขประกาศหน่วยงาน' : 'สร้างประกาศใหม่'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAnnModal(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveAnnouncement} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หัวข้อประกาศ</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                    value={annForm.title}
                    onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">หมวดหมู่</label>
                    <select
                      value={annForm.category}
                      onChange={(e) =>
                        setAnnForm((p) => ({ ...p, category: e.target.value as AnnouncementCategory }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {ANNOUNCEMENT_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ประกาศ</label>
                    <input
                      type="date"
                      required
                      value={annForm.publishedDate}
                      onChange={(e) => setAnnForm((p) => ({ ...p, publishedDate: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เนื้อหาสาระสำคัญ</label>
                  <textarea
                    rows={4}
                    required
                    maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX}
                    value={annForm.summary}
                    onChange={(e) => setAnnForm((p) => ({ ...p, summary: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ภาพปกข่าวประชาสัมพันธ์ (ไม่บังคับ)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingAnnImg ? 'กำลังอัปโหลด...' : 'อัปโหลดภาพปก'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingAnnImg}
                        onChange={handleAdminAnnImgUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={annForm.imageUrl}
                      onChange={(e) => setAnnForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="URL ภาพปก"
                      className="flex-1 min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-6">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annForm.isPinned}
                      onChange={(e) => setAnnForm((p) => ({ ...p, isPinned: e.target.checked }))}
                      className="w-4 h-4 accent-violet-900"
                    />
                    ปักหมุดเป็นประกาศสำคัญ
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annForm.isPublished}
                      onChange={(e) => setAnnForm((p) => ({ ...p, isPublished: e.target.checked }))}
                      className="w-4 h-4 accent-violet-900"
                    />
                    เผยแพร่สู่หน้าเว็บไซต์สาธารณะ
                  </label>
                </div>
                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAnnModal(false)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingAnn || uploadingAnnImg}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    {savingAnn ? 'กำลังบันทึก...' : 'บันทึกประกาศ'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: CREATE/EDIT ACTIVITY ALBUM */}
      <AnimatePresence>
        {showAlbumModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingAlbum ? 'แก้ไขภาพกิจกรรม' : 'เพิ่มภาพกิจกรรมใหม่'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAlbumModal(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveAlbum} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อกิจกรรม *</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.ALBUM_TITLE_MAX}
                    value={albumForm.title}
                    onChange={(e) => setAlbumForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">หมวดหมู่</label>
                    <select
                      value={albumForm.category}
                      onChange={(e) =>
                        setAlbumForm((p) => ({ ...p, category: e.target.value as ActivityCategory }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {(Object.keys(ACTIVITY_CATEGORY_LABELS) as ActivityCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {ACTIVITY_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">วันที่จัดกิจกรรม</label>
                    <input
                      type="date"
                      required
                      value={albumForm.eventDate}
                      onChange={(e) => setAlbumForm((p) => ({ ...p, eventDate: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ถ่ายภาพ / ผู้จัด</label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.PHOTOGRAPHER_MAX}
                    value={albumForm.photographer}
                    onChange={(e) => setAlbumForm((p) => ({ ...p, photographer: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-slate-700">
                    อัปโหลดรูปภาพกิจกรรม (เลือกได้หลายภาพ สูงสุด {MAX_ALBUM_GALLERY_PHOTOS} ภาพ) *
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingAlbumImg ? 'กำลังอัปโหลด...' : 'เลือกไฟล์รูป (หลายภาพ)'}
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingAlbumImg || albumForm.galleryImages.length >= MAX_ALBUM_GALLERY_PHOTOS}
                        onChange={handleAdminAlbumImgUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={albumForm.imageUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAlbumForm((p) => ({
                          ...p,
                          imageUrl: val,
                          galleryImages: val.trim()
                            ? Array.from(new Set([val.trim(), ...p.galleryImages])).slice(
                                0,
                                MAX_ALBUM_GALLERY_PHOTOS
                              )
                            : p.galleryImages,
                        }));
                      }}
                      placeholder="/media/... หรือ URL ภาพปก"
                      className="flex-1 min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  {albumForm.galleryImages.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                      {albumForm.galleryImages.map((imgUrl, idx) => {
                        const isCover = imgUrl === albumForm.imageUrl;
                        return (
                          <div
                            key={`${imgUrl}-${idx}`}
                            className={`relative aspect-square rounded-xl overflow-hidden border ${
                              isCover ? 'border-violet-700 ring-2 ring-violet-500/30' : 'border-slate-200'
                            }`}
                          >
                            <ResilientImage
                              src={imgUrl}
                              alt={`ภาพกิจกรรมที่ ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 p-1 bg-slate-950/65 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => setAlbumForm((p) => ({ ...p, imageUrl: imgUrl }))}
                                className="text-[10px] font-semibold text-white hover:text-violet-200 cursor-pointer"
                              >
                                {isCover ? 'ภาพปก' : 'ตั้งปก'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAlbumForm((p) => {
                                    const filtered = p.galleryImages.filter((u) => u !== imgUrl);
                                    return {
                                      ...p,
                                      galleryImages: filtered,
                                      imageUrl:
                                        p.imageUrl === imgUrl ? filtered[0] || '' : p.imageUrl,
                                    };
                                  })
                                }
                                className="text-[10px] text-red-200 hover:text-white cursor-pointer"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">คำบรรยายกิจกรรม</label>
                  <textarea
                    rows={3}
                    required
                    maxLength={SCHEMA_LIMITS.ALBUM_DESC_MAX}
                    value={albumForm.description}
                    onChange={(e) => setAlbumForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-6">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={albumForm.isPinned}
                      onChange={(e) => setAlbumForm((p) => ({ ...p, isPinned: e.target.checked }))}
                      className="w-4 h-4 accent-violet-900"
                    />
                    ปักหมุดภาพเด่นหน้าแรก
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={albumForm.isPublished}
                      onChange={(e) => setAlbumForm((p) => ({ ...p, isPublished: e.target.checked }))}
                      className="w-4 h-4 accent-violet-900"
                    />
                    เผยแพร่ในอัลบั้มสาธารณะ
                  </label>
                </div>
                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAlbumModal(false)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingAlbum || uploadingAlbumImg}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    {savingAlbum ? 'กำลังบันทึก...' : 'บันทึกภาพกิจกรรม'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: OFFICIAL PDF FORM */}
      <AnimatePresence>
        {printingRequest && (
          <OfficialLeavePrintModal
            request={printingRequest}
            applicantProfile={
              allUsers.find((u) => u.uid === printingRequest.applicantUid) || null
            }
            customHolidays={customHolidays}
            orgOptions={orgOptions}
            onClose={() => setPrintingRequest(null)}
          />
        )}
      </AnimatePresence>

      {/* MODAL: ORG OPTIONS MANAGER (สายงาน / ตำแหน่ง / ประเภทการจ้าง) */}
      <AnimatePresence>
        {showOrgOptionsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  ตั้งค่า ประเภทบุคลากร · สายงาน · ตำแหน่ง ของกลุ่มงาน
                </h3>
                <button
                  type="button"
                  onClick={() => setShowOrgOptionsModal(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <OrgOptionsManagerPanel
                orgOptions={orgOptions}
                actorName={currentUser.displayName}
                onSaved={() => {
                  setFeedback({
                    type: 'ok',
                    text: 'บันทึกตัวเลือกสายงาน ตำแหน่ง และประเภทการจ้างเรียบร้อยแล้ว',
                  });
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: BULK CSV STAFF IMPORT & SAMPLE EXPORT */}
      <StaffCsvImportModal
        open={showCsvImportModal}
        onClose={() => setShowCsvImportModal(false)}
        existingUsers={allUsers}
        orgOptions={orgOptions}
        actorCanAssignAdmin={
          currentUser.role === 'admin' ||
          Boolean(
            auth.currentUser?.emailVerified &&
              auth.currentUser?.email === BOOTSTRAP_ADMIN_EMAIL
          )
        }
        onImportCompleted={(summaryText) => {
          setFeedback({ type: 'ok', text: summaryText });
        }}
      />

      {/* MODAL: BULK CSV LEAVE IMPORT & SAMPLE EXPORT */}
      <LeaveCsvImportModal
        open={showLeaveCsvImportModal}
        onClose={() => setShowLeaveCsvImportModal(false)}
        actorUser={currentUser}
        existingUsers={allUsers}
        existingRequests={allRequests}
        customHolidays={customHolidays}
        onImportCompleted={(summaryText) => {
          setFeedback({ type: 'ok', text: summaryText });
        }}
      />

      {/* MODAL: PROVISION USERNAME & INITIAL PASSWORD FOR EXISTING STAFF WITHOUT AUTH CREDENTIALS */}
      <AnimatePresence>
        {showProvisionCredentialsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-7 max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    ออก Username และรหัสผ่านเริ่มต้นให้สมาชิกในระบบ
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    สร้างบัญชีเข้าสู่ระบบให้สมาชิกที่ยังไม่มีรหัสผ่าน (เช่น รายชื่อที่นำเข้าจากไฟล์ CSV) พร้อมย้ายประวัติการลาให้ครบถ้วน
                  </p>
                </div>
                <button
                  type="button"
                  disabled={provisioningCredentials}
                  onClick={() => setShowProvisionCredentialsModal(false)}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!provisionResult ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      รหัสผ่านเริ่มต้นที่จะกำหนดให้สมาชิกทั้งหมด ({staffPendingCredentials.length} คน)
                    </label>
                    <input
                      type="text"
                      disabled={provisioningCredentials}
                      value={bulkDefaultPassword}
                      onChange={(e) => setBulkDefaultPassword(e.target.value)}
                      placeholder="อย่างน้อย 6 ตัวอักษร เช่น Surin@1234"
                      className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      สมาชิกสามารถเปลี่ยนรหัสผ่านของตนเองได้ภายหลังที่เมนูข้อมูลส่วนตัวหลังเข้าสู่ระบบ
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70 max-h-52 overflow-y-auto space-y-1.5">
                    <p className="text-xs font-semibold text-slate-700 mb-1">
                      รายชื่อสมาชิกที่จะได้รับบัญชี Username อัตโนมัติ:
                    </p>
                    {staffPendingCredentials.map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between text-xs bg-white border border-slate-200/80 rounded-lg px-3 py-1.5"
                      >
                        <span className="font-medium text-slate-900">{u.displayName}</span>
                        <span className="text-slate-500">{u.position}</span>
                      </div>
                    ))}
                  </div>

                  {provisioningCredentials && provisionProgress && (
                    <div className="p-3 bg-violet-50 border border-violet-200 rounded-xl text-xs text-violet-900">
                      กำลังสร้างบัญชี {provisionProgress.current}/{provisionProgress.total}:{' '}
                      <strong>{provisionProgress.displayName}</strong>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={provisioningCredentials}
                      onClick={() => setShowProvisionCredentialsModal(false)}
                      className="min-h-[42px] px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={
                        provisioningCredentials ||
                        staffPendingCredentials.length === 0 ||
                        bulkDefaultPassword.length < 6
                      }
                      onClick={async () => {
                        setProvisioningCredentials(true);
                        setProvisionProgress(null);
                        try {
                          const res = await adminProvisionCredentialsForExistingStaff({
                            targets: staffPendingCredentials,
                            allUsers,
                            allRequests,
                            allShifts,
                            defaultPassword: bulkDefaultPassword,
                            onProgress: (p) => setProvisionProgress(p),
                          });
                          setProvisionResult(res);
                          if (res.provisionedCount > 0) {
                            setFeedback({
                              type: 'ok',
                              text: `ออก Username และรหัสผ่านเริ่มต้นเรียบร้อยแล้ว ${res.provisionedCount} รายชื่อ — สมาชิกสามารถเลือกรายชื่อจากดรอปดาวน์หน้าเข้าสู่ระบบได้ทันที`,
                            });
                          }
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'ไม่สามารถออกบัญชีเข้าสู่ระบบได้',
                          });
                        } finally {
                          setProvisioningCredentials(false);
                        }
                      }}
                      className="min-h-[42px] px-5 py-2 bg-violet-900 text-white rounded-xl text-xs font-semibold hover:bg-violet-800 disabled:opacity-50 cursor-pointer"
                    >
                      {provisioningCredentials
                        ? 'กำลังดำเนินการ...'
                        : `ยืนยันออกบัญชี (${staffPendingCredentials.length} คน)`}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                    <p className="font-bold">
                      สร้างบัญชีเข้าสู่ระบบสำเร็จ {provisionResult.provisionedCount} รายชื่อ
                      {provisionResult.failedCount > 0
                        ? ` · ไม่สำเร็จ ${provisionResult.failedCount} รายชื่อ`
                        : ''}
                    </p>
                    <p>
                      รหัสผ่านเริ่มต้น: <strong className="font-mono">{bulkDefaultPassword}</strong>
                    </p>
                  </div>

                  {provisionResult.credentials.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-2 px-3">ชื่อ-นามสกุล</th>
                            <th className="py-2 px-3">Username</th>
                            <th className="py-2 px-3">รหัสผ่านเริ่มต้น</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {provisionResult.credentials.map((c) => (
                            <tr key={c.uid}>
                              <td className="py-2 px-3 font-medium text-slate-900">{c.displayName}</td>
                              <td className="py-2 px-3 font-mono text-violet-900 font-semibold">
                                @{c.username}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-700">{bulkDefaultPassword}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {provisionResult.errors.length > 0 && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-1">
                      {provisionResult.errors.map((e, idx) => (
                        <p key={idx}>{e}</p>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowProvisionCredentialsModal(false)}
                      className="min-h-[42px] px-5 py-2 bg-violet-900 text-white rounded-xl text-xs font-semibold hover:bg-violet-800 cursor-pointer"
                    >
                      เสร็จสิ้น
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
