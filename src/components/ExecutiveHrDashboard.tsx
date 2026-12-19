import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellRing,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileText,
  History,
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
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { ExecutiveAnalyticsTab } from './ExecutiveAnalyticsTab';
import { LeaveCsvImportModal } from './LeaveCsvImportModal';
import { MonthlyMatrixReport } from './MonthlyMatrixReport';
import { OfficialLeavePrintModal } from './OfficialLeavePrintModal';
import { OrgOptionsManagerPanel } from './OrgOptionsManagerPanel';
import { ResilientImage } from './ResilientImage';
import { StaffAvatar } from './StaffAvatar';
import { StaffCsvImportModal } from './StaffCsvImportModal';
import { WelcomePopupStudio } from './WelcomePopupStudio';
import { DEFAULT_THAI_HOLIDAYS } from '../data/thaiHolidays';
import { auth } from '../lib/firebase';
import { exportLeaveCsvTemplate } from '../lib/leaveCsv';
import { exportStaffCsvTemplate } from '../lib/staffCsv';
import {
  broadcastNewsNotification,
  createShiftAssignment,
  deleteShiftAssignment,
  dispatchPreLeaveReminders,
  exportLeaveBalancesCsv,
  openAuthenticatedAttachment,
  publishAnnouncement,
  removeAnnouncement,
  replyItaFeedback,
  reviewLeaveRequest,
  reviewMemberRegistration,
  reviewShiftSwapRequest,
  runFiscalYearEndRollover,
  saveBookingDeadlines,
  saveCustomHolidays,
  saveStaffingRules,
  updateStaffQuotaAndRole,
  uploadPublicMediaImage,
} from '../lib/leaveService';
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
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
  REGISTRATION_STATUS_LABELS,
  resolveActiveRequestDates,
  resolveDayEntries,
  resolveDayLeaveType,
  resolveDayReason,
  resolveDepartmentGroupLabel,
  resolveEmploymentTypeLabel,
  resolveRequestDates,
  ROLE_LABELS,
  SCHEMA_LIMITS,
  SHIFT_TYPE_LABELS,
  SUBSTITUTE_STATUS_LABELS,
  SWAP_SUPERVISOR_STATUS_LABELS,
  SWAP_TARGET_STATUS_LABELS,
  type Announcement,
  type AnnouncementCategory,
  type AuditLogEntry,
  type BookingDeadlineCutoffBoundary,
  type BookingDeadlineOverride,
  type BookingDeadlineOverrideMode,
  type BookingDeadlinesConfig,
  type DailyLeaveCount,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type HolidayItem,
  type ItaFeedbackItem,
  type ItaFeedbackStatus,
  type LeaveRequest,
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

interface ExecutiveHrDashboardProps {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  allRequests: LeaveRequest[];
  notificationLogs: NotificationLog[];
  liveAnnouncements: Announcement[];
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

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function getRequestCreatedMs(req: LeaveRequest): number {
  return (
    req.createdAt?.toMillis?.() ??
    req.updatedAt?.toMillis?.() ??
    Number.MAX_SAFE_INTEGER
  );
}

function compareRequestsChronologically(a: LeaveRequest, b: LeaveRequest): number {
  const diff = getRequestCreatedMs(a) - getRequestCreatedMs(b);
  if (diff !== 0) return diff;
  return a.requestId.localeCompare(b.requestId);
}

function formatThaiRequestTime(req: LeaveRequest): string {
  const ms = getRequestCreatedMs(req);
  if (!ms || ms >= Number.MAX_SAFE_INTEGER) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function ExecutiveHrDashboard({
  currentUser,
  allUsers,
  allRequests,
  notificationLogs,
  liveAnnouncements,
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
}: ExecutiveHrDashboardProps) {
  const [subTab, setSubTab] = useState<
    | 'overview'
    | 'analytics'
    | 'balances'
    | 'shifts'
    | 'matrix'
    | 'calendar'
    | 'channels'
    | 'policies'
    | 'governance'
  >('overview');

  useEffect(() => {
    if (popupEditorSignal > 0) {
      setSubTab('channels');
    }
  }, [popupEditorSignal]);
  const [noteByRequestId, setNoteByRequestId] = useState<Record<string, string>>({});
  const [dayDecisionsByReqId, setDayDecisionsByReqId] = useState<
    Record<string, Record<string, 'approved' | 'rejected'>>
  >({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [printingRequest, setPrintingRequest] = useState<LeaveRequest | null>(null);
  const [showCsvImportModal, setShowCsvImportModal] = useState<boolean>(false);
  const [showLeaveCsvImportModal, setShowLeaveCsvImportModal] = useState<boolean>(false);
  const [showOrgOptionsModal, setShowOrgOptionsModal] = useState<boolean>(false);
  const [regNoteById, setRegNoteById] = useState<Record<string, string>>({});
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [groupFilter, setGroupFilter] = useState<'all' | DepartmentGroup>('all');

  const [editingStaff, setEditingStaff] = useState<UserProfile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('staff');
  const [editGroup, setEditGroup] = useState<DepartmentGroup>('nurse_anesthetist');
  const [editEmpType, setEditEmpType] = useState<EmploymentType>('civil_servant');
  const [editTenureYears, setEditTenureYears] = useState<number>(5);
  const [editAnnualQuota, setEditAnnualQuota] = useState<number>(10);
  const [editAnnualCarry, setEditAnnualCarry] = useState<number>(0);
  const [editAnnualUsed, setEditAnnualUsed] = useState<number>(0);
  const [editSickQuota, setEditSickQuota] = useState<number>(60);
  const [editSickUsed, setEditSickUsed] = useState<number>(0);
  const [editPersonalQuota, setEditPersonalQuota] = useState<number>(45);
  const [editPersonalUsed, setEditPersonalUsed] = useState<number>(0);
  const [savingStaff, setSavingStaff] = useState<boolean>(false);

  const nowDate = new Date();
  const [calYear, setCalYear] = useState<number>(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(nowDate.getMonth());
  const todayIso = getTodayIso();
  const tomorrowIso = getTomorrowIso();
  const [selectedCalIso, setSelectedCalIso] = useState<string>(todayIso);

  const [channelHealth, setChannelHealth] = useState<{
    emailConfigured: boolean;
    lineConfigured: boolean;
    lineWebhookReady?: boolean;
    adminNotifyEmailConfigured?: boolean;
  } | null>(null);
  const [testEmail, setTestEmail] = useState<string>('');
  const [testLineId, setTestLineId] = useState<string>('');
  const [testingNotify, setTestingNotify] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const [sendingMorningSummary, setSendingMorningSummary] = useState<boolean>(false);
  const [morningSummaryPreview, setMorningSummaryPreview] = useState<{
    detail: string;
    message: string;
  } | null>(null);

  const [reminderTargetDate, setReminderTargetDate] = useState<string>(tomorrowIso);
  const [sendingReminders, setSendingReminders] = useState<boolean>(false);
  const [reminderResult, setReminderResult] = useState<string | null>(null);

  const [rolloverCap, setRolloverCap] = useState<number>(20);
  const [useSeniorityCap, setUseSeniorityCap] = useState<boolean>(true);
  const [confirmRollover, setConfirmRollover] = useState<boolean>(false);
  const [runningRollover, setRunningRollover] = useState<boolean>(false);

  const [shiftStaffUid, setShiftStaffUid] = useState<string>(allUsers[0]?.uid || '');
  const [shiftDate, setShiftDate] = useState<string>(todayIso);
  const [shiftType, setShiftType] = useState<ShiftType>('morning');
  const [shiftLocation, setShiftLocation] = useState<string>('ห้องผ่าตัดหลัก (OR)');
  const [creatingShift, setCreatingShift] = useState<boolean>(false);
  const [swapTargetUidBySwapId, setSwapTargetUidBySwapId] = useState<Record<string, string>>({});
  const [reviewingSwapId, setReviewingSwapId] = useState<string | null>(null);

  const [itaReplyById, setItaReplyById] = useState<Record<string, string>>({});
  const [itaStatusById, setItaStatusById] = useState<Record<string, ItaFeedbackStatus>>({});
  const [savingItaId, setSavingItaId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState<string>('');

  const [annTitle, setAnnTitle] = useState<string>('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('circular');
  const [annSummary, setAnnSummary] = useState<string>('');
  const [annImageUrl, setAnnImageUrl] = useState<string>('');
  const [annPinned, setAnnPinned] = useState<boolean>(true);
  const [annBroadcastNow, setAnnBroadcastNow] = useState<boolean>(false);
  const [uploadingAnnImg, setUploadingAnnImg] = useState<boolean>(false);
  const [broadcastingAnnId, setBroadcastingAnnId] = useState<string | null>(null);
  const [publishingAnn, setPublishingAnn] = useState<boolean>(false);

  const [ruleAnes, setRuleAnes] = useState<number>(staffingRules.maxAnesthesiologist);
  const [ruleNurse, setRuleNurse] = useState<number>(staffingRules.maxNurseAnesthetist);
  const [ruleSupport, setRuleSupport] = useState<number>(staffingRules.maxSupportStaff);
  const [savingRules, setSavingRules] = useState<boolean>(false);

  const [newHolidayDate, setNewHolidayDate] = useState<string>(todayIso);
  const [newHolidayName, setNewHolidayName] = useState<string>('');
  const [savingHolidays, setSavingHolidays] = useState<boolean>(false);

  // Supervisor monthly booking deadline management states
  const defaultNextMonthYm = useMemo(() => {
    const d = new Date();
    const nextD = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [deadlineEnabled, setDeadlineEnabled] = useState<boolean>(bookingDeadlines.enabled);
  const [defaultCutoffDay, setDefaultCutoffDay] = useState<number>(bookingDeadlines.defaultCutoffDay);
  const [cutoffBoundary, setCutoffBoundary] = useState<BookingDeadlineCutoffBoundary>(
    bookingDeadlines.cutoffBoundary
  );
  const [exemptLeaveTypes, setExemptLeaveTypes] = useState<LeaveType[]>(
    bookingDeadlines.exemptLeaveTypes
  );
  const [monthlyOverrides, setMonthlyOverrides] = useState<BookingDeadlineOverride[]>(
    bookingDeadlines.monthlyOverrides
  );
  const [savingDeadlines, setSavingDeadlines] = useState<boolean>(false);
  const [ovMonth, setOvMonth] = useState<string>(defaultNextMonthYm);
  const [ovMode, setOvMode] = useState<BookingDeadlineOverrideMode>('custom');
  const [ovDate, setOvDate] = useState<string>(todayIso);
  const [ovTime, setOvTime] = useState<string>('23:59');
  const [ovNote, setOvNote] = useState<string>('');

  const userPhotoByUid = useMemo(
    () => new Map(allUsers.map((u) => [u.uid, u.photoUrl])),
    [allUsers]
  );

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
    if (!shiftStaffUid && allUsers.length > 0) {
      setShiftStaffUid(allUsers[0].uid);
    }
  }, [allUsers, shiftStaffUid]);

  useEffect(() => {
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) return null;
        return res.json().catch(() => null);
      })
      .then(
        (
          data: {
            channels?: {
              emailConfigured: boolean;
              lineConfigured: boolean;
              lineWebhookReady?: boolean;
              adminNotifyEmailConfigured?: boolean;
            };
          } | null
        ) => {
          if (data?.channels) {
            setChannelHealth(data.channels);
          }
        }
      )
      .catch(() => {});
  }, []);

  const currentMonthPrefix = todayIso.slice(0, 7);

  const pendingRequests = useMemo(
    () => allRequests.filter((r) => r.status === 'pending').sort(compareRequestsChronologically),
    [allRequests]
  );

  const onLeaveToday = useMemo(
    () =>
      allRequests
        .filter((r) => r.status === 'approved' && resolveActiveRequestDates(r, 90).includes(todayIso))
        .sort(compareRequestsChronologically),
    [allRequests, todayIso]
  );

  const approvedThisMonthCount = useMemo(
    () =>
      allRequests.filter(
        (r) =>
          r.status === 'approved' &&
          resolveActiveRequestDates(r, 90).some((d) => d.startsWith(currentMonthPrefix))
      ).length,
    [allRequests, currentMonthPrefix]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    DEFAULT_THAI_HOLIDAYS.forEach((h) => map.set(h.date, h.name));
    customHolidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [customHolidays]);

  const filteredStaff = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (groupFilter !== 'all' && u.departmentGroup !== groupFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q)
      );
    });
  }, [allUsers, searchTerm, groupFilter]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const startWeekday = firstDay.getDay();
    const cells: Array<{
      day: number | null;
      iso: string;
      leaves: LeaveRequest[];
      holidayName?: string;
    }> = [];

    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ day: null, iso: `pad-${i}`, leaves: [] });
    }

    for (let d = 1; d <= totalDays; d += 1) {
      const mm = String(calMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const iso = `${calYear}-${mm}-${dd}`;
      const leaves = allRequests
        .filter(
          (r) =>
            (r.status === 'approved' || r.status === 'pending') &&
            resolveActiveRequestDates(r, 90).includes(iso)
        )
        .sort(compareRequestsChronologically);
      cells.push({
        day: d,
        iso,
        leaves,
        holidayName: holidayMap.get(iso),
      });
    }
    return cells;
  }, [calYear, calMonth, allRequests, holidayMap]);

  const selectedDayLeaves = useMemo(
    () =>
      allRequests
        .filter(
          (r) =>
            (r.status === 'approved' || r.status === 'pending') &&
            resolveActiveRequestDates(r, 90).includes(selectedCalIso)
        )
        .sort(compareRequestsChronologically),
    [allRequests, selectedCalIso]
  );

  function getConcurrentApprovedRisk(req: LeaveRequest): { count: number; limit: number } {
    const limit =
      req.departmentGroup === 'anesthesiologist'
        ? staffingRules.maxAnesthesiologist
        : req.departmentGroup === 'nurse_anesthetist'
        ? staffingRules.maxNurseAnesthetist
        : staffingRules.maxSupportStaff;

    const reqDateSet = new Set(resolveActiveRequestDates(req, 90));
    const overlappingApproved = allRequests.filter(
      (other) =>
        other.requestId !== req.requestId &&
        other.departmentGroup === req.departmentGroup &&
        other.status === 'approved' &&
        resolveActiveRequestDates(other, 90).some((d) => reqDateSet.has(d))
    ).length;

    return { count: overlappingApproved, limit };
  }

  function openEditStaffModal(staff: UserProfile) {
    setEditingStaff(staff);
    setEditRole(staff.role);
    setEditGroup(staff.departmentGroup);
    setEditEmpType(staff.employmentType);
    setEditTenureYears(staff.serviceTenureYears ?? 5);
    setEditAnnualQuota(staff.annualQuota);
    setEditAnnualCarry(staff.annualCarryOver);
    setEditAnnualUsed(staff.annualUsed);
    setEditSickQuota(staff.sickQuota);
    setEditSickUsed(staff.sickUsed);
    setEditPersonalQuota(staff.personalQuota);
    setEditPersonalUsed(staff.personalUsed);
  }

  async function handleSaveStaffModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff) return;
    setSavingStaff(true);
    try {
      await updateStaffQuotaAndRole({
        targetUser: editingStaff,
        allUsers,
        updates: {
          displayName: editingStaff.displayName,
          position: editingStaff.position,
          departmentGroup: editGroup,
          employmentType: editEmpType,
          role: editRole,
          serviceTenureYears: editTenureYears,
          annualQuota: editAnnualQuota,
          annualCarryOver: editAnnualCarry,
          annualUsed: editAnnualUsed,
          sickQuota: editSickQuota,
          sickUsed: editSickUsed,
          personalQuota: editPersonalQuota,
          personalUsed: editPersonalUsed,
        },
      });
      setActionFeedback(`อัปเดตสิทธิ์และยอดวันลาของ ${editingStaff.displayName} เรียบร้อยแล้ว`);
      setEditingStaff(null);
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกสิทธิ์บุคลากรได้'
      );
    } finally {
      setSavingStaff(false);
    }
  }

  function toggleDayDecision(
    requestId: string,
    dateIso: string,
    decision: 'approved' | 'rejected'
  ) {
    setDayDecisionsByReqId((prev) => ({
      ...prev,
      [requestId]: {
        ...(prev[requestId] || {}),
        [dateIso]: decision,
      },
    }));
  }

  function setAllDaysDecision(
    requestId: string,
    dates: string[],
    decision: 'approved' | 'rejected'
  ) {
    const map: Record<string, 'approved' | 'rejected'> = {};
    dates.forEach((d) => {
      map[d] = decision;
    });
    setDayDecisionsByReqId((prev) => ({
      ...prev,
      [requestId]: map,
    }));
  }

  async function handleDecision(
    request: LeaveRequest,
    mode: 'approve_all' | 'reject_all' | 'apply_day_decisions'
  ) {
    setReviewingId(request.requestId);
    setActionFeedback(null);
    try {
      const entries = resolveDayEntries(request, 60);
      let decision: 'approved' | 'rejected' = mode === 'reject_all' ? 'rejected' : 'approved';
      let dayDecisions: Record<string, 'approved' | 'rejected'> | undefined;
      let approvedDaysCount = entries.length;
      let rejectedDaysCount = 0;

      if (mode === 'apply_day_decisions' && entries.length > 0) {
        const currentSelections = dayDecisionsByReqId[request.requestId] || {};
        const resolvedMap: Record<string, 'approved' | 'rejected'> = {};
        approvedDaysCount = 0;
        rejectedDaysCount = 0;
        entries.forEach((entry) => {
          const dStatus = currentSelections[entry.date] || 'approved';
          resolvedMap[entry.date] = dStatus;
          if (dStatus === 'approved') approvedDaysCount += 1;
          else rejectedDaysCount += 1;
        });
        dayDecisions = resolvedMap;
        decision = approvedDaysCount > 0 ? 'approved' : 'rejected';
      }

      const result = await reviewLeaveRequest({
        request,
        reviewer: currentUser,
        decision,
        supervisorNote: noteByRequestId[request.requestId] || '',
        dayDecisions,
      });

      setDayDecisionsByReqId((prev) => {
        if (!prev[request.requestId]) return prev;
        const copy = { ...prev };
        delete copy[request.requestId];
        return copy;
      });

      const outcomeText =
        mode === 'apply_day_decisions' && approvedDaysCount > 0 && rejectedDaysCount > 0
          ? `พิจารณาแบบรายวันให้ ${request.applicantName} แล้ว (อนุมัติ ${approvedDaysCount} วัน · ไม่อนุมัติ ${rejectedDaysCount} วัน)`
          : `${decision === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ'}คำขอของ ${request.applicantName} แล้ว`;

      setActionFeedback(`${outcomeText} — ${result.details}`);
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการพิจารณาคำขอ'
      );
    } finally {
      setReviewingId(null);
    }
  }

  async function handleSendMorningLineSummary() {
    setSendingMorningSummary(true);
    setMorningSummaryPreview(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/notify-daily-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          dateLabel: todayIso,
          totalStaff: allUsers.length,
          onLeaveList: onLeaveToday.map((r) => ({
            applicantName: r.applicantName,
            departmentGroup: r.departmentGroup,
            leaveType: resolveDayLeaveType(r, todayIso),
            substituteName: r.substituteName,
          })),
        }),
      });
      const rawText = await resp.text().catch(() => '');
      let data: { detail?: string; formattedMessage?: string; error?: string } = {};
      if (rawText.trim() && !rawText.trim().startsWith('<')) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
      }
      if (!resp.ok) {
        setActionFeedback(data.error || `ไม่สามารถส่งสรุปเข้ากลุ่ม LINE ได้ (HTTP ${resp.status})`);
        return;
      }
      setMorningSummaryPreview({
        detail: data.detail || 'ดำเนินการส่งสรุปประจำวันแล้ว',
        message: data.formattedMessage || '',
      });
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งสรุปประจำวัน'
      );
    } finally {
      setSendingMorningSummary(false);
    }
  }

  async function handleTestNotification(e: React.FormEvent) {
    e.preventDefault();
    setTestingNotify(true);
    setTestResult(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/test-notification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          email: testEmail,
          lineUserId: testLineId,
        }),
      });
      const rawText = await resp.text().catch(() => '');
      let data: { details?: string; error?: string } = {};
      if (rawText.trim() && !rawText.trim().startsWith('<')) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
      }
      setTestResult(
        data.details ||
          data.error ||
          (resp.ok ? 'ทดสอบเสร็จสิ้น' : `เซิร์ฟเวอร์แจ้งเตือนไม่พร้อมใช้งาน (HTTP ${resp.status})`)
      );
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'ไม่สามารถทดสอบส่งแจ้งเตือนได้');
    } finally {
      setTestingNotify(false);
    }
  }

  async function handleAnnImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAnnImg(true);
    try {
      const res = await uploadPublicMediaImage(file);
      setAnnImageUrl(res.url);
      setActionFeedback(`อัปโหลดภาพปกข่าว "${res.name}" เรียบร้อยแล้ว`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      setUploadingAnnImg(false);
      e.target.value = '';
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annSummary.trim()) return;
    setPublishingAnn(true);
    try {
      await publishAnnouncement({
        author: currentUser,
        title: annTitle,
        category: annCategory,
        summary: annSummary,
        imageUrl: annImageUrl,
        publishedDate: todayIso,
        isPinned: annPinned,
      });
      let extraMsg = '';
      if (annBroadcastNow) {
        const res = await broadcastNewsNotification({
          title: annTitle,
          category: annCategory,
          summary: annSummary,
          publishedDate: todayIso,
          senderName: currentUser.displayName,
        });
        extraMsg = ` · ${res.detail}`;
      }
      setAnnTitle('');
      setAnnSummary('');
      setAnnImageUrl('');
      setAnnBroadcastNow(false);
      setActionFeedback(`เผยแพร่ประกาศหน่วยงานขึ้นระบบคลาวด์สำเร็จ${extraMsg}`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถเผยแพร่ประกาศได้');
    } finally {
      setPublishingAnn(false);
    }
  }

  async function handleBroadcastExistingAnnouncement(ann: Announcement) {
    setBroadcastingAnnId(ann.announcementId);
    try {
      const res = await broadcastNewsNotification({
        title: ann.title,
        category: ann.category,
        summary: ann.summary,
        publishedDate: ann.publishedDate,
        senderName: currentUser.displayName,
      });
      setActionFeedback(`แจ้งเตือนข่าวสาร "${ann.title}" สำเร็จ — ${res.detail}`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนข่าวสารได้');
    } finally {
      setBroadcastingAnnId(null);
    }
  }

  async function handleSaveStaffingRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    try {
      await saveStaffingRules({
        maxAnesthesiologist: ruleAnes,
        maxNurseAnesthetist: ruleNurse,
        maxSupportStaff: ruleSupport,
      });
      setActionFeedback('บันทึกเกณฑ์เฝ้าระวังอัตรากำลังห้องผ่าตัดเรียบร้อยแล้ว');
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกเกณฑ์กำลังคนได้'
      );
    } finally {
      setSavingRules(false);
    }
  }

  async function handleAddCustomHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) return;
    setSavingHolidays(true);
    try {
      const updated = [
        ...customHolidays.filter((h) => h.date !== newHolidayDate),
        { date: newHolidayDate, name: newHolidayName.trim() },
      ].sort((a, b) => a.date.localeCompare(b.date));
      await saveCustomHolidays(updated);
      setNewHolidayName('');
      setActionFeedback('เพิ่มวันหยุดพิเศษโรงพยาบาลเรียบร้อยแล้ว');
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกวันหยุดพิเศษได้'
      );
    } finally {
      setSavingHolidays(false);
    }
  }

  async function handleRemoveCustomHoliday(dateToRemove: string) {
    setSavingHolidays(true);
    try {
      await saveCustomHolidays(customHolidays.filter((h) => h.date !== dateToRemove));
      setActionFeedback('ลบวันหยุดพิเศษเรียบร้อยแล้ว');
    } finally {
      setSavingHolidays(false);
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
    setActionFeedback(null);
    try {
      await saveBookingDeadlines({
        enabled: deadlineEnabled,
        defaultCutoffDay,
        cutoffBoundary,
        exemptLeaveTypes,
        monthlyOverrides,
      });
      setActionFeedback('บันทึกกำหนดวันหมดเขตการจองรายเดือนเรียบร้อยแล้ว');
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกกำหนดวันหมดเขตการจองได้'
      );
    } finally {
      setSavingDeadlines(false);
    }
  }

  async function handleUpsertMonthlyOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{4}-[0-9]{2}$/.test(ovMonth)) {
      setActionFeedback('กรุณาเลือกเดือนเป้าหมายให้ถูกต้อง');
      return;
    }
    if (ovMode === 'custom' && !SCHEMA_LIMITS.DATE_PATTERN.test(ovDate)) {
      setActionFeedback('กรุณาระบุวันที่ปิดรับสำหรับเดือนนี้');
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
    setActionFeedback(null);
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
      setActionFeedback(
        `บันทึกกำหนดการปิดรับเฉพาะเดือน ${formatThaiMonthYear(ovMonth, true)} เรียบร้อยแล้ว`
      );
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกกำหนดการเฉพาะเดือนได้'
      );
    } finally {
      setSavingDeadlines(false);
    }
  }

  async function handleDeleteMonthlyOverride(targetMonth: string) {
    const nextList = monthlyOverrides.filter((item) => item.month !== targetMonth);
    setSavingDeadlines(true);
    setActionFeedback(null);
    try {
      await saveBookingDeadlines({
        enabled: deadlineEnabled,
        defaultCutoffDay,
        cutoffBoundary,
        exemptLeaveTypes,
        monthlyOverrides: nextList,
      });
      setMonthlyOverrides(nextList);
      setActionFeedback(
        `ลบกำหนดการพิเศษของเดือน ${formatThaiMonthYear(targetMonth, true)} แล้ว (กลับไปใช้เกณฑ์ปกติ)`
      );
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถลบกำหนดการเฉพาะเดือนได้'
      );
    } finally {
      setSavingDeadlines(false);
    }
  }

  const canManageRolesAndQuotas = currentUser.role === 'hr' || currentUser.role === 'admin';

  const pendingSwapsCount = useMemo(
    () => allShiftSwaps.filter((s) => s.supervisorStatus === 'pending').length,
    [allShiftSwaps]
  );

  const newItaCount = useMemo(
    () => allItaFeedbacks.filter((f) => f.status === 'new').length,
    [allItaFeedbacks]
  );

  const duePreLeaveRequests = useMemo(
    () =>
      allRequests.filter(
        (r) => r.status === 'approved' && resolveActiveRequestDates(r, 90).includes(reminderTargetDate)
      ),
    [allRequests, reminderTargetDate]
  );

  const rolloverPreviewTotal = useMemo(() => {
    const safeCap = Math.max(0, Math.min(60, Number(rolloverCap) || 20));
    return allUsers.reduce((acc, u) => {
      const rem = Math.max(0, (u.annualQuota || 0) + (u.annualCarryOver || 0) - (u.annualUsed || 0));
      const capForUser = useSeniorityCap
        ? Math.max(
            0,
            getAnnualCarryOverCap(u.serviceTenureYears, u.employmentType) - (u.annualQuota || 10)
          )
        : safeCap;
      return acc + Math.min(capForUser, Math.round(rem * 2) / 2);
    }, 0);
  }, [allUsers, rolloverCap, useSeniorityCap]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.actorName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  async function handleCreateShift(e: React.FormEvent) {
    e.preventDefault();
    const staff = allUsers.find((u) => u.uid === shiftStaffUid);
    if (!staff) {
      setActionFeedback('กรุณาเลือกบุคลากรที่จะจัดเวร');
      return;
    }
    setCreatingShift(true);
    setActionFeedback(null);
    try {
      await createShiftAssignment({
        staff,
        date: shiftDate,
        shiftType,
        location: shiftLocation,
        actor: currentUser,
      });
      setActionFeedback(`จัดตารางเวรวันที่ ${shiftDate} ให้ ${staff.displayName} เรียบร้อยแล้ว`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถสร้างตารางเวรได้');
    } finally {
      setCreatingShift(false);
    }
  }

  async function handleDeleteShift(shift: ShiftAssignment) {
    try {
      await deleteShiftAssignment(shift, currentUser);
      setActionFeedback(`ลบตารางเวรวันที่ ${shift.date} ของ ${shift.staffName} แล้ว`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถลบตารางเวรได้');
    }
  }

  async function handleReviewSwap(swap: ShiftSwapRequest, decision: 'approved' | 'rejected') {
    setReviewingSwapId(swap.swapId);
    setActionFeedback(null);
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
      setActionFeedback(
        decision === 'approved'
          ? `อนุมัติการสลับเวรวันที่ ${swap.shiftDate} และโอนสิทธิผู้เข้าเวรในตารางแล้ว`
          : `ปฏิเสธคำขอสลับเวรวันที่ ${swap.shiftDate} แล้ว`
      );
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถพิจารณาคำขอสลับเวรได้');
    } finally {
      setReviewingSwapId(null);
    }
  }

  async function handleRunFiscalRollover() {
    setRunningRollover(true);
    setActionFeedback(null);
    try {
      const res = await runFiscalYearEndRollover({
        allUsers,
        maxCarryOverCap: rolloverCap,
        useSeniorityCap,
        actor: currentUser,
      });
      setConfirmRollover(false);
      setActionFeedback(
        `ประมวลผลยกยอดวันลาปีงบประมาณใหม่สำเร็จ (${res.updatedUsersCount} คน, ยกยอดพักผ่อนสะสมรวม ${res.totalCarriedDays} วัน)`
      );
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถประมวลผลยกยอดสิ้นปีได้');
    } finally {
      setRunningRollover(false);
    }
  }

  async function handleDispatchPreLeaveReminders() {
    setSendingReminders(true);
    setReminderResult(null);
    try {
      const res = await dispatchPreLeaveReminders({
        requests: allRequests,
        targetDate: reminderTargetDate,
        actor: currentUser,
      });
      setReminderResult(
        `ดำเนินการแจ้งเตือนผู้เริ่มลาวันที่ ${reminderTargetDate} จำนวน ${res.totalTargets} ราย (Email สำเร็จ ${res.emailsSent}, LINE สำเร็จ ${res.linesSent}) — ${res.summaryDetail}`
      );
    } catch (err) {
      setReminderResult(err instanceof Error ? err.message : 'ไม่สามารถส่งแจ้งเตือนล่วงหน้าได้');
    } finally {
      setSendingReminders(false);
    }
  }

  async function handleSaveItaReply(item: ItaFeedbackItem) {
    setSavingItaId(item.feedbackId);
    setActionFeedback(null);
    try {
      const nextStatus = itaStatusById[item.feedbackId] || item.status;
      const nextReply =
        itaReplyById[item.feedbackId] !== undefined
          ? itaReplyById[item.feedbackId]
          : item.adminReply;
      await replyItaFeedback({
        feedback: item,
        status: nextStatus,
        adminReply: nextReply,
        actor: currentUser,
      });
      setActionFeedback(`อัปเดตคำชี้แจงเรื่อง "${item.subject}" เรียบร้อยแล้ว`);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'ไม่สามารถบันทึกคำชี้แจง ITA ได้');
    } finally {
      setSavingItaId(null);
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
    setActionFeedback(null);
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
      setActionFeedback(
        reviewStatus === 'verified'
          ? `ยืนยันข้อมูลสมาชิก "${app.displayName}" เรียบร้อยแล้ว`
          : `บันทึกแจ้งแก้ไขข้อมูลของ "${app.displayName}" แล้ว`
      );
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลการตรวจสอบใบสมัครได้'
      );
    } finally {
      setReviewingRegId(null);
    }
  }

  const navTabs = [
    { id: 'overview', label: `รออนุมัติ (${pendingRequests.length})` },
    { id: 'analytics', label: 'วิเคราะห์แนวโน้ม' },
    {
      id: 'balances',
      label:
        canManageRolesAndQuotas && pendingRegistrationsCount > 0
          ? `สรุปยอดวันลาทุกคน (สมัครใหม่ ${pendingRegistrationsCount})`
          : 'สรุปยอดวันลาทุกคน',
    },
    {
      id: 'shifts',
      label: pendingSwapsCount > 0 ? `เวร OR & สลับเวร (${pendingSwapsCount})` : 'เวร OR & สลับเวร',
    },
    { id: 'matrix', label: 'รายงานเมทริกซ์ PDF/Excel' },
    { id: 'calendar', label: 'ปฏิทินการลาทีม' },
    { id: 'channels', label: 'แจ้งเตือน & ประกาศ' },
    { id: 'policies', label: 'กำหนดปิดรับ & เกณฑ์กำลังคน' },
    ...(canManageRolesAndQuotas
      ? [
          {
            id: 'governance' as const,
            label: newItaCount > 0 ? `Audit & ITA (${newItaCount})` : 'Audit & ITA',
          },
        ]
      : []),
  ] as const;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Glossy Executive Header & Workspace Sub-Navigation */}
      <div className="lux-glass-card lux-champagne-frame rounded-3xl p-5 sm:p-7 flex flex-col xl:flex-row xl:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-semibold text-violet-900 mb-1">
            แดชบอร์ดบริหารทรัพยากรบุคคลแบบเรียลไทม์ · {ROLE_LABELS[currentUser.role]}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-950">
            ศูนย์อนุมัติวันลาและสรุปอัตรากำลังกลุ่มงานวิสัญญี
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-violet-100/75 border border-amber-300/35 rounded-2xl">
          {navTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`relative min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-violet-950 font-semibold' : 'text-slate-600 hover:text-violet-950'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hrSubTabPill"
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="absolute inset-0 bg-white rounded-xl shadow-sm border border-amber-300/40"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-Time Executive Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        {[
          {
            label: 'คำขอรออนุมัติทันที',
            value: pendingRequests.length,
            sub: 'รายการรอพิจารณา',
            tone: 'text-amber-300',
            dark: true,
          },
          {
            label: 'เจ้าหน้าที่ลาวันนี้',
            value: onLeaveToday.length,
            sub:
              onLeaveToday.length > 0
                ? onLeaveToday.map((r) => r.applicantName.split(' ')[0]).join(', ')
                : 'พร้อมปฏิบัติงานเต็มอัตรากำลัง',
            tone: 'text-slate-900',
            dark: false,
          },
          {
            label: 'อนุมัติแล้วเดือนนี้',
            value: approvedThisMonthCount,
            sub: 'รายการในเดือนปัจจุบัน',
            tone: 'text-violet-900',
            dark: false,
          },
          {
            label: 'บุคลากรในฐานข้อมูล',
            value: allUsers.length,
            sub: 'ซิงค์ข้อมูลบนคลาวด์เรียลไทม์',
            tone: 'text-slate-900',
            dark: false,
          },
        ].map((kpi) => (
          <motion.div
            key={kpi.label}
            whileHover={{ y: -2 }}
            className={`rounded-3xl p-5 border ${
              kpi.dark
                ? 'surface-obsidian-soft border-slate-800 text-white'
                : 'surface-soft border-slate-200/80 text-slate-900'
            }`}
          >
            <p className={`text-xs mb-1 ${kpi.dark ? 'text-slate-300' : 'text-slate-500'}`}>
              {kpi.label}
            </p>
            <p className={`text-3xl font-bold font-mono-nums ${kpi.tone}`}>
              <AnimatedNumber value={kpi.value} />
            </p>
            <p className={`text-xs mt-1 truncate ${kpi.dark ? 'text-slate-400' : 'text-slate-600'}`}>
              {kpi.sub}
            </p>
          </motion.div>
        ))}
      </section>

      <AnimatePresence>
        {actionFeedback && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-violet-50 border border-violet-200 rounded-xl p-4 text-sm font-medium text-violet-950 flex items-center justify-between gap-4 no-print"
          >
            <span>{actionFeedback}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="text-xs text-violet-800 hover:underline cursor-pointer shrink-0"
            >
              ปิดข้อความ
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sub-Tab Animated Viewport */}
      <AnimatePresence mode="wait">
        {subTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <section className="lg:col-span-7 surface-soft rounded-3xl p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 mb-1">
                    คิวพิจารณาอนุมัติวันลา (แจ้งเตือน Email & LINE อัตโนมัติ)
                  </h2>
                  <p className="text-xs text-slate-500">
                    เมื่อกดอนุมัติ ระบบจะตัดยอดวันลาคงเหลือของบุคลากรและส่งการแจ้งเตือนทันที
                  </p>
                </div>
                {canManageRolesAndQuotas && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={exportLeaveCsvTemplate}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-violet-800" />
                      ตัวอย่าง CSV วันลา
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => setShowLeaveCsvImportModal(true)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      นำเข้าวันลา CSV
                    </motion.button>
                  </div>
                )}
              </div>

              {pendingRequests.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl p-10 text-center">
                  <CheckCircle2 className="w-8 h-8 text-violet-900 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-800">
                    ไม่มีคำขอลาค้างพิจารณาในขณะนี้
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    คำขอใหม่จากเจ้าหน้าที่กลุ่มงานจะแสดงที่นี่แบบเรียลไทม์
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  <AnimatePresence mode="popLayout">
                    {pendingRequests.map((req) => {
                      const risk = getConcurrentApprovedRisk(req);
                      const riskExceeded = risk.count + 1 > risk.limit;
                      const uniqueTypes = getRequestUniqueLeaveTypes(req);
                      const mixedTypes = hasMixedLeaveTypes(req);
                      const mixedReasons = hasMixedDayReasons(req);
                      const requestDayEntries = resolveDayEntries(req, 60);
                      const savedDaySelections = dayDecisionsByReqId[req.requestId] || {};
                      const dayDecisionCount = requestDayEntries.reduce(
                        (acc, entry) => {
                          const st = savedDaySelections[entry.date] || 'approved';
                          if (st === 'approved') acc.approved += 1;
                          else acc.rejected += 1;
                          return acc;
                        },
                        { approved: 0, rejected: 0 }
                      );
                      const hasMixedDecisions =
                        requestDayEntries.length > 1 &&
                        dayDecisionCount.approved > 0 &&
                        dayDecisionCount.rejected > 0;
                      const isAllRejected =
                        requestDayEntries.length > 0 &&
                        dayDecisionCount.approved === 0 &&
                        dayDecisionCount.rejected === requestDayEntries.length;

                      return (
                        <motion.div
                          layout
                          key={req.requestId}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 18 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="py-5 first:pt-0 last:pb-0 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <StaffAvatar
                                photoUrl={userPhotoByUid.get(req.applicantUid)}
                                name={req.applicantName}
                                size="md"
                              />
                              <div className="min-w-0">
                                <h3 className="text-base font-bold text-slate-900 truncate">
                                  {req.applicantName}
                                </h3>
                                <p className="text-xs text-slate-500 truncate">
                                  {req.applicantPosition} · {resolveDepartmentGroupLabel(req.departmentGroup, orgOptions)}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {uniqueTypes.map((lt) => (
                                <span
                                  key={lt}
                                  className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${LEAVE_TYPE_SHORT_CODES[lt].badgeClass}`}
                                >
                                  {LEAVE_TYPE_SHORT_CODES[lt].code}
                                  {mixedTypes ? ` ${LEAVE_TYPE_SHORT_CODES[lt].shortLabel}` : ''}
                                </span>
                              ))}
                              <span className="text-sm font-semibold text-violet-900 font-mono-nums">
                                {!mixedTypes ? `${LEAVE_TYPE_LABELS[req.leaveType]} · ` : ''}
                                {req.totalDays} วัน
                                {req.dayPortion && req.dayPortion !== 'full'
                                  ? ` (${DAY_PORTION_LABELS[req.dayPortion]})`
                                  : ''}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs text-slate-600 space-y-2">
                            <p className="font-mono-nums flex flex-wrap items-center gap-1.5">
                              <span>
                                วันที่ขอ: <strong className="text-slate-900">{formatRequestDateSummary(req, 6)}</strong>
                              </span>
                              {isNonConsecutiveDates(resolveRequestDates(req)) && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-800 text-[10px] font-semibold">
                                  หลายวันไม่ติดกัน
                                </span>
                              )}
                              {(mixedTypes || mixedReasons) && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-900 text-[10px] font-semibold">
                                  กำหนดแยกตามวัน
                                </span>
                              )}
                            </p>

                            {(!mixedTypes && !mixedReasons) && (
                              <p>เหตุผล: {req.reason}</p>
                            )}

                            {/* Interactive Per-Day Approval Selector */}
                            {requestDayEntries.length > 0 && (
                              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-[11px] font-bold text-slate-800">
                                    พิจารณาอนุมัติรายวัน ({requestDayEntries.length} วัน):
                                  </p>
                                  {requestDayEntries.length > 1 && (
                                    <div className="flex items-center gap-2 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAllDaysDecision(
                                            req.requestId,
                                            requestDayEntries.map((d) => d.date),
                                            'approved'
                                          )
                                        }
                                        className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                                      >
                                        เลือกอนุมัติทุกวัน
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAllDaysDecision(
                                            req.requestId,
                                            requestDayEntries.map((d) => d.date),
                                            'rejected'
                                          )
                                        }
                                        className="font-semibold text-red-700 hover:underline cursor-pointer"
                                      >
                                        เลือกไม่อนุมัติทุกวัน
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                                  {requestDayEntries.map((entry) => {
                                    const currentChoice = savedDaySelections[entry.date] || 'approved';
                                    const isDayRejected = currentChoice === 'rejected';
                                    return (
                                      <div
                                        key={entry.date}
                                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                                          isDayRejected
                                            ? 'bg-red-50/60 border-red-200'
                                            : 'bg-white border-slate-200'
                                        }`}
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-[11px]">
                                          <span
                                            className={`font-mono-nums font-bold ${
                                              isDayRejected
                                                ? 'text-red-800 line-through'
                                                : 'text-slate-900'
                                            }`}
                                          >
                                            {formatThaiShortDate(entry.date)}
                                          </span>
                                          <span
                                            className={`inline-flex items-center px-1.5 py-0.2 rounded border text-[10px] font-bold ${LEAVE_TYPE_SHORT_CODES[entry.leaveType].badgeClass}`}
                                          >
                                            {LEAVE_TYPE_SHORT_CODES[entry.leaveType].code} ·{' '}
                                            {LEAVE_TYPE_SHORT_CODES[entry.leaveType].shortLabel}
                                          </span>
                                          {entry.reason && (
                                            <span className="text-slate-600 truncate max-w-[230px]">
                                              — {entry.reason}
                                            </span>
                                          )}
                                        </div>

                                        <div className="inline-flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleDayDecision(req.requestId, entry.date, 'approved')
                                            }
                                            className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                              !isDayRejected
                                                ? 'bg-emerald-700 text-white shadow-xs'
                                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
                                            }`}
                                          >
                                            อนุมัติ
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleDayDecision(req.requestId, entry.date, 'rejected')
                                            }
                                            className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                              isDayRejected
                                                ? 'bg-red-700 text-white shadow-xs'
                                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700'
                                            }`}
                                          >
                                            ไม่อนุมัติ
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {req.substituteName && (
                              <p>
                                ผู้ปฏิบัติงานแทน: <strong className="text-slate-800">{req.substituteName}</strong>{' '}
                                ·{' '}
                                <span
                                  className={
                                    req.substituteStatus === 'accepted'
                                      ? 'text-emerald-700 font-semibold'
                                      : req.substituteStatus === 'declined'
                                      ? 'text-red-700 font-semibold'
                                      : 'text-amber-700 font-medium'
                                  }
                                >
                                  {SUBSTITUTE_STATUS_LABELS[req.substituteStatus]}
                                </span>
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              {req.attachmentUrl && (
                                <button
                                  type="button"
                                  onClick={() => openAuthenticatedAttachment(req.attachmentUrl)}
                                  className="inline-flex items-center gap-1 text-violet-900 font-medium hover:underline cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  ดูเอกสารแนบ ({req.attachmentName || 'ไฟล์แนบ'})
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintingRequest(req)}
                                className="inline-flex items-center gap-1 text-slate-700 font-medium hover:text-slate-900 hover:underline cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                ดูแบบฟอร์มใบลาราชการ
                              </button>
                            </div>
                          </div>

                          {riskExceeded && (
                            <div className="flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                              <span>
                                ช่วงวันที่นี้มีผู้อนุมัติลาแล้ว {risk.count} คนในสายงาน (เกณฑ์ไม่เกิน {risk.limit} คน)
                              </span>
                            </div>
                          )}

                          <div className="pt-1 space-y-3">
                            <input
                              type="text"
                              maxLength={SCHEMA_LIMITS.NOTE_MAX}
                              value={noteByRequestId[req.requestId] || ''}
                              onChange={(e) =>
                                setNoteByRequestId((prev) => ({
                                  ...prev,
                                  [req.requestId]: e.target.value,
                                }))
                              }
                              placeholder="หมายเหตุถึงเจ้าหน้าที่ (ไม่บังคับ)"
                              className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-violet-900/20 focus:border-violet-900"
                            />

                            <div className="flex flex-wrap items-center gap-2.5">
                              {(hasMixedDecisions || isAllRejected) && (
                                <motion.button
                                  whileTap={{ scale: 0.98 }}
                                  type="button"
                                  disabled={reviewingId === req.requestId}
                                  onClick={() => handleDecision(req, 'apply_day_decisions')}
                                  className="flex-1 min-h-[44px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  {reviewingId === req.requestId
                                    ? 'กำลังบันทึก...'
                                    : hasMixedDecisions
                                    ? `บันทึกผลตามวันที่เลือก (อนุมัติ ${dayDecisionCount.approved} · ไม่อนุมัติ ${dayDecisionCount.rejected})`
                                    : `บันทึกไม่อนุมัติทุกวัน (${dayDecisionCount.rejected} วัน)`}
                                </motion.button>
                              )}

                              <motion.button
                                whileTap={{ scale: 0.98 }}
                                type="button"
                                disabled={reviewingId === req.requestId}
                                onClick={() => handleDecision(req, 'approve_all')}
                                className={`${
                                  hasMixedDecisions || isAllRejected
                                    ? 'min-h-[44px] px-3.5 py-2 bg-emerald-700 text-white hover:bg-emerald-800'
                                    : 'flex-1 min-h-[44px] px-4 py-2 bg-violet-900 text-white hover:bg-violet-800'
                                } text-xs font-semibold rounded-xl disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap`}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                {reviewingId === req.requestId
                                  ? 'กำลังดำเนินการ...'
                                  : requestDayEntries.length > 1
                                  ? `อนุมัติทั้งหมด (${requestDayEntries.length} วัน)`
                                  : 'อนุมัติและส่งแจ้งเตือน'}
                              </motion.button>

                              <motion.button
                                whileTap={{ scale: 0.98 }}
                                type="button"
                                disabled={reviewingId === req.requestId}
                                onClick={() => handleDecision(req, 'reject_all')}
                                className="min-h-[44px] px-4 py-2 bg-white border border-red-200 text-red-700 text-xs font-semibold rounded-xl hover:bg-red-50 disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                              >
                                <XCircle className="w-4 h-4" />
                                {requestDayEntries.length > 1 ? 'ไม่อนุมัติทั้งหมด' : 'ไม่อนุมัติ'}
                              </motion.button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>

            {/* Right Column: OR Coverage + Daily Morning LINE Summary + Recent History */}
            <section className="lg:col-span-5 space-y-6">
              <div className="surface-soft rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-violet-900 text-xs font-semibold">
                    <Users className="w-4 h-4" />
                    ความพร้อมอัตรากำลังแยกตามสายงานวันนี้
                  </div>
                </div>

                <div className="space-y-3">
                  {Array.from(
                    new Set([
                      ...orgOptions.departmentGroups.map((g) => g.id),
                      ...allUsers.map((u) => u.departmentGroup).filter(Boolean),
                    ])
                  ).map((grp) => {
                    const totalInGroup = allUsers.filter((u) => u.departmentGroup === grp).length;
                    const absentInGroup = onLeaveToday.filter(
                      (r) => r.departmentGroup === grp
                    ).length;
                    const present = Math.max(0, totalInGroup - absentInGroup);
                    const maxAbsent =
                      grp === 'anesthesiologist'
                        ? staffingRules.maxAnesthesiologist
                        : grp === 'nurse_anesthetist'
                        ? staffingRules.maxNurseAnesthetist
                        : staffingRules.maxSupportStaff;

                    return (
                      <div
                        key={grp}
                        className="flex items-center justify-between text-sm py-2 border-b border-slate-100 last:border-b-0"
                      >
                        <span className="text-slate-700 font-medium">
                          {resolveDepartmentGroupLabel(grp, orgOptions)}
                        </span>
                        <span className="font-mono-nums text-xs text-slate-600">
                          ปฏิบัติงาน <strong className="text-slate-900">{present}</strong> /{' '}
                          {totalInGroup} คน ·{' '}
                          <span className={absentInGroup > maxAbsent ? 'text-red-700 font-semibold' : ''}>
                            ลา {absentInGroup} (เกณฑ์ ≤ {maxAbsent})
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    disabled={sendingMorningSummary}
                    onClick={handleSendMorningLineSummary}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5 text-violet-300" />
                    {sendingMorningSummary
                      ? 'กำลังส่งสรุปเข้ากลุ่ม LINE...'
                      : 'ส่งสรุปผู้ลาวันนี้เข้ากลุ่ม LINE หัวหน้าเวร'}
                  </motion.button>

                  {morningSummaryPreview && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5">
                      <p className="font-semibold text-violet-900">{morningSummaryPreview.detail}</p>
                      <pre className="whitespace-pre-wrap text-[11px] text-slate-700 font-sans leading-relaxed">
                        {morningSummaryPreview.message}
                      </pre>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setSubTab('policies')}
                    className="w-full min-h-[40px] px-4 py-2 bg-violet-50 border border-violet-200 text-violet-950 text-xs font-semibold rounded-xl hover:bg-violet-100 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Clock className="w-3.5 h-3.5 text-violet-800" />
                    กำหนดวันหมดเขตขอหยุด/ขอลาประจำเดือน →
                  </button>
                </div>
              </div>

              <div className="surface-soft rounded-3xl p-6">
                <h3 className="text-base font-bold text-slate-900 mb-4">
                  ประวัติการพิจารณาล่าสุด
                </h3>
                <div className="divide-y divide-slate-100">
                  {allRequests
                    .filter((r) => r.status !== 'pending')
                    .slice(0, 6)
                    .map((req) => {
                      const decisionSummary = getRequestDayDecisionSummary(req);
                      return (
                        <div key={req.requestId} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <StaffAvatar
                                photoUrl={userPhotoByUid.get(req.applicantUid)}
                                name={req.applicantName}
                                size="xs"
                              />
                              <span className="font-semibold text-slate-900 truncate">
                                {req.applicantName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {decisionSummary.isPartial && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-900 text-[10px] font-semibold font-mono-nums">
                                  อนุมัติ {decisionSummary.approvedCount}/{decisionSummary.totalCount} วัน
                                </span>
                              )}
                              <span
                                className={
                                  req.status === 'approved'
                                    ? 'text-emerald-700 font-semibold'
                                    : req.status === 'rejected'
                                    ? 'text-red-700 font-semibold'
                                    : 'text-slate-500'
                                }
                              >
                                {LEAVE_STATUS_LABELS[req.status]}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-mono-nums">
                              {formatRequestLeaveTypeSummary(req)} · {formatRequestDateSummary(req, 3)} ({req.totalDays} วัน)
                            </span>
                            <button
                              type="button"
                              onClick={() => setPrintingRequest(req)}
                              className="inline-flex items-center gap-1 text-violet-900 hover:underline cursor-pointer shrink-0"
                            >
                              <Printer className="w-3 h-3" />
                              พิมพ์ใบลา
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  {allRequests.filter((r) => r.status !== 'pending').length === 0 && (
                    <p className="text-xs text-slate-500">ยังไม่มีประวัติรายการที่พิจารณาแล้ว</p>
                  )}
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {subTab === 'analytics' && (
          <ExecutiveAnalyticsTab
            key="analytics"
            allUsers={allUsers}
            allRequests={allRequests}
            dailyLeaveCounts={dailyLeaveCounts}
            customHolidays={customHolidays}
            staffingRules={staffingRules}
            orgOptions={orgOptions}
            onInspectDate={(iso) => {
              setSelectedCalIso(iso);
              const d = new Date(`${iso}T00:00:00`);
              if (!Number.isNaN(d.getTime())) {
                setCalYear(d.getFullYear());
                setCalMonth(d.getMonth());
              }
              setSubTab('calendar');
            }}
          />
        )}

        {subTab === 'balances' && (
          <motion.section
            key="balances"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  รายงานสรุปยอดวันลาคงเหลือรายบุคคล
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · ข้อมูลอัปเดตอัตโนมัติตามการอนุมัติจริง
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {canManageRolesAndQuotas && (
                  <>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => setShowOrgOptionsModal(true)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-amber-50 border border-amber-300/70 text-amber-950 text-xs font-semibold rounded-xl hover:bg-amber-100/80 cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-amber-800" />
                      เพิ่มประเภทบุคลากร / สายงาน
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={exportStaffCsvTemplate}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-violet-800" />
                      ตัวอย่าง CSV บุคลากร
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => setShowCsvImportModal(true)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      นำเข้าบุคลากร CSV
                    </motion.button>
                  </>
                )}
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => exportLeaveBalancesCsv(filteredStaff)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  ส่งออก Excel (CSV)
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  พิมพ์รายงาน
                </motion.button>
              </div>
            </div>

            {canManageRolesAndQuotas && memberRegistrations.length > 0 && (
              <div className="bg-violet-50/60 border border-violet-200/80 rounded-2xl p-4 sm:p-5 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-violet-800" />
                      ใบสมัครสมาชิกใหม่จากแบบฟอร์มการรับสมัคร ({memberRegistrations.length})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      ตรวจสอบข้อมูลผู้สมัคร แก้ไขสิทธิวันลาพักผ่อนสะสม และกดยืนยันสมาชิก
                    </p>
                  </div>
                  {pendingRegistrationsCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold font-mono-nums">
                      รอตรวจสอบ {pendingRegistrationsCount} รายการ
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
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
                        className="bg-white border border-violet-200/70 rounded-xl p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <StaffAvatar
                              photoUrl={matchedUser?.photoUrl}
                              name={app.displayName}
                              size="sm"
                            />
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-slate-900">
                                  {app.displayName}
                                </span>
                                {app.username && (
                                  <span className="font-mono text-xs text-violet-900 font-semibold">
                                    @{app.username}
                                  </span>
                                )}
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
                              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1 mt-1">
                                หมายเหตุผู้สมัคร: {app.note}
                              </p>
                            )}
                            </div>
                          </div>
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 ${
                              app.reviewStatus === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : app.reviewStatus === 'rejected'
                                ? 'bg-red-50 text-red-800 border-red-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {REGISTRATION_STATUS_LABELS[app.reviewStatus]}
                          </span>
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
                            placeholder="หมายเหตุการตรวจสิทธิ์ / วันลาสะสมยกมา"
                            className="flex-1 min-h-[36px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {matchedUser && (
                              <button
                                type="button"
                                onClick={() => openEditStaffModal(matchedUser)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-violet-900 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                แก้ไขสิทธิ์ / วันลา
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewMemberRegistration(app, 'verified')}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              ยืนยันสมาชิก
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewMemberRegistration(app, 'rejected')}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 rounded-lg cursor-pointer"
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

            <div className="flex flex-col sm:flex-row gap-3 no-print">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาชื่อเจ้าหน้าที่ หรือตำแหน่ง..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-900/20 focus:border-violet-900"
                />
              </div>

              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value as 'all' | DepartmentGroup)}
                className="min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-900/20 focus:border-violet-900"
              >
                <option value="all">ทุกสายงาน</option>
                {orgOptions.departmentGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 pr-4 font-medium">ชื่อ-นามสกุล / ตำแหน่ง</th>
                    <th className="py-3 px-3 font-medium">สายงาน / ประเภท</th>
                    <th className="py-3 px-3 font-medium text-right">พักผ่อน (สิทธิ+สะสม)</th>
                    <th className="py-3 px-3 font-medium text-right">พักผ่อนใช้ไป</th>
                    <th className="py-3 px-3 font-medium text-right">พักผ่อนคงเหลือ</th>
                    <th className="py-3 px-3 font-medium text-right">ลาป่วยคงเหลือ</th>
                    <th className="py-3 px-3 font-medium text-right">ลากิจคงเหลือ</th>
                    {canManageRolesAndQuotas && (
                      <th className="py-3 pl-3 font-medium text-right no-print">จัดการ</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStaff.map((staff) => {
                    const totalAnnual = (staff.annualQuota || 0) + (staff.annualCarryOver || 0);
                    const remAnnual = Math.max(0, totalAnnual - (staff.annualUsed || 0));
                    const remSick = Math.max(0, (staff.sickQuota || 0) - (staff.sickUsed || 0));
                    const remPersonal = Math.max(
                      0,
                      (staff.personalQuota || 0) - (staff.personalUsed || 0)
                    );
                    return (
                      <tr key={staff.uid} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2.5">
                            <StaffAvatar
                              photoUrl={staff.photoUrl}
                              name={staff.displayName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{staff.displayName}</p>
                              <p className="text-xs text-slate-500">
                                {staff.position} · {ROLE_LABELS[staff.role]}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="text-xs text-slate-800">
                            {resolveDepartmentGroupLabel(staff.departmentGroup, orgOptions)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {resolveEmploymentTypeLabel(staff.employmentType, orgOptions)}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-nums text-slate-700">
                          {totalAnnual} วัน
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-nums text-slate-600">
                          {staff.annualUsed} วัน
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-nums font-bold text-violet-900">
                          {remAnnual} วัน
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-nums text-slate-700">
                          {remSick} / {staff.sickQuota}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-nums text-slate-700">
                          {remPersonal} / {staff.personalQuota}
                        </td>
                        {canManageRolesAndQuotas && (
                          <td className="py-3.5 pl-3 text-right no-print">
                            <button
                              type="button"
                              onClick={() => openEditStaffModal(staff)}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 text-xs font-medium text-violet-900 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              แก้ไขสิทธิ์
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {canManageRolesAndQuotas && (
              <div className="pt-4 border-t border-slate-100 no-print">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 text-violet-900" />
                        ประมวลผลยกยอดวันลาสะสมสิ้นปีงบประมาณ (1 ตุลาคม)
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        คำนวณวันลาพักผ่อนคงเหลือของบุคลากรทั้ง {allUsers.length} คน ยกไปเป็นสิทธิสะสมตามเพดานที่กำหนด และรีเซ็ตยอดใช้แล้วปีงบประมาณใหม่
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useSeniorityCap}
                          onChange={(e) => setUseSeniorityCap(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        <span>คำนวณตามสิทธิรายบุคคล (พกส. 15 / ข้าราชการ 20–30 วัน)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                          กำหนดเอง (วัน):
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          disabled={useSeniorityCap}
                          value={rolloverCap}
                          onChange={(e) => setRolloverCap(Number(e.target.value))}
                          className="w-20 min-h-[40px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-sm bg-white font-mono-nums text-right disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-slate-600 font-mono-nums">
                      ประมาณการวันลาพักผ่อนสะสมรวมที่จะยกยอดไปปีงบประมาณหน้า:{' '}
                      <strong className="text-violet-900">{rolloverPreviewTotal} วัน</strong>
                    </p>
                    {!confirmRollover ? (
                      <button
                        type="button"
                        onClick={() => setConfirmRollover(true)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        เตรียมยกยอดวันลาประจำปีงบประมาณ
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmRollover(false)}
                          className="min-h-[40px] px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={runningRollover}
                          onClick={handleRunFiscalRollover}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {runningRollover ? 'กำลังประมวลผล...' : 'ยืนยันประมวลผลสิ้นปีงบประมาณ'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.section>
        )}

        {subTab === 'shifts' && (
          <motion.div
            key="shifts"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-2 text-violet-900">
                <Clock className="w-5 h-5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    จัดตารางเวรปฏิบัติงานห้องผ่าตัด (OR Shift Schedule)
                  </h2>
                  <p className="text-xs text-slate-500">
                    ระบบจะแจ้งเตือนความขัดแย้งอัตโนมัติเมื่อเจ้าหน้าที่ขอลาในวันที่มีเวร
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateShift} className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บุคลากรผู้ปฏิบัติงาน
                  </label>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">กะเวลาเวร</label>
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
                    placeholder="เช่น ห้องผ่าตัดหลัก (OR 1-6) / ห้องพักฟื้น PACU"
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={creatingShift}
                    className="w-full min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    {creatingShift ? 'กำลังบันทึกเวร...' : 'เพิ่มเวรลงตาราง'}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  รายการเวรในระบบ ({allShifts.length} รายการ)
                </h3>
                {allShifts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">ยังไม่มีการจัดตารางเวรในระบบ</p>
                ) : (
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
                    {allShifts.map((s) => (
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
                          onClick={() => handleDeleteShift(s)}
                          className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
                          aria-label="ลบเวร"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 text-violet-900">
                <ArrowLeftRight className="w-5 h-5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    บอร์ดอนุมัติคำขอแลกเวร / สลับเวรออนไลน์
                  </h2>
                  <p className="text-xs text-slate-500">
                    เมื่อหัวหน้างานกดอนุมัติ ระบบจะโอนชื่อผู้เข้าเวรในตารางให้อัตโนมัติ
                  </p>
                </div>
              </div>

              {allShiftSwaps.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                  ยังไม่มีคำขอสลับเวรในระบบ
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {allShiftSwaps.map((sw) => {
                    const selectedUid = swapTargetUidBySwapId[sw.swapId] ?? sw.targetUid ?? '';
                    const isPending = sw.supervisorStatus === 'pending';
                    return (
                      <div key={sw.swapId} className="py-4 first:pt-0 last:pb-0 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              {sw.requesterName} → {sw.targetName}
                            </p>
                            <p className="text-slate-600 font-mono-nums">
                              เวรวันที่ {sw.shiftDate} · {SHIFT_TYPE_LABELS[sw.shiftType]}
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
                          สถานะเพื่อนร่วมงาน: {SWAP_TARGET_STATUS_LABELS[sw.targetStatus]}
                        </p>

                        {isPending && (
                          <div className="pt-1 space-y-2">
                            {!sw.targetUid && (
                              <div>
                                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                  ระบุบัญชีเจ้าหน้าที่ผู้รับเวรแทน (เพื่อโอนเวรในตาราง)
                                </label>
                                <select
                                  value={selectedUid}
                                  onChange={(e) =>
                                    setSwapTargetUidBySwapId((prev) => ({
                                      ...prev,
                                      [sw.swapId]: e.target.value,
                                    }))
                                  }
                                  className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                                >
                                  <option value="">-- เลือกบุคลากรผู้รับเวรแทน --</option>
                                  {allUsers
                                    .filter((u) => u.uid !== sw.requesterUid)
                                    .map((u) => (
                                      <option key={u.uid} value={u.uid}>
                                        {u.displayName} ({resolveDepartmentGroupLabel(u.departmentGroup, orgOptions)})
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={reviewingSwapId === sw.swapId}
                                onClick={() => handleReviewSwap(sw, 'approved')}
                                className="flex-1 min-h-[38px] px-3 py-1.5 bg-violet-900 text-white font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                              >
                                {reviewingSwapId === sw.swapId ? 'กำลังบันทึก...' : 'อนุมัติสลับเวร'}
                              </button>
                              <button
                                type="button"
                                disabled={reviewingSwapId === sw.swapId}
                                onClick={() => handleReviewSwap(sw, 'rejected')}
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
          </motion.div>
        )}

        {subTab === 'matrix' && (
          <motion.div
            key="matrix"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
          >
            <MonthlyMatrixReport
              allUsers={allUsers}
              allRequests={allRequests}
              customHolidays={customHolidays}
              orgOptions={orgOptions}
            />
          </motion.div>
        )}

        {subTab === 'calendar' && (
          <motion.section
            key="calendar"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-violet-900" />
                  ปฏิทินการลารวมทีม ({THAI_MONTHS[calMonth]} {calYear + 543})
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  แสดงวันหยุดราชการไทยและรายชื่อเจ้าหน้าที่ที่ลาพร้อมผู้ปฏิบัติงานแทน
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                  aria-label="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                  aria-label="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
              {['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'].map((dayLabel) => (
                <div key={dayLabel} className="py-1.5">
                  {dayLabel}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {calendarDays.map((cell) => {
                const isSelected = cell.day !== null && cell.iso === selectedCalIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={cell.day === null}
                    onClick={() => cell.day !== null && setSelectedCalIso(cell.iso)}
                    className={`min-h-[96px] p-2.5 rounded-xl border text-left transition-colors ${
                      cell.day === null
                        ? 'border-transparent bg-transparent hidden md:block cursor-default'
                        : isSelected
                        ? 'border-violet-900 bg-violet-50/70 cursor-pointer'
                        : cell.holidayName
                        ? 'border-rose-200 bg-rose-50/40 hover:border-rose-300 cursor-pointer'
                        : cell.iso === todayIso
                        ? 'border-violet-700/50 bg-violet-50/20 hover:border-violet-900 cursor-pointer'
                        : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                    }`}
                  >
                    {cell.day !== null && (
                      <>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-slate-800 font-mono-nums">
                            {cell.day}
                          </span>
                          {cell.leaves.length > 0 && (
                            <span
                              className={`text-[11px] font-semibold font-mono-nums ${
                                cell.leaves.length >= 3
                                  ? 'text-red-700'
                                  : cell.leaves.length >= 2
                                  ? 'text-amber-800'
                                  : 'text-violet-900'
                              }`}
                            >
                              {cell.leaves.length >= 3 ? `เต็ม 3/3` : `${cell.leaves.length}/3`}
                            </span>
                          )}
                        </div>
                        {cell.holidayName && (
                          <p className="text-[10px] font-semibold text-rose-700 truncate mb-1">
                            {cell.holidayName}
                          </p>
                        )}
                        <div className="space-y-1">
                          {cell.leaves.slice(0, 3).map((lv, idx) => {
                            const dayType = resolveDayLeaveType(lv, cell.iso);
                            return (
                              <p
                                key={lv.requestId}
                                className={`text-[11px] truncate font-medium ${
                                  lv.status === 'approved' ? 'text-violet-900' : 'text-amber-700'
                                }`}
                              >
                                #{idx + 1} {LEAVE_TYPE_SHORT_CODES[dayType]?.code || ''} {lv.applicantName.split(' ')[0]} ·{' '}
                                {lv.status === 'approved' ? 'อนุมัติ' : 'รอ'}
                              </p>
                            );
                          })}
                          {cell.leaves.length > 3 && (
                            <p className="text-[10px] text-slate-500">
                              +{cell.leaves.length - 3} รายการ
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Day Detail Panel */}
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedCalIso}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 font-mono-nums">
                      รายละเอียดการลาวันที่ {selectedCalIso} ({selectedDayLeaves.length} รายการ)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      เรียงลำดับตามเวลาที่ขอก่อน → ผู้ขอทีหลัง (#1 ยื่นคำขอก่อน)
                    </p>
                  </div>
                  {holidayMap.get(selectedCalIso) && (
                    <span className="text-xs font-semibold text-rose-700">
                      วันหยุด: {holidayMap.get(selectedCalIso)}
                    </span>
                  )}
                </div>

                {selectedDayLeaves.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    ไม่มีเจ้าหน้าที่ลาในวันที่เลือก อัตรากำลังพร้อมปฏิบัติงานเต็มทีม
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                    {selectedDayLeaves.map((lv, idx) => {
                      const dayType = resolveDayLeaveType(lv, selectedCalIso);
                      const dayReason = resolveDayReason(lv, selectedCalIso);
                      const codeMeta = LEAVE_TYPE_SHORT_CODES[dayType];
                      const timeStr = formatThaiRequestTime(lv);
                      return (
                        <div
                          key={lv.requestId}
                          className="bg-white border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-violet-900 text-white text-[10px] font-bold font-mono-nums shrink-0">
                                #{idx + 1}
                              </span>
                              <span
                                className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${codeMeta.badgeClass}`}
                              >
                                {codeMeta.code}
                              </span>
                              <span className="font-semibold text-slate-900 truncate">{lv.applicantName}</span>
                            </div>
                            <span
                              className={
                                lv.status === 'approved'
                                  ? 'text-emerald-700 font-semibold shrink-0'
                                  : 'text-amber-700 font-semibold shrink-0'
                              }
                            >
                              {LEAVE_STATUS_LABELS[lv.status]}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            {LEAVE_TYPE_LABELS[dayType]} · {resolveDepartmentGroupLabel(lv.departmentGroup, orgOptions)}
                            {timeStr ? ` · ขอ ${timeStr} น.` : ''}
                          </p>
                          {dayReason && (
                            <p className="text-slate-600">เหตุผล: {dayReason}</p>
                          )}
                          {lv.substituteName && (
                            <p className="text-slate-500">
                              ผู้ปฏิบัติงานแทน: {lv.substituteName} ({SUBSTITUTE_STATUS_LABELS[lv.substituteStatus]})
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.section>
        )}

        {subTab === 'channels' && (
          <motion.div
            key="channels"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="space-y-8"
          >
            <WelcomePopupStudio
              currentUser={currentUser}
              popupConfig={welcomePopupConfig}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <section className="lg:col-span-6 space-y-6">
              <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2 text-violet-900">
                  <BellRing className="w-5 h-5" />
                  <h2 className="text-lg font-bold text-slate-900">
                    สถานะการเชื่อมต่อแจ้งเตือน Email & LINE อัตโนมัติ
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-xl p-4">
                    <p className="font-semibold text-slate-900 mb-1">Email SMTP / Gmail</p>
                    <p
                      className={
                        channelHealth?.emailConfigured
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700'
                      }
                    >
                      {channelHealth?.emailConfigured
                        ? 'เชื่อมต่อ Email พร้อมส่งแจ้งเตือนจริงแล้ว'
                        : 'รอตั้งค่า Email SMTP ในตัวแปรสภาพแวดล้อมของเซิร์ฟเวอร์'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-4">
                    <p className="font-semibold text-slate-900 mb-1">LINE Messaging / Notify</p>
                    <p
                      className={
                        channelHealth?.lineConfigured
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700'
                      }
                    >
                      {channelHealth?.lineConfigured
                        ? 'เชื่อมต่อ LINE Token พร้อมส่งจริงแล้ว'
                        : 'รอตั้งค่า LINE Channel Token ในตัวแปรสภาพแวดล้อม'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-4">
                    <p className="font-semibold text-slate-900 mb-1">LINE Webhook (ขอรหัส ID อัตโนมัติ)</p>
                    <p
                      className={
                        channelHealth?.lineWebhookReady
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700'
                      }
                    >
                      {channelHealth?.lineWebhookReady
                        ? 'เปิดรับ Webhook พิมพ์คำว่า "id" หรือ "รหัส" ใน LINE แล้ว'
                        : 'รอเปิดใช้งาน LINE Channel Secret สำหรับ Webhook'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-4">
                    <p className="font-semibold text-slate-900 mb-1">อีเมลแจ้งเตือนผู้บริหาร / หัวหน้าเวร</p>
                    <p
                      className={
                        channelHealth?.adminNotifyEmailConfigured
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700'
                      }
                    >
                      {channelHealth?.adminNotifyEmailConfigured
                        ? 'พร้อมส่งอีเมลเตือนทันทีเมื่อมีเจ้าหน้าที่ส่งคำขอลาใหม่'
                        : 'ยังไม่ได้ตั้งค่าอีเมลหัวหน้าเวรสำหรับรับคำขอใหม่'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleTestNotification}
                  className="space-y-3 pt-2 border-t border-slate-100"
                >
                  <p className="text-xs font-semibold text-slate-700">
                    ทดสอบส่งข้อความแจ้งเตือน Email & LINE
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="อีเมลทดสอบ (ค่าเริ่มต้น: อีเมลของคุณ)"
                      className="min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      value={testLineId}
                      onChange={(e) => setTestLineId(e.target.value)}
                      placeholder="LINE User ID ทดสอบ (ถ้ามี)"
                      className="min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  {testResult && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      {testResult}
                    </p>
                  )}
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={testingNotify}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingNotify ? 'กำลังทดสอบ...' : 'ทดสอบส่งแจ้งเตือน'}
                  </motion.button>
                </form>
              </div>

              <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
                <div className="flex items-center gap-2 text-violet-900">
                  <Clock className="w-5 h-5" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      ส่งแจ้งเตือนล่วงหน้า 1 วันก่อนเริ่มวันลา (LINE & Email)
                    </h3>
                    <p className="text-xs text-slate-500">
                      เตือนผู้ลาล่วงหน้าและส่งรายชื่อผู้เริ่มลาพรุ่งนี้เข้ากลุ่ม LINE หัวหน้าเวร
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      วันที่เริ่มวันลาเป้าหมาย
                    </label>
                    <input
                      type="date"
                      value={reminderTargetDate}
                      onChange={(e) => setReminderTargetDate(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono-nums"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sendingReminders}
                    onClick={handleDispatchPreLeaveReminders}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingReminders
                      ? 'กำลังส่งเตือน...'
                      : `ส่งแจ้งเตือนล่วงหน้า (${duePreLeaveRequests.length} ราย)`}
                  </button>
                </div>

                {duePreLeaveRequests.length > 0 ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
                    {duePreLeaveRequests.map((r) => (
                      <p key={r.requestId} className="text-slate-700">
                        • <strong>{r.applicantName}</strong> ({LEAVE_TYPE_LABELS[resolveDayLeaveType(r, reminderTargetDate)]}
                        {r.substituteName ? ` · แทนโดย ${r.substituteName}` : ''})
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    ไม่มีรายการลาอนุมัติที่เริ่มลาในวันที่ {reminderTargetDate}
                  </p>
                )}

                {reminderResult && (
                  <p className="text-xs text-violet-950 bg-violet-50 border border-violet-200 rounded-xl p-3">
                    {reminderResult}
                  </p>
                )}
              </div>

              <div className="surface-soft rounded-3xl p-6 sm:p-8">
                <h3 className="text-base font-bold text-slate-900 mb-4">
                  ประวัติการส่งแจ้งเตือนอัตโนมัติล่าสุด
                </h3>
                {notificationLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">ยังไม่มีประวัติการส่งแจ้งเตือนในระบบ</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {notificationLogs.slice(0, 8).map((log) => (
                      <div key={log.logId} className="py-3 first:pt-0 last:pb-0 text-xs">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900">{log.recipientName}</span>
                          <span className="text-slate-500">
                            Email: {log.emailSent ? 'ส่งแล้ว' : 'รอตั้งค่า'} · LINE:{' '}
                            {log.lineSent ? 'ส่งแล้ว' : 'รอตั้งค่า'}
                          </span>
                        </div>
                        <p className="text-slate-600">{log.deliveryDetail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-2 text-violet-900">
                <Megaphone className="w-5 h-5" />
                <h2 className="text-lg font-bold text-slate-900">
                  เผยแพร่ข่าวประชาสัมพันธ์ / ประกาศราชการ / ข้อมูล ITA
                </h2>
              </div>

              <form onSubmit={handlePublishAnnouncement} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หัวข้อประกาศ / ข่าวประชาสัมพันธ์
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="เช่น กำหนดการซ้อมแผนช่วยเหลือผู้ป่วยวิกฤตในห้องผ่าตัด"
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      หมวดหมู่
                    </label>
                    <select
                      value={annCategory}
                      onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      <option value="news">ข่าวประชาสัมพันธ์</option>
                      <option value="circular">หนังสือเวียน / คำสั่ง</option>
                      <option value="ita">เปิดเผยข้อมูลภาครัฐ (ITA)</option>
                      <option value="sop">คู่มือ / มาตรฐานปฏิบัติงาน</option>
                      <option value="schedule">ตารางเวรและบริการ</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={annPinned}
                        onChange={(e) => setAnnPinned(e.target.checked)}
                        className="w-4 h-4 accent-violet-900"
                      />
                      ปักหมุดเป็นประกาศสำคัญ
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={annBroadcastNow}
                        onChange={(e) => setAnnBroadcastNow(e.target.checked)}
                        className="w-4 h-4 accent-violet-900"
                      />
                      ส่งแจ้งเตือนข่าวสารเข้า LINE ทันที
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                        onChange={handleAnnImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.ATTACHMENT_URL_MAX}
                      value={annImageUrl}
                      onChange={(e) => setAnnImageUrl(e.target.value)}
                      placeholder="URL ภาพปก หรือเว้นว่าง"
                      className="flex-1 min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  {annImageUrl && (
                    <div className="mt-2 h-24 w-48 rounded-xl overflow-hidden border border-violet-200">
                      <ResilientImage
                        src={annImageUrl}
                        alt="ตัวอย่างภาพปกข่าว"
                        fallbackTitle="ภาพปกข่าว"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รายละเอียดประกาศ
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX}
                    value={annSummary}
                    onChange={(e) => setAnnSummary(e.target.value)}
                    placeholder="สรุปสาระสำคัญของหนังสือเวียนหรือประกาศ..."
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={publishingAnn || uploadingAnnImg}
                  className="min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                >
                  {publishingAnn ? 'กำลังเผยแพร่...' : 'เผยแพร่ประกาศขึ้นหน้าเว็บไซต์'}
                </motion.button>
              </form>

              {liveAnnouncements.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">ประกาศที่เผยแพร่ในระบบคลาวด์</h3>
                  <div className="divide-y divide-slate-100">
                    {liveAnnouncements.map((ann) => (
                      <div
                        key={ann.announcementId}
                        className="py-2.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{ann.title}</p>
                          <p className="text-slate-500">
                            {ANNOUNCEMENT_CATEGORY_LABELS[ann.category]} · {ann.publishedDate}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={broadcastingAnnId === ann.announcementId}
                            onClick={() => handleBroadcastExistingAnnouncement(ann)}
                            className="p-2 text-violet-900 hover:bg-violet-50 rounded-lg cursor-pointer"
                            title="แจ้งเตือนข่าวสารเข้า LINE"
                            aria-label="แจ้งเตือนข่าวสาร"
                          >
                            <Bell className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeAnnouncement(ann.announcementId)}
                            className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            aria-label="ลบประกาศ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
            </div>
          </motion.div>
        )}

        {subTab === 'policies' && (
          <motion.div
            key="policies"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Supervisor Monthly Deadlines & OR Staffing Guardrail Thresholds */}
            <section className="lg:col-span-5 space-y-6">
              <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5 border border-violet-200/80">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-5 h-5 text-violet-900 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      กำหนดวันหมดเวลาการขอหยุด / ขอลาแต่ละเดือน
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      หัวหน้างานกำหนดวันหมดเขตจองของแต่ละเดือนได้ทันที (ค่าเริ่มต้นก่อนวันที่ 10 สำหรับขอหยุดเดือนถัดไป)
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
                    เปิดใช้งานการล็อกวันหมดเขตขอหยุด/ขอลาล่วงหน้ารายเดือน
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        วันที่หมดเขตปกติ (1–28)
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
                          ก่อนวันที่ {defaultCutoffDay} (ยื่นได้ถึงสิ้นวันที่ {Math.max(1, defaultCutoffDay - 1)})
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
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(LEAVE_TYPE_SHORT_CODES) as LeaveType[]).map((lt) => {
                        const checked = exemptLeaveTypes.includes(lt);
                        const meta = LEAVE_TYPE_SHORT_CODES[lt];
                        return (
                          <button
                            key={lt}
                            type="button"
                            onClick={() => handleToggleExemptLeaveType(lt)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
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

                  <div className="bg-violet-50/70 border border-violet-200/80 rounded-xl p-3 space-y-1 text-xs">
                    <p className="font-semibold text-violet-950">สถานะการจองตามเกณฑ์ปัจจุบัน:</p>
                    {[0, 1, 2].map((offset) => {
                      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() + offset, 1);
                      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                      const st = getMonthDeadlineStatus(ym, {
                        enabled: deadlineEnabled,
                        defaultCutoffDay,
                        cutoffBoundary,
                        exemptLeaveTypes,
                        monthlyOverrides,
                      }, nowDate);
                      return (
                        <div key={ym} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-800">{formatThaiMonthYear(ym, true)}</span>
                          <span className={st.allowed ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                            {st.allowed ? `เปิดรับ (${st.cutoffDescription})` : st.reasonIfBlocked}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={savingDeadlines}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingDeadlines ? 'กำลังบันทึก...' : 'บันทึกกติกาวันหมดเขตหลัก'}
                  </motion.button>
                </form>

                {/* Per-month custom override form & list */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      กำหนดวันหมดเวลาเฉพาะเดือน (กรณีเลื่อนกำหนด / เปิด-ปิดพิเศษ)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      เลือกเดือนเป้าหมายเพื่อกำหนดวัน-เวลาปิดรับเอง เปิดรับตลอด หรือปิดรับทันที
                    </p>
                  </div>

                  <form onSubmit={handleUpsertMonthlyOverride} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">เดือนเป้าหมาย</label>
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
                        <div className="sm:col-span-5">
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
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">หมายเหตุ</label>
                          <input
                            type="text"
                            maxLength={120}
                            value={ovNote}
                            onChange={(e) => setOvNote(e.target.value)}
                            placeholder="เช่น ขยายเวลา"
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
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3 bg-white">
                      {monthlyOverrides.map((ov) => (
                        <div key={ov.month} className="py-2 flex items-center justify-between gap-2 text-xs">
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

              <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2 text-violet-900">
                  <Shield className="w-5 h-5" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      เกณฑ์ความพร้อมอัตรากำลังห้องผ่าตัด (OR Guardrail)
                    </h2>
                    <p className="text-xs text-slate-500">
                      กำหนดจำนวนบุคลากรสูงสุดที่อนุญาตให้ลาพร้อมกันในแต่ละวันต่อสายงาน
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveStaffingRules} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      วิสัญญีแพทย์ (ลาพร้อมกันได้สูงสุด / วัน)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={ruleAnes}
                      onChange={(e) => setRuleAnes(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      พยาบาลวิสัญญี (ลาพร้อมกันได้สูงสุด / วัน)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={ruleNurse}
                      onChange={(e) => setRuleNurse(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      เจ้าหน้าที่สนับสนุนบริการ (ลาพร้อมกันได้สูงสุด / วัน)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={ruleSupport}
                      onChange={(e) => setRuleSupport(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={savingRules}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingRules ? 'กำลังบันทึก...' : 'บันทึกเกณฑ์อัตรากำลัง'}
                  </motion.button>
                </form>
              </div>
            </section>

            {/* Thai Public Holidays & Hospital Special Holidays */}
            <section className="lg:col-span-7 surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-2 text-violet-900">
                <CalendarDays className="w-5 h-5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    ปฏิทินวันหยุดราชการไทยและวันหยุดพิเศษโรงพยาบาล
                  </h2>
                  <p className="text-xs text-slate-500">
                    ระบบจองวันลาจะหักวันหยุดเหล่านี้ออกจากการคำนวณวันทำการให้อัตโนมัติ
                  </p>
                </div>
              </div>

              {canManageRolesAndQuotas && (
                <form
                  onSubmit={handleAddCustomHoliday}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      วันที่
                    </label>
                    <input
                      type="date"
                      required
                      value={newHolidayDate}
                      onChange={(e) => setNewHolidayDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono-nums"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อวันหยุดพิเศษ / กิจกรรมโรงพยาบาล
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={newHolidayName}
                      onChange={(e) => setNewHolidayName(e.target.value)}
                      placeholder="เช่น วันหยุดชดเชยพิเศษ..."
                      className="w-full min-h-[42px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={savingHolidays}
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มวันหยุด
                    </button>
                  </div>
                </form>
              )}

              {customHolidays.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-700">
                    วันหยุดพิเศษที่ฝ่ายบุคคลกำหนดเพิ่มเติม ({customHolidays.length} วัน)
                  </h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
                    {customHolidays.map((h) => (
                      <div key={h.date} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-mono-nums font-semibold text-violet-900 mr-3">
                            {h.date}
                          </span>
                          <span className="text-slate-800">{h.name}</span>
                        </div>
                        {canManageRolesAndQuotas && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomHoliday(h.date)}
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            aria-label="ลบวันหยุด"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-700">
                  วันหยุดราชการประจำปี 2569 – 2570 ({DEFAULT_THAI_HOLIDAYS.length} วัน)
                </h3>
                <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 px-4">
                  {DEFAULT_THAI_HOLIDAYS.map((h) => (
                    <div key={`${h.date}-${h.name}`} className="py-2 flex items-center gap-3 text-xs">
                      <span className="font-mono-nums font-medium text-slate-500 shrink-0">
                        {h.date}
                      </span>
                      <span className="text-slate-800">{h.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {canManageRolesAndQuotas && (
              <section className="lg:col-span-12 surface-soft rounded-3xl p-6 sm:p-8 border border-amber-200/70">
                <OrgOptionsManagerPanel
                  orgOptions={orgOptions}
                  actorName={currentUser.displayName}
                  onSaved={() => {
                    setActionFeedback('บันทึกประเภทบุคลากร สายงาน และตำแหน่งเรียบร้อยแล้ว');
                  }}
                />
              </section>
            )}
          </motion.div>
        )}

        {subTab === 'governance' && canManageRolesAndQuotas && (
          <motion.div
            key="governance"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 text-violet-900">
                <MessageSquareMore className="w-5 h-5" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    กล่องรับข้อเสนอแนะความโปร่งใส (ITA Feedback Box)
                  </h2>
                  <p className="text-xs text-slate-500">
                    ตรวจสอบข้อร้องเรียน ข้อเสนอแนะ และตอบกลับผู้ส่งเรื่องอย่างเป็นทางการ
                  </p>
                </div>
              </div>

              {allItaFeedbacks.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                  ยังไม่มีข้อเสนอแนะหรือเรื่องร้องเรียนเข้ามาในระบบ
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
                          <span
                            className={`font-semibold ${
                              fb.status === 'resolved'
                                ? 'text-emerald-700'
                                : fb.status === 'in_review'
                                ? 'text-amber-700'
                                : 'text-violet-900'
                            }`}
                          >
                            {ITA_STATUS_LABELS[fb.status]}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
                          {fb.message}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={currentStatus}
                            onChange={(e) =>
                              setItaStatusById((prev) => ({
                                ...prev,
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
                              setItaReplyById((prev) => ({
                                ...prev,
                                [fb.feedbackId]: e.target.value,
                              }))
                            }
                            placeholder="บันทึกคำชี้แจงตอบกลับ..."
                            className="sm:col-span-2 min-h-[38px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingItaId === fb.feedbackId}
                            onClick={() => handleSaveItaReply(fb)}
                            className="min-h-[36px] px-3.5 py-1.5 bg-violet-900 text-white font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                          >
                            {savingItaId === fb.feedbackId ? 'กำลังบันทึก...' : 'บันทึกคำชี้แจง ITA'}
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
                    บันทึกการตรวจสอบความเคลื่อนไหวระบบ (Immutable Audit Log)
                  </h2>
                  <p className="text-xs text-slate-500">
                    บันทึกถาวรไม่สามารถแก้ไขหรือลบทิ้งได้ ตามมาตรฐานความโปร่งใสภาครัฐ (ITA)
                  </p>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="ค้นหาผู้ดำเนินการ, ประเภทกิจกรรม หรือรายละเอียด..."
                  className="w-full min-h-[40px] pl-10 pr-3 py-1.5 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              {filteredAuditLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">ยังไม่มีบันทึก Audit Log</p>
              ) : (
                <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
                  {filteredAuditLogs.slice(0, 80).map((log) => {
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: HR Edit Staff Quotas & Role */}
      <AnimatePresence>
        {editingStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-violet-900" />
                  <h3 className="text-lg font-bold text-slate-900">
                    ปรับปรุงสิทธิและวันลา: {editingStaff.displayName}
                  </h3>
                </div>
              </div>

              <form onSubmit={handleSaveStaffModal} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      บทบาทในระบบ
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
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
                      สายงาน
                    </label>
                    <select
                      value={editGroup}
                      onChange={(e) => setEditGroup(e.target.value as DepartmentGroup)}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {!orgOptions.departmentGroups.some((g) => g.id === editGroup) && (
                        <option value={editGroup}>
                          {resolveDepartmentGroupLabel(editGroup, orgOptions)}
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
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ประเภทบุคลากร
                    </label>
                    <select
                      value={editEmpType}
                      onChange={(e) => setEditEmpType(e.target.value as EmploymentType)}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {!orgOptions.employmentTypes.some((emp) => emp.id === editEmpType) && (
                        <option value={editEmpType}>
                          {resolveEmploymentTypeLabel(editEmpType, orgOptions)}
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
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      อายุราชการ / อายุงาน (ปี)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={editTenureYears}
                      onChange={(e) => setEditTenureYears(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                    <span className="block text-[11px] text-violet-800 mt-0.5 tabular-nums">
                      เพดานสะสมรวมสูงสุด {getAnnualCarryOverCap(editTenureYears, editEmpType)} วัน
                    </span>
                  </div>

                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 bg-violet-50/70 border border-violet-200/70 rounded-xl px-3 py-2 text-xs">
                    <span className="text-slate-700">
                      เกณฑ์มาตรฐาน ({getDefaultLeaveQuotasForEmployment(editEmpType, editTenureYears).trackShortLabel}):{' '}
                      <strong className="font-mono-nums">
                        ป่วย {getDefaultLeaveQuotasForEmployment(editEmpType, editTenureYears).sickQuota} วัน · กิจ{' '}
                        {getDefaultLeaveQuotasForEmployment(editEmpType, editTenureYears).personalQuota} วัน · พักผ่อน 10 วัน
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const d = getDefaultLeaveQuotasForEmployment(editEmpType, editTenureYears);
                        setEditAnnualQuota(d.annualQuota);
                        setEditSickQuota(d.sickQuota);
                        setEditPersonalQuota(d.personalQuota);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-violet-900 font-semibold hover:bg-violet-100 cursor-pointer shrink-0"
                    >
                      ใช้เพดานวันลามาตรฐาน
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      สิทธิพักผ่อนปีนี้ (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editAnnualQuota}
                      onChange={(e) => setEditAnnualQuota(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      พักผ่อนสะสม (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editAnnualCarry}
                      onChange={(e) => setEditAnnualCarry(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      พักผ่อนใช้ไปแล้ว (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editAnnualUsed}
                      onChange={(e) => setEditAnnualUsed(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      เพดานลาป่วย (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editSickQuota}
                      onChange={(e) => setEditSickQuota(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ลาป่วยใช้ไปแล้ว (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={editSickUsed}
                      onChange={(e) => setEditSickUsed(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      เพดานลากิจ (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editPersonalQuota}
                      onChange={(e) => setEditPersonalQuota(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ลากิจใช้ไปแล้ว (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editPersonalUsed}
                      onChange={(e) => setEditPersonalUsed(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingStaff(null)}
                    className="min-h-[42px] px-4 py-2 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingStaff}
                    className="min-h-[42px] px-5 py-2 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    {savingStaff ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Official Government Leave Form Print Modal */}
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

      {/* Bulk CSV Staff Import & Sample Export Modal */}
      {canManageRolesAndQuotas && (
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
            setActionFeedback(summaryText);
          }}
        />
      )}

      {/* Bulk CSV Leave Import & Sample Export Modal */}
      {canManageRolesAndQuotas && (
        <LeaveCsvImportModal
          open={showLeaveCsvImportModal}
          onClose={() => setShowLeaveCsvImportModal(false)}
          actorUser={currentUser}
          existingUsers={allUsers}
          existingRequests={allRequests}
          customHolidays={customHolidays}
          onImportCompleted={(summaryText) => {
            setActionFeedback(summaryText);
          }}
        />
      )}
      {/* Modal: Org Options Manager (ประเภทบุคลากร / สายงาน / ตำแหน่ง) */}
      <AnimatePresence>
        {canManageRolesAndQuotas && showOrgOptionsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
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
                  setActionFeedback('บันทึกประเภทบุคลากร สายงาน และตำแหน่งเรียบร้อยแล้ว');
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
