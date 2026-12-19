import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  Bell,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Info,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Paperclip,
  Printer,
  Save,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { LeavePlannerTools } from './LeavePlannerTools';
import { OfficialLeavePrintModal } from './OfficialLeavePrintModal';
import { PositionSelectField } from './PositionSelectField';
import { PWAInstallButton } from './PWAPromptBanner';
import { StaffAvatar } from './StaffAvatar';
import {
  calculateMixedDaysForEntries,
  DEFAULT_THAI_HOLIDAYS,
} from '../data/thaiHolidays';
import { downloadPersonalScheduleIcs, downloadSingleLeaveIcs, downloadSingleShiftIcs } from '../lib/calendarExport';
import { auth } from '../lib/firebase';
import {
  cancelOwnLeaveRequest,
  cancelOwnShiftSwapRequest,
  changeOwnPassword,
  claimOwnUsername,
  createShiftSwapRequest,
  enumerateDateSpan,
  openAuthenticatedAttachment,
  respondToShiftSwapTarget,
  respondToSubstituteRequest,
  submitLeaveRequest,
  updateOwnContactSettings,
  updateOwnProfileInfo,
  updateOwnProfilePhoto,
  uploadLeaveAttachment,
  uploadProfilePhoto,
} from '../lib/leaveService';
import {
  DAILY_LEAVE_HARD_CAP,
  DAY_PORTION_LABELS,
  DEFAULT_BOOKING_DEADLINES,
  DEFAULT_ORG_OPTIONS_CONFIG,
  evaluateBookingDeadline,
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
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  LEAVE_TYPE_SHORT_CODES,
  MAX_MULTI_BOOKING_DATES,
  normalizeSelectedDates,
  NOTIFICATION_STATUS_LABELS,
  resolveActiveRequestDates,
  resolveDayEntries,
  resolveDayLeaveType,
  resolveDayStatus,
  resolveDepartmentGroupLabel,
  resolveEmploymentTypeLabel,
  resolveRequestDates,
  SCHEMA_LIMITS,
  SHIFT_TYPE_LABELS,
  STATUTORY_LEAVE_TRACKS,
  SUBSTITUTE_STATUS_LABELS,
  SWAP_SUPERVISOR_STATUS_LABELS,
  SWAP_TARGET_STATUS_LABELS,
  type BookingDeadlinesConfig,
  type DailyLeaveCount,
  type DayPortion,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type HolidayItem,
  type LeaveCoverageSlot,
  type LeaveDayDetail,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type ShiftAssignment,
  type ShiftSwapRequest,
  type UserPrivateContact,
  type UserProfile,
} from '../types/anesthesiology';

interface LeaveBookingViewProps {
  profile: UserProfile;
  contact: UserPrivateContact;
  myRequests: LeaveRequest[];
  substituteRequests: LeaveRequest[];
  customHolidays: HolidayItem[];
  dailyLeaveCounts: DailyLeaveCount[];
  teamLeaveSlots: LeaveCoverageSlot[];
  myShifts: ShiftAssignment[];
  myShiftSwaps: ShiftSwapRequest[];
  bookingDeadlines?: BookingDeadlinesConfig;
  orgOptions?: DepartmentOrgOptionsConfig;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function getTodayIso(): string {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
}

function StatusBadgeText({ status }: { status: LeaveStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        {LEAVE_STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <XCircle className="w-4 h-4 shrink-0" />
        {LEAVE_STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <XCircle className="w-4 h-4 shrink-0" />
        {LEAVE_STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
      <Clock className="w-4 h-4 shrink-0" />
      {LEAVE_STATUS_LABELS[status]}
    </span>
  );
}

function QuotaRing({
  remaining,
  total,
  strokeColor,
}: {
  remaining: number;
  total: number;
  strokeColor: string;
}) {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const targetOffset = circumference * (1 - ratio);

  return (
    <svg width="60" height="60" viewBox="0 0 60 60" className="shrink-0 -rotate-90">
      <circle
        cx="30"
        cy="30"
        r={radius}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth="5"
      />
      <motion.circle
        cx="30"
        cy="30"
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: targetOffset }}
        transition={{ duration: 0.65, ease: EASE_OUT }}
      />
    </svg>
  );
}

function formatThaiRequestTime(ms: number): string {
  if (!ms || ms >= Number.MAX_SAFE_INTEGER) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function LeaveBookingView({
  profile,
  contact,
  myRequests,
  substituteRequests,
  customHolidays,
  dailyLeaveCounts,
  teamLeaveSlots,
  myShifts,
  myShiftSwaps,
  bookingDeadlines = DEFAULT_BOOKING_DEADLINES,
  orgOptions = DEFAULT_ORG_OPTIONS_CONFIG,
}: LeaveBookingViewProps) {
  const today = getTodayIso();
  const nowObj = new Date();

  const [leaveType, setLeaveType] = useState<LeaveType>('annual');
  const [dateSelectionMode, setDateSelectionMode] = useState<'multi' | 'range'>('multi');
  const [pickedDates, setPickedDates] = useState<string[]>([today]);
  const [multiDraftDate, setMultiDraftDate] = useState<string>(today);
  const [startDate, setStartDate] = useState<string>(today);
  const [endDate, setEndDate] = useState<string>(today);
  const [selectedInspectorDate, setSelectedInspectorDate] = useState<string>(today);
  const [dayPortion, setDayPortion] = useState<DayPortion>('full');
  const [calYear, setCalYear] = useState<number>(nowObj.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(nowObj.getMonth());
  const [includeWeekends, setIncludeWeekends] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('');
  const [dayOverrides, setDayOverrides] = useState<
    Record<string, { leaveType?: LeaveType; reason?: string }>
  >({});
  const [substituteName, setSubstituteName] = useState<string>('');
  const [contactDuringLeave, setContactDuringLeave] = useState<string>(contact.phone || '');
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [attachmentUrl, setAttachmentUrl] = useState<string>('');
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notifyEmail, setNotifyEmail] = useState<boolean>(contact.emailNotifyEnabled);
  const [notifyLine, setNotifyLine] = useState<boolean>(contact.lineNotifyEnabled);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [bookingSubTab, setBookingSubTab] = useState<
    'booking' | 'requests' | 'shifts' | 'planner' | 'profile'
  >('booking');
  const [showStatutoryRules, setShowStatutoryRules] = useState<boolean>(false);
  const [statutoryRuleTab, setStatutoryRuleTab] = useState<'ministry_staff' | 'civil_servant'>(
    profile.employmentType === 'ministry_staff' ? 'ministry_staff' : 'civil_servant'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | LeaveStatus>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [respondingSubId, setRespondingSubId] = useState<string | null>(null);
  const [printingRequest, setPrintingRequest] = useState<LeaveRequest | null>(null);

  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [photoFeedback, setPhotoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [notifyHealth, setNotifyHealth] = useState<{
    emailConfigured: boolean;
    lineConfigured: boolean;
    lineWebhookReady?: boolean;
    adminNotifyEmailConfigured?: boolean;
  } | null>(null);

  const [editName, setEditName] = useState<string>(profile.displayName);
  const [editPosition, setEditPosition] = useState<string>(profile.position);
  const [editGroup, setEditGroup] = useState<DepartmentGroup>(profile.departmentGroup);
  const [editEmpType, setEditEmpType] = useState<EmploymentType>(profile.employmentType);
  const [editUsername, setEditUsername] = useState<string>(profile.username || '');
  const [editTenureYears, setEditTenureYears] = useState<number>(profile.serviceTenureYears ?? 5);
  const [claimingUsername, setClaimingUsername] = useState<boolean>(false);
  const [editEmail, setEditEmail] = useState<string>(contact.email);
  const [editPhone, setEditPhone] = useState<string>(contact.phone);
  const [editLineId, setEditLineId] = useState<string>(contact.lineUserId);
  const [editEmailEnabled, setEditEmailEnabled] = useState<boolean>(contact.emailNotifyEnabled);
  const [editLineEnabled, setEditLineEnabled] = useState<boolean>(contact.lineNotifyEnabled);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  // Self-service password change state (for username/password accounts)
  const [curPassword, setCurPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [changingPassword, setChangingPassword] = useState<boolean>(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Shift & Swap Board state
  const [swapShiftId, setSwapShiftId] = useState<string>('');
  const [swapTargetName, setSwapTargetName] = useState<string>('');
  const [swapTargetUid, setSwapTargetUid] = useState<string>('');
  const [swapReason, setSwapReason] = useState<string>('');
  const [submittingSwap, setSubmittingSwap] = useState<boolean>(false);
  const [swapMessage, setSwapMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [respondingSwapId, setRespondingSwapId] = useState<string | null>(null);
  const [cancellingSwapId, setCancellingSwapId] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<boolean>(false);

  const isPasswordAuthUser = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );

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
            setNotifyHealth(data.channels);
          }
        }
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    setEditName(profile.displayName);
    setEditPosition(profile.position);
    setEditGroup(profile.departmentGroup);
    setEditEmpType(profile.employmentType);
    setEditUsername(profile.username || '');
    setEditTenureYears(profile.serviceTenureYears ?? 5);
  }, [profile]);

  useEffect(() => {
    setEditEmail(contact.email);
    setEditPhone(contact.phone);
    setEditLineId(contact.lineUserId);
    setEditEmailEnabled(contact.emailNotifyEnabled);
    setEditLineEnabled(contact.lineNotifyEnabled);
    if (!contactDuringLeave && contact.phone) {
      setContactDuringLeave(contact.phone);
    }
  }, [contact]);

  const effectiveSelectedDates = useMemo(() => {
    if (dateSelectionMode === 'multi') {
      return normalizeSelectedDates(pickedDates, MAX_MULTI_BOOKING_DATES);
    }
    return enumerateDateSpan(startDate, endDate, 90);
  }, [dateSelectionMode, pickedDates, startDate, endDate]);

  const effectiveSelectedDateSet = useMemo(
    () => new Set(effectiveSelectedDates),
    [effectiveSelectedDates]
  );

  useEffect(() => {
    if (effectiveSelectedDates.length !== 1 && dayPortion !== 'full') {
      setDayPortion('full');
    }
  }, [effectiveSelectedDates.length, dayPortion]);

  useEffect(() => {
    if (!swapShiftId && myShifts.length > 0) {
      setSwapShiftId(myShifts[0].shiftId);
    }
  }, [myShifts, swapShiftId]);

  const totalAnnualAllowance = (profile.annualQuota || 0) + (profile.annualCarryOver || 0);
  const remainingAnnual = Math.max(0, totalAnnualAllowance - (profile.annualUsed || 0));
  const remainingSick = Math.max(0, (profile.sickQuota || 0) - (profile.sickUsed || 0));
  const remainingPersonal = Math.max(0, (profile.personalQuota || 0) - (profile.personalUsed || 0));

  const mergedHolidays = useMemo(
    () => [...DEFAULT_THAI_HOLIDAYS, ...customHolidays],
    [customHolidays]
  );

  const resolvedDayEntries = useMemo<LeaveDayDetail[]>(
    () =>
      effectiveSelectedDates.map((date) => {
        const ov = dayOverrides[date];
        return {
          date,
          leaveType: ov?.leaveType || leaveType,
          reason: ov?.reason !== undefined ? ov.reason : reason,
        };
      }),
    [effectiveSelectedDates, dayOverrides, leaveType, reason]
  );

  const hasPerDayCustomization = useMemo(
    () =>
      Object.values(dayOverrides).some(
        (ov) => ov.leaveType !== undefined || ov.reason !== undefined
      ),
    [dayOverrides]
  );

  const hasMixedSelectedTypes = useMemo(
    () => new Set(resolvedDayEntries.map((d) => d.leaveType)).size > 1,
    [resolvedDayEntries]
  );

  const isSingleDay = effectiveSelectedDates.length === 1;
  const effectivePortion: DayPortion = isSingleDay ? dayPortion : 'full';
  const primaryDayType = resolvedDayEntries[0]?.leaveType || leaveType;
  const isScheduleRequest =
    resolvedDayEntries.length > 0
      ? resolvedDayEntries.every(
          (d) => LEAVE_TYPE_SHORT_CODES[d.leaveType]?.isScheduleRequest ?? false
        )
      : LEAVE_TYPE_SHORT_CODES[leaveType]?.isScheduleRequest ?? false;

  const daysBreakdown = useMemo(
    () =>
      calculateMixedDaysForEntries(
        resolvedDayEntries,
        mergedHolidays,
        includeWeekends,
        effectivePortion
      ),
    [resolvedDayEntries, mergedHolidays, includeWeekends, effectivePortion]
  );

  const computedDays = daysBreakdown.workingDays;

  const exceededQuotaMessages = useMemo(() => {
    const msgs: string[] = [];
    const annualReq = daysBreakdown.byType.annual || 0;
    const sickReq = daysBreakdown.byType.sick || 0;
    const personalReq = daysBreakdown.byType.personal || 0;
    if (annualReq > remainingAnnual) {
      msgs.push(`ลาพักผ่อน (V) ขอ ${annualReq} วัน เกินคงเหลือ ${remainingAnnual} วัน`);
    }
    if (sickReq > remainingSick) {
      msgs.push(`ลาป่วย (ป) ขอ ${sickReq} วัน เกินคงเหลือ ${remainingSick} วัน`);
    }
    if (personalReq > remainingPersonal) {
      msgs.push(`ลากิจ (B) ขอ ${personalReq} วัน เกินคงเหลือ ${remainingPersonal} วัน`);
    }
    return msgs;
  }, [daysBreakdown.byType, remainingAnnual, remainingSick, remainingPersonal]);

  const exceedsBalance = exceededQuotaMessages.length > 0;
  const ownQuotaDefaults = useMemo(
    () => getDefaultLeaveQuotasForEmployment(profile.employmentType, profile.serviceTenureYears),
    [profile.employmentType, profile.serviceTenureYears]
  );

  const selectedStatutoryGuidance = useMemo(() => {
    const activeTypes = Array.from(
      new Set(
        resolvedDayEntries.length > 0 ? resolvedDayEntries.map((d) => d.leaveType) : [leaveType]
      )
    );
    const notes: string[] = [];
    if (activeTypes.includes('sick')) {
      const sickDays = daysBreakdown.byType.sick || (leaveType === 'sick' ? computedDays : 0);
      notes.push(ownQuotaDefaults.sickRuleNote);
      if (sickDays >= 3) {
        notes.push('หมายเหตุ: ลาป่วยตั้งแต่ 3 วันทำการขึ้นไป กรุณาแนบใบรับรองแพทย์ประกอบการพิจารณา');
      }
    }
    if (activeTypes.includes('personal')) {
      notes.push(ownQuotaDefaults.personalRuleNote);
    }
    if (activeTypes.includes('annual')) {
      notes.push(ownQuotaDefaults.annualEligibilityNote);
    }
    if (activeTypes.includes('maternity')) {
      notes.push(ownQuotaDefaults.maternityRuleNote);
    }
    if (activeTypes.includes('paternity')) {
      notes.push(ownQuotaDefaults.paternityRuleNote);
    }
    if (activeTypes.includes('ordination')) {
      notes.push(ownQuotaDefaults.ordinationRuleNote);
    }
    if (activeTypes.includes('training')) {
      notes.push(ownQuotaDefaults.trainingRuleNote);
    }
    if (
      activeTypes.includes('military') ||
      activeTypes.includes('spouse_follow') ||
      activeTypes.includes('rehab')
    ) {
      notes.push(ownQuotaDefaults.specialRuleNote);
    }
    return notes;
  }, [resolvedDayEntries, leaveType, daysBreakdown.byType, computedDays, ownQuotaDefaults]);

  const nextMonthTarget = useMemo(() => {
    const nextDate = new Date(nowObj.getFullYear(), nowObj.getMonth() + 1, 1);
    const yyyy = nextDate.getFullYear();
    const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
    const yyyyMm = `${yyyy}-${mm}`;
    return {
      yyyyMm,
      firstIso: `${yyyyMm}-01`,
      year: yyyy,
      monthIndex: nextDate.getMonth(),
      thaiLabel: formatThaiMonthYear(yyyyMm, true),
      status: getMonthDeadlineStatus(yyyyMm, bookingDeadlines, new Date()),
    };
  }, [bookingDeadlines]);

  const deadlineEvaluation = useMemo(() => {
    const fallbackMonth = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-01`;
    const evalPairs =
      resolvedDayEntries.length > 0
        ? resolvedDayEntries.map((d) => ({ date: d.date, leaveType: d.leaveType }))
        : [{ date: fallbackMonth, leaveType }];
    const evals = evalPairs.map((item) =>
      evaluateBookingDeadline(item.date, item.leaveType, bookingDeadlines, new Date())
    );
    const blocked = evals.find((ev) => !ev.allowed) || null;
    const primary = evals[0];
    return {
      allowed: !blocked,
      blockedReason: blocked?.reasonIfBlocked || '',
      primary,
    };
  }, [resolvedDayEntries, calYear, calMonth, leaveType, bookingDeadlines]);

  const dailyCountMap = useMemo(() => {
    const map = new Map<string, number>();
    dailyLeaveCounts.forEach((d) => map.set(d.date, d.count));
    return map;
  }, [dailyLeaveCounts]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    mergedHolidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [mergedHolidays]);

  const blockedDatesInSelection = useMemo(
    () => effectiveSelectedDates.filter((d) => (dailyCountMap.get(d) || 0) >= DAILY_LEAVE_HARD_CAP),
    [effectiveSelectedDates, dailyCountMap]
  );

  const colleaguesByDate = useMemo(() => {
    type ColleagueSlotEntry = {
      requestId: string;
      applicantName: string;
      departmentGroup: DepartmentGroup;
      leaveType?: LeaveType;
      dayPortion?: DayPortion;
      status: LeaveStatus;
      createdAtMs: number;
    };

    const myReqById = new Map(myRequests.map((r) => [r.requestId, r]));
    const map = new Map<string, ColleagueSlotEntry[]>();

    const upsertEntry = (iso: string, entry: ColleagueSlotEntry) => {
      const existing = map.get(iso) || [];
      const foundIdx = existing.findIndex((x) => x.requestId === entry.requestId);
      if (foundIdx >= 0) {
        const cur = existing[foundIdx];
        const merged: ColleagueSlotEntry = {
          ...cur,
          leaveType: cur.leaveType || entry.leaveType,
          createdAtMs: Math.min(cur.createdAtMs, entry.createdAtMs),
        };
        const next = [...existing];
        next[foundIdx] = merged;
        map.set(iso, next);
        return;
      }
      map.set(iso, [...existing, entry]);
    };

    teamLeaveSlots.forEach((slot) => {
      if (slot.status !== 'pending' && slot.status !== 'approved') return;
      const myReq = myReqById.get(slot.requestId);
      const resolvedName =
        slot.applicantName?.trim() ||
        (slot.createdByUid === profile.uid ? profile.displayName : 'บุคลากรในระบบ');
      const createdAtMs =
        slot.createdAt?.toMillis?.() ??
        myReq?.createdAt?.toMillis?.() ??
        slot.updatedAt?.toMillis?.() ??
        Number.MAX_SAFE_INTEGER;
      const span = resolveActiveRequestDates(slot, 90);
      span.forEach((iso) => {
        upsertEntry(iso, {
          requestId: slot.requestId,
          applicantName: resolvedName,
          departmentGroup: slot.departmentGroup,
          leaveType:
            (slot.dayLeaveTypes ? resolveDayLeaveType(slot, iso) : undefined) ||
            (myReq ? resolveDayLeaveType(myReq, iso) : undefined) ||
            slot.leaveType,
          dayPortion: slot.dayPortion,
          status: slot.status,
          createdAtMs,
        });
      });
    });

    myRequests.forEach((req) => {
      if (req.status !== 'pending' && req.status !== 'approved') return;
      const createdAtMs =
        req.createdAt?.toMillis?.() ??
        req.updatedAt?.toMillis?.() ??
        Number.MAX_SAFE_INTEGER;
      const span = resolveActiveRequestDates(req, 90);
      span.forEach((iso) => {
        upsertEntry(iso, {
          requestId: req.requestId,
          applicantName: req.applicantName || profile.displayName,
          departmentGroup: req.departmentGroup,
          leaveType: resolveDayLeaveType(req, iso),
          dayPortion: req.dayPortion,
          status: req.status,
          createdAtMs,
        });
      });
    });

    // Chronological first-come-first-served ordering per day
    map.forEach((entries, iso) => {
      entries.sort((a, b) => {
        if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
        return a.requestId.localeCompare(b.requestId);
      });
      map.set(iso, entries);
    });

    return map;
  }, [teamLeaveSlots, myRequests, profile.uid, profile.displayName]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const mm = String(calMonth + 1).padStart(2, '0');
    const cells: Array<{
      day: number | null;
      iso: string;
      count: number;
      isFull: boolean;
      holidayName?: string;
      colleagues: Array<{
        requestId: string;
        applicantName: string;
        departmentGroup: DepartmentGroup;
        leaveType?: LeaveType;
        dayPortion?: DayPortion;
        status: LeaveStatus;
        createdAtMs: number;
      }>;
    }> = [];
    for (let i = 0; i < firstDay; i += 1) {
      cells.push({ day: null, iso: `pad-${i}`, count: 0, isFull: false, colleagues: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dd = String(d).padStart(2, '0');
      const iso = `${calYear}-${mm}-${dd}`;
      const colleagues = colleaguesByDate.get(iso) || [];
      const count = Math.max(dailyCountMap.get(iso) || 0, colleagues.length);
      cells.push({
        day: d,
        iso,
        count,
        isFull: count >= DAILY_LEAVE_HARD_CAP,
        holidayName: holidayMap.get(iso),
        colleagues,
      });
    }
    return cells;
  }, [calYear, calMonth, dailyCountMap, holidayMap, colleaguesByDate]);

  const inspectorColleagues = useMemo(
    () => colleaguesByDate.get(selectedInspectorDate) || [],
    [colleaguesByDate, selectedInspectorDate]
  );

  const conflictingShiftsInSelection = useMemo(
    () => myShifts.filter((s) => effectiveSelectedDateSet.has(s.date)),
    [myShifts, effectiveSelectedDateSet]
  );

  const incomingPendingSwaps = useMemo(
    () =>
      myShiftSwaps.filter(
        (s) =>
          s.targetUid === profile.uid &&
          s.targetStatus === 'pending' &&
          s.supervisorStatus === 'pending'
      ),
    [myShiftSwaps, profile.uid]
  );

  const myRequestedSwaps = useMemo(
    () => myShiftSwaps.filter((s) => s.requesterUid === profile.uid),
    [myShiftSwaps, profile.uid]
  );

  const pendingSubstituteInbox = useMemo(
    () =>
      substituteRequests.filter(
        (r) => r.status === 'pending' && r.substituteStatus === 'pending_acceptance'
      ),
    [substituteRequests]
  );

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return myRequests;
    return myRequests.filter((r) => r.status === statusFilter);
  }, [myRequests, statusFilter]);

  const pendingCount = useMemo(
    () => myRequests.filter((r) => r.status === 'pending').length,
    [myRequests]
  );
  const approvedCount = useMemo(
    () => myRequests.filter((r) => r.status === 'approved').length,
    [myRequests]
  );

  async function handleProfilePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFeedback(null);
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const hasImageExt = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!allowedTypes.includes(file.type.toLowerCase()) && !hasImageExt) {
      setPhotoFeedback({
        type: 'err',
        text: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setPhotoFeedback({
        type: 'err',
        text: 'ขนาดไฟล์รูปภาพต้นฉบับต้องไม่เกิน 20 MB',
      });
      e.target.value = '';
      return;
    }
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadProfilePhoto(file);
      await updateOwnProfilePhoto(profile.uid, uploadedUrl);
      setPhotoFeedback({
        type: 'ok',
        text: 'อัปโหลดและอัปเดตรูปโปรไฟล์เรียบร้อยแล้ว',
      });
    } catch (err) {
      setPhotoFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปโปรไฟล์ได้',
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingFile(true);
    try {
      const uploaded = await uploadLeaveAttachment(file);
      setAttachmentName(uploaded.name);
      setAttachmentUrl(uploaded.url);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดไฟล์แนบได้'
      );
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  function handleTogglePickedDate(iso: string) {
    setPickedDates((prev) => {
      const exists = prev.includes(iso);
      const next = exists
        ? prev.filter((d) => d !== iso)
        : normalizeSelectedDates([...prev, iso], MAX_MULTI_BOOKING_DATES);
      if (next.length > 0) {
        setStartDate(next[0]);
        setEndDate(next[next.length - 1]);
      }
      return next;
    });
  }

  function handleAddPickedDate(iso: string) {
    if (!SCHEMA_LIMITS.DATE_PATTERN.test(iso)) return;
    setPickedDates((prev) => {
      if (prev.includes(iso)) return prev;
      const next = normalizeSelectedDates([...prev, iso], MAX_MULTI_BOOKING_DATES);
      if (next.length > 0) {
        setStartDate(next[0]);
        setEndDate(next[next.length - 1]);
      }
      return next;
    });
    setSelectedInspectorDate(iso);
    const parsed = new Date(`${iso}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      setCalYear(parsed.getFullYear());
      setCalMonth(parsed.getMonth());
    }
  }

  function handleSwitchDateMode(nextMode: 'multi' | 'range') {
    if (nextMode === dateSelectionMode) return;
    if (nextMode === 'multi') {
      const fromRange = enumerateDateSpan(startDate, endDate, MAX_MULTI_BOOKING_DATES);
      setPickedDates(fromRange.length > 0 ? fromRange : [today]);
      setMultiDraftDate(startDate || today);
    } else {
      const sorted = normalizeSelectedDates(pickedDates, MAX_MULTI_BOOKING_DATES);
      const first = sorted[0] || today;
      const last = sorted[sorted.length - 1] || first;
      setStartDate(first);
      setEndDate(last);
    }
    setDateSelectionMode(nextMode);
  }

  function handleJumpToNextMonth() {
    setStartDate(nextMonthTarget.firstIso);
    setEndDate(nextMonthTarget.firstIso);
    setPickedDates([nextMonthTarget.firstIso]);
    setMultiDraftDate(nextMonthTarget.firstIso);
    setSelectedInspectorDate(nextMonthTarget.firstIso);
    setCalYear(nextMonthTarget.year);
    setCalMonth(nextMonthTarget.monthIndex);
  }

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitMessage(null);

    if (effectiveSelectedDates.length === 0) {
      setSubmitMessage({
        type: 'err',
        text: 'กรุณาเลือกวันที่ที่ต้องการขอลา / ขอหยุดอย่างน้อย 1 วัน',
      });
      return;
    }

    if (computedDays <= 0) {
      setSubmitMessage({
        type: 'err',
        text: isScheduleRequest
          ? 'กรุณาเลือกวันที่ที่ต้องการขอหยุด / ขอเข้าเวรอย่างน้อย 1 วัน'
          : 'วันที่ที่เลือกตรงกับวันหยุดราชการ/วันหยุดสุดสัปดาห์ทั้งหมด กรุณาเลือกวันทำการอย่างน้อย 1 วัน หรือเลือก "นับรวมวันหยุด"',
      });
      return;
    }
    if (!deadlineEvaluation.allowed) {
      setSubmitMessage({
        type: 'err',
        text: deadlineEvaluation.blockedReason,
      });
      return;
    }
    const missingReasonDay = resolvedDayEntries.find((d) => !d.reason.trim());
    if (missingReasonDay) {
      setSubmitMessage({
        type: 'err',
        text: `กรุณาระบุเหตุผล/วัตถุประสงค์สำหรับวันที่ ${formatThaiShortDate(missingReasonDay.date)} หรือกรอกเหตุผลหลัก`,
      });
      return;
    }

    if (blockedDatesInSelection.length > 0) {
      setSubmitMessage({
        type: 'err',
        text: `ไม่สามารถจองได้ เนื่องจากวันที่ ${blockedDatesInSelection.join(', ')} มีผู้จองวันลาครบ ${DAILY_LEAVE_HARD_CAP} คนแล้ว`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const normalizedDetails: LeaveDayDetail[] | undefined =
        hasPerDayCustomization || hasMixedSelectedTypes
          ? resolvedDayEntries.map((d) => ({
              date: d.date,
              leaveType: d.leaveType,
              reason: d.reason.trim(),
            }))
          : undefined;

      await submitLeaveRequest({
        profile,
        leaveType: primaryDayType,
        startDate: effectiveSelectedDates[0],
        endDate: effectiveSelectedDates[effectiveSelectedDates.length - 1],
        selectedDates: effectiveSelectedDates,
        dayDetails: normalizedDetails,
        totalDays: computedDays,
        dayPortion: effectivePortion,
        reason:
          reason.trim() ||
          resolvedDayEntries.map((d) => `${formatThaiShortDate(d.date)}: ${d.reason.trim()}`).join(' | '),
        substituteUid: '',
        substituteName: substituteName.trim(),
        contactDuringLeave,
        attachmentName,
        attachmentUrl,
        notifyEmail,
        notifyLine,
        bookingDeadlines,
      });
      setReason('');
      setDayOverrides({});
      setDayPortion('full');
      setSubstituteName('');
      setAttachmentName('');
      setAttachmentUrl('');
      setSubmitMessage({
        type: 'ok',
        text: `ส่งคำขอเรียบร้อยแล้ว (${effectiveSelectedDates.length} วัน) ระบบจัดเรียงลำดับคิวตามเวลาที่ยื่นและแจ้งหัวหน้างานแบบเรียลไทม์`,
      });
    } catch (err) {
      setSubmitMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRequest(requestId: string) {
    setCancellingId(requestId);
    try {
      await cancelOwnLeaveRequest(requestId);
    } finally {
      setCancellingId(null);
    }
  }

  async function handleRespondSubstitute(requestId: string, decision: 'accepted' | 'declined') {
    setRespondingSubId(requestId);
    try {
      await respondToSubstituteRequest(requestId, decision);
    } finally {
      setRespondingSubId(null);
    }
  }

  async function handleCreateSwapRequest(e: React.FormEvent) {
    e.preventDefault();
    setSwapMessage(null);
    const shift = myShifts.find((s) => s.shiftId === swapShiftId);
    if (!shift) {
      setSwapMessage({ type: 'err', text: 'กรุณาเลือกเวรที่ต้องการขอสลับ' });
      return;
    }
    if (!swapTargetName.trim()) {
      setSwapMessage({ type: 'err', text: 'กรุณาระบุชื่อเพื่อนร่วมงานที่ต้องการแลกเวรด้วย' });
      return;
    }
    setSubmittingSwap(true);
    try {
      await createShiftSwapRequest({
        shift,
        requester: profile,
        targetUid: swapTargetUid.trim(),
        targetName: swapTargetName.trim(),
        reason: swapReason.trim() || 'ขอแลกเวรปฏิบัติงาน',
      });
      setSwapTargetName('');
      setSwapTargetUid('');
      setSwapReason('');
      setSwapMessage({
        type: 'ok',
        text: 'ส่งคำขอสลับเวรเรียบร้อยแล้ว รอการยืนยันจากเพื่อนร่วมงานและหัวหน้างาน',
      });
    } catch (err) {
      setSwapMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอสลับเวรได้',
      });
    } finally {
      setSubmittingSwap(false);
    }
  }

  async function handleRespondSwap(swapId: string, decision: 'accepted' | 'declined') {
    setRespondingSwapId(swapId);
    try {
      await respondToShiftSwapTarget(swapId, decision);
    } finally {
      setRespondingSwapId(null);
    }
  }

  async function handleCancelSwap(swapId: string) {
    setCancellingSwapId(swapId);
    try {
      await cancelOwnShiftSwapRequest(swapId);
    } finally {
      setCancellingSwapId(null);
    }
  }

  async function handleClaimUsername() {
    if (!editUsername.trim()) return;
    setClaimingUsername(true);
    setSettingsFeedback(null);
    try {
      const clean = await claimOwnUsername(profile, editUsername);
      setEditUsername(clean);
      setSettingsFeedback(`ผูกชื่อผู้ใช้งาน @${clean} เรียบร้อยแล้ว`);
    } catch (err) {
      setSettingsFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถผูกชื่อผู้ใช้งานได้'
      );
    } finally {
      setClaimingUsername(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsFeedback(null);
    try {
      await updateOwnProfileInfo(profile.uid, {
        displayName: editName,
        position: editPosition,
        departmentGroup: editGroup,
        employmentType: editEmpType,
        serviceTenureYears: editTenureYears,
        username: profile.username,
      });
      await updateOwnContactSettings(profile.uid, {
        email: editEmail,
        phone: editPhone,
        lineUserId: editLineId,
        emailNotifyEnabled: editEmailEnabled,
        lineNotifyEnabled: editLineEnabled,
      });
      setSettingsFeedback('บันทึกข้อมูลส่วนตัว อายุราชการ และช่องทางแจ้งเตือน Email / LINE สำเร็จ');
    } catch (err) {
      setSettingsFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้'
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'err', text: 'รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน' });
      return;
    }
    setChangingPassword(true);
    try {
      await changeOwnPassword(curPassword, newPassword);
      setCurPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        type: 'ok',
        text: 'เปลี่ยนรหัสผ่านสำเร็จแล้ว สามารถใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งถัดไปได้ทันที',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้',
      });
    } finally {
      setChangingPassword(false);
    }
  }

  function handleExportMyCsv() {
    const header = ['รหัสคำขอ', 'ประเภทการลา', 'รายละเอียดรายวัน', 'ช่วงเวลา', 'วันเริ่มต้น', 'วันสิ้นสุด', 'วันที่เลือกทั้งหมด', 'จำนวนวัน', 'สถานะ', 'เหตุผล', 'ผู้ปฏิบัติงานแทน', 'ผู้พิจารณา'];
    const rows = myRequests.map((r) => {
      const entries = resolveDayEntries(r);
      const perDayText =
        hasMixedLeaveTypes(r) || hasMixedDayReasons(r)
          ? entries
              .map(
                (d) =>
                  `${d.date} [${LEAVE_TYPE_SHORT_CODES[d.leaveType].code}] ${d.reason}`
              )
              .join(' | ')
          : '-';
      return [
        r.requestId,
        formatRequestLeaveTypeSummary(r),
        perDayText,
        DAY_PORTION_LABELS[r.dayPortion || 'full'],
        r.startDate,
        r.endDate,
        resolveRequestDates(r).join(', '),
        String(r.totalDays),
        LEAVE_STATUS_LABELS[r.status],
        r.reason,
        r.substituteName || '-',
        r.reviewedByName || '-',
      ];
    });
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-leave-history-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const quickLeaveOptions: Array<{
    type: LeaveType;
    code: string;
    label: string;
    sub: string;
  }> = [
    { type: 'off_day', code: 'F', label: 'หยุด', sub: 'ขอหยุดประจำเดือน' },
    { type: 'annual', code: 'V', label: 'ลาพักผ่อน', sub: `เหลือ ${remainingAnnual} วัน` },
    { type: 'personal', code: 'B', label: 'ลากิจ', sub: `เหลือ ${remainingPersonal} วัน` },
    { type: 'single_morning', code: 'N', label: 'เวรเช้าเดียว', sub: '08.00–16.00 น.' },
    { type: 'night_shift', code: 'ด', label: 'เวร 00.00–08.00', sub: 'เวรเวลา 00.00–08.00 น.' },
    { type: 'sick', code: 'ป', label: 'ลาป่วย', sub: `เหลือ ${remainingSick} วัน` },
  ];

  const bookingSubTabs = [
    {
      id: 'booking' as const,
      label: 'จองวันลา & ปฏิทิน',
      icon: CalendarPlus,
      badge: 0,
    },
    {
      id: 'requests' as const,
      label: 'คำขอของฉัน',
      icon: FileText,
      badge: pendingSubstituteInbox.length + pendingCount,
    },
    {
      id: 'shifts' as const,
      label: 'เวร OR & สลับเวร',
      icon: ArrowLeftRight,
      badge: incomingPendingSwaps.length,
    },
    {
      id: 'planner' as const,
      label: 'วางแผนหยุดยาว',
      icon: Sparkles,
      badge: 0,
    },
    {
      id: 'profile' as const,
      label: 'โปรไฟล์ & แจ้งเตือน',
      icon: UserCog,
      badge: !contact.lineUserId || !profile.photoUrl ? 1 : 0,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Soft Obsidian Command Banner with Personal Photo Avatar */}
      <section className="surface-obsidian-soft purple-sparkle-sheen text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setBookingSubTab('profile')}
            className="relative group self-start sm:self-center shrink-0 cursor-pointer"
            title="แก้ไขรูปโปรไฟล์และการแจ้งเตือน"
          >
            <StaffAvatar photoUrl={profile.photoUrl} name={profile.displayName} size="xl" />
            <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white text-violet-950 border border-violet-200 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Camera className="w-3.5 h-3.5" />
            </span>
          </button>

          <div className="space-y-1.5 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-200">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              พอร์ทัลส่วนตัว · แสดงเฉพาะข้อมูลวันลาและตารางเวรของคุณ
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white truncate">
              สวัสดีคุณ {profile.displayName}
            </h1>
            <p className="text-sm text-purple-100/85">
              {profile.position} · {resolveDepartmentGroupLabel(profile.departmentGroup, orgOptions)} ·{' '}
              {resolveEmploymentTypeLabel(profile.employmentType, orgOptions)}
              {profile.username ? ` · @${profile.username}` : ''}
            </p>
            <div className="pt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-purple-200/80">
              <span>รหัสแลกเวร:</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(profile.uid);
                  setCopiedUid(true);
                  setTimeout(() => setCopiedUid(false), 2000);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-950/75 hover:bg-purple-900 border border-purple-700/60 rounded-md text-purple-200 font-mono-nums cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedUid ? 'คัดลอกแล้ว' : profile.uid}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3.5 shrink-0">
          <div className="flex items-center gap-4 px-4 py-2.5 bg-purple-950/65 border border-purple-700/50 rounded-2xl text-xs">
            <button
              type="button"
              onClick={() => setBookingSubTab('requests')}
              className="text-left cursor-pointer hover:opacity-90"
            >
              <span className="block text-purple-200/75">รออนุมัติ</span>
              <span className="text-lg font-bold text-amber-300 font-mono-nums">
                <AnimatedNumber value={pendingCount} />
              </span>
            </button>
            <div className="h-7 w-px bg-purple-700/50" />
            <button
              type="button"
              onClick={() => setBookingSubTab('requests')}
              className="text-left cursor-pointer hover:opacity-90"
            >
              <span className="block text-purple-200/75">อนุมัติแล้ว</span>
              <span className="text-lg font-bold text-purple-200 font-mono-nums">
                <AnimatedNumber value={approvedCount} />
              </span>
            </button>
          </div>

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() =>
              setBookingSubTab(bookingSubTab === 'profile' ? 'booking' : 'profile')
            }
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-white text-violet-950 text-xs sm:text-sm font-semibold rounded-xl hover:bg-violet-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserCog className="w-4 h-4 text-violet-900" />
            {bookingSubTab === 'profile' ? 'กลับไปจองวันลา' : 'โปรไฟล์ & LINE / Email'}
          </motion.button>
        </div>
      </section>

      {/* Clean 5-Tab Workspace Navigation */}
      <nav aria-label="เมนูพอร์ทัลการลาของฉัน" className="surface-soft rounded-2xl p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {bookingSubTabs.map((tab) => {
            const Icon = tab.icon;
            const active = bookingSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBookingSubTab(tab.id)}
                className={`relative flex-1 min-w-[140px] min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                  active ? 'text-violet-950 font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="bookingSubTabPill"
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="absolute inset-0 bg-violet-50 border border-violet-200/80 rounded-xl shadow-2xs"
                  />
                )}
                <Icon className={`w-4 h-4 relative z-10 ${active ? 'text-violet-900' : 'text-slate-500'}`} />
                <span className="relative z-10">{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold font-mono-nums ${
                      tab.id === 'profile'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-violet-900 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Urgent Action Alert Strip (Visible from any non-target tab) */}
      {(pendingSubstituteInbox.length > 0 || incomingPendingSwaps.length > 0) &&
        bookingSubTab === 'booking' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingSubstituteInbox.length > 0 && (
              <button
                type="button"
                onClick={() => setBookingSubTab('requests')}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-left hover:bg-amber-100/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 text-xs text-amber-950">
                  <UserCheck className="w-4 h-4 text-amber-800 shrink-0" />
                  <span>
                    มีคำขอรับรองการปฏิบัติงานแทนรอคุณยืนยัน{' '}
                    <strong className="font-mono-nums">{pendingSubstituteInbox.length}</strong> รายการ
                  </span>
                </div>
                <span className="text-xs font-bold text-amber-900 shrink-0">ดูรายการ →</span>
              </button>
            )}
            {incomingPendingSwaps.length > 0 && (
              <button
                type="button"
                onClick={() => setBookingSubTab('shifts')}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-violet-50 border border-violet-200 text-left hover:bg-violet-100/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 text-xs text-violet-950">
                  <ArrowLeftRight className="w-4 h-4 text-violet-800 shrink-0" />
                  <span>
                    มีเพื่อนร่วมงานขอสลับเวร OR กับคุณ{' '}
                    <strong className="font-mono-nums">{incomingPendingSwaps.length}</strong> รายการ
                  </span>
                </div>
                <span className="text-xs font-bold text-violet-900 shrink-0">ตอบรับเวร →</span>
              </button>
            )}
          </div>
        )}

      <AnimatePresence mode="wait">
        {/* TAB 1: LEAVE BOOKING & LIVE CALENDAR */}
        {bookingSubTab === 'booking' && (
          <motion.div
            key="tab-booking"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="space-y-6"
          >
            {/* Compact Quota Summary Row */}
            <section aria-label="ยอดวันลาคงเหลือของคุณ" className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="surface-soft rounded-3xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 mb-0.5">ลาพักผ่อนประจำปี (V)</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold text-violet-900 font-mono-nums">
                        <AnimatedNumber value={remainingAnnual} />
                      </span>
                      <span className="text-xs text-slate-600">วันคงเหลือ</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                      สิทธิ {profile.annualQuota} + สะสม {profile.annualCarryOver} · ใช้ไป {profile.annualUsed} วัน
                    </p>
                  </div>
                  <QuotaRing
                    remaining={remainingAnnual}
                    total={totalAnnualAllowance}
                    strokeColor="#6d28d9"
                  />
                </div>

                <div className="surface-soft rounded-3xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 mb-0.5">ลาป่วย (ป)</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold text-slate-900 font-mono-nums">
                        <AnimatedNumber value={remainingSick} />
                      </span>
                      <span className="text-xs text-slate-600">วันคงเหลือ</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                      เพดาน {profile.sickQuota} วัน · ใช้ไป {profile.sickUsed} วัน
                    </p>
                  </div>
                  <QuotaRing
                    remaining={remainingSick}
                    total={profile.sickQuota}
                    strokeColor="#334155"
                  />
                </div>

                <div className="surface-soft rounded-3xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 mb-0.5">ลากิจส่วนตัว (B)</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold text-slate-900 font-mono-nums">
                        <AnimatedNumber value={remainingPersonal} />
                      </span>
                      <span className="text-xs text-slate-600">วันคงเหลือ</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                      เพดาน {profile.personalQuota} วัน · ใช้ไป {profile.personalUsed} วัน
                    </p>
                  </div>
                  <QuotaRing
                    remaining={remainingPersonal}
                    total={profile.personalQuota}
                    strokeColor="#475569"
                  />
                </div>
              </div>

              <div className="surface-soft rounded-2xl px-4 py-3 space-y-3 text-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-700">
                    <Award className="w-4 h-4 text-violet-800 shrink-0" />
                    <span>
                      <strong>
                        สิทธิพักผ่อนสะสม ({ownQuotaDefaults.trackShortLabel}
                        {profile.employmentType === 'civil_servant'
                          ? ` · อายุราชการ ${profile.serviceTenureYears ?? 5} ปี`
                          : ''}
                        ):
                      </strong>{' '}
                      สะสมรวมปีปัจจุบันสูงสุด{' '}
                      <strong className="text-violet-900 font-mono-nums">
                        {getAnnualCarryOverCap(profile.serviceTenureYears, profile.employmentType)}
                      </strong>{' '}
                      วันทำการ
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600 tabular-nums">
                    <span>
                      อบรม/ศึกษา: <strong className="text-slate-900 font-mono-nums">{profile.trainingUsed || 0}</strong> วัน
                    </span>
                    <span>
                      คลอดบุตร: <strong className="text-slate-900 font-mono-nums">{profile.maternityUsed || 0}</strong>/90 วัน
                    </span>
                    <span>
                      อุปสมบท/ฮัจญ์: <strong className="text-slate-900 font-mono-nums">{profile.ordinationUsed || 0}</strong>/120 วัน
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowStatutoryRules((prev) => !prev)}
                      className="text-violet-900 font-semibold hover:underline cursor-pointer"
                    >
                      {showStatutoryRules
                        ? 'ซ่อนตารางเกณฑ์วันลา'
                        : 'ดูเกณฑ์วันลาตามระเบียบ (พกส. / ข้าราชการ)'}
                    </button>
                  </div>
                </div>

                {showStatutoryRules && (
                  <div className="pt-3 border-t border-slate-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800">
                        เกณฑ์สิทธิวันลาประจำปีตามประเภทบุคลากร
                      </p>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200/80">
                        {(['ministry_staff', 'civil_servant'] as const).map((trackKey) => (
                          <button
                            key={trackKey}
                            type="button"
                            onClick={() => setStatutoryRuleTab(trackKey)}
                            className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              statutoryRuleTab === trackKey
                                ? 'bg-violet-900 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {STATUTORY_LEAVE_TRACKS[trackKey].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3 font-medium">ประเภทการลา</th>
                            <th className="py-2 px-3 font-medium">จำนวนวันสูงสุด / สิทธิหลัก</th>
                            <th className="py-2 pl-3 font-medium">เงื่อนไขเพิ่มเติม</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {STATUTORY_LEAVE_TRACKS[statutoryRuleTab].rules.map((rule) => (
                            <tr key={rule.title} className="hover:bg-violet-50/40">
                              <td className="py-2 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                                {rule.title}
                              </td>
                              <td className="py-2 px-3 font-semibold text-violet-900 tabular-nums whitespace-nowrap">
                                {rule.allowance}
                              </td>
                              <td className="py-2 pl-3 text-slate-600">{rule.detail}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Side-by-Side Split: Booking Form (Left) + Team Calendar & Queue Inspector (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Easy Leave Booking Form */}
              <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8">
                <div className="flex items-center gap-2.5 mb-1.5">
                  <CalendarPlus className="w-5 h-5 text-violet-900" />
                  <h2 className="text-lg font-bold text-slate-900">ยื่นคำขอลา / ขอหยุด / ขอเข้าเวร</h2>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  เลือกได้หลายวันแบบไม่ติดกัน กำหนดประเภทแยกวันได้ และตรวจสอบวันหมดเขตให้อัตโนมัติ
                </p>

                {/* Monthly Cutoff Deadline Status Banner */}
                <div
                  className={`mb-5 rounded-2xl border p-3.5 text-xs space-y-2 ${
                    !deadlineEvaluation.allowed
                      ? 'bg-red-50/90 border-red-200 text-red-900'
                      : deadlineEvaluation.primary.isExempt
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-violet-50/80 border-violet-200 text-violet-950'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        {!deadlineEvaluation.allowed
                          ? 'เกินกำหนดเวลาขอลาหยุดสำหรับเดือนนี้'
                          : deadlineEvaluation.primary.isExempt
                          ? 'ประเภทการลานี้ได้รับยกเว้นวันหมดเขต (ยื่นได้ทันที)'
                          : 'กำหนดปิดรับคำขอล่วงหน้า'}
                      </p>
                      <p className="leading-relaxed">
                        {!deadlineEvaluation.allowed
                          ? deadlineEvaluation.blockedReason
                          : deadlineEvaluation.primary.cutoffDescription}
                        {deadlineEvaluation.allowed &&
                          !deadlineEvaluation.primary.isExempt &&
                          deadlineEvaluation.primary.remainingDays !== null && (
                            <span className="font-semibold ml-1 font-mono-nums">
                              (เหลืออีก {deadlineEvaluation.primary.remainingDays} วัน)
                            </span>
                          )}
                      </p>
                    </div>
                  </div>

                  {!effectiveSelectedDates.some((d) => d.startsWith(nextMonthTarget.yyyyMm)) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/10">
                      <span className="text-[11px] opacity-90">
                        {nextMonthTarget.status.allowed
                          ? `เดือนถัดไป (${nextMonthTarget.thaiLabel}): เปิดรับอยู่`
                          : `เดือนถัดไป (${nextMonthTarget.thaiLabel}): ${nextMonthTarget.status.reasonIfBlocked}`}
                      </span>
                      {nextMonthTarget.status.allowed && (
                        <button
                          type="button"
                          onClick={handleJumpToNextMonth}
                          className="px-2.5 py-1 rounded-lg bg-violet-900 text-white text-[11px] font-semibold hover:bg-violet-800 cursor-pointer shrink-0"
                        >
                          ไปเดือนถัดไป ({formatThaiMonthYear(nextMonthTarget.yyyyMm)})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSubmitLeave} className="space-y-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      1. เลือกรหัส / ประเภทคำขอ (F / V / B / N / ด / ป)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2.5">
                      {quickLeaveOptions.map((opt) => {
                        const selected = leaveType === opt.type;
                        const codeInfo = LEAVE_TYPE_SHORT_CODES[opt.type];
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            onClick={() => setLeaveType(opt.type)}
                            className={`relative min-h-[58px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-violet-900 bg-violet-50/75 text-violet-950 ring-1 ring-violet-900/20'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-bold border shrink-0 ${codeInfo.badgeClass}`}
                              >
                                {opt.code}
                              </span>
                              <span className="text-xs font-semibold truncate">{opt.label}</span>
                            </div>
                            <span className="block text-[10px] text-slate-500 tabular-nums mt-1 truncate">
                              {opt.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                      className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                    >
                      {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((lt) => (
                        <option key={lt} value={lt}>
                          {LEAVE_TYPE_LABELS[lt]}
                          {lt === 'annual'
                            ? ` (คงเหลือ ${remainingAnnual} วัน)`
                            : lt === 'sick'
                            ? ` (คงเหลือ ${remainingSick} วัน)`
                            : lt === 'personal'
                            ? ` (คงเหลือ ${remainingPersonal} วัน)`
                            : ''}
                        </option>
                      ))}
                    </select>

                    {selectedStatutoryGuidance.length > 0 && (
                      <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-700">
                        <Info className="w-3.5 h-3.5 text-violet-800 shrink-0 mt-0.5" />
                        <div className="space-y-0.5 leading-relaxed">
                          {selectedStatutoryGuidance.map((note, idx) => (
                            <p
                              key={idx}
                              className={
                                note.includes('ใบรับรองแพทย์')
                                  ? 'font-semibold text-amber-900'
                                  : undefined
                              }
                            >
                              {note}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        2. เลือกวันที่ต้องการขอลา / ขอหยุด
                      </label>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200/80">
                        <button
                          type="button"
                          onClick={() => handleSwitchDateMode('multi')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            dateSelectionMode === 'multi'
                              ? 'bg-violet-900 text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          เลือกหลายวัน (ไม่ติดกันได้)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchDateMode('range')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            dateSelectionMode === 'range'
                              ? 'bg-violet-900 text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ช่วงวันต่อเนื่อง
                        </button>
                      </div>
                    </div>

                    {dateSelectionMode === 'multi' ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="date"
                            value={multiDraftDate}
                            onChange={(e) => {
                              setMultiDraftDate(e.target.value);
                              const parsed = new Date(`${e.target.value}T00:00:00`);
                              if (!Number.isNaN(parsed.getTime())) {
                                setCalYear(parsed.getFullYear());
                                setCalMonth(parsed.getMonth());
                              }
                            }}
                            className="flex-1 min-w-[160px] min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                          />
                          <button
                            type="button"
                            disabled={
                              !SCHEMA_LIMITS.DATE_PATTERN.test(multiDraftDate) ||
                              effectiveSelectedDateSet.has(multiDraftDate) ||
                              effectiveSelectedDates.length >= MAX_MULTI_BOOKING_DATES
                            }
                            onClick={() => handleAddPickedDate(multiDraftDate)}
                            className="min-h-[42px] px-3.5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            + เพิ่มวันนี้
                          </button>
                        </div>

                        <div className="bg-violet-50/65 border border-violet-200/80 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-violet-950">
                              วันที่เลือกไว้ ({effectiveSelectedDates.length} วัน)
                              {isNonConsecutiveDates(effectiveSelectedDates) && (
                                <span className="ml-1.5 text-[11px] font-medium text-violet-700">
                                  · แบบไม่ติดกัน
                                </span>
                              )}
                            </span>
                            {effectiveSelectedDates.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setPickedDates([])}
                                className="text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
                              >
                                ล้างทั้งหมด
                              </button>
                            )}
                          </div>

                          {effectiveSelectedDates.length === 0 ? (
                            <p className="text-[11px] text-slate-500">
                              คลิกเลือกวันบนปฏิทินด้านขวา หรือกด "+ เพิ่มวันนี้" (เลือกข้ามวันได้สูงสุด {MAX_MULTI_BOOKING_DATES} วัน)
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                              {resolvedDayEntries.map((entry) => {
                                const iso = entry.date;
                                const isDayFull = (dailyCountMap.get(iso) || 0) >= DAILY_LEAVE_HARD_CAP;
                                const isDayDeadlineBlocked = !evaluateBookingDeadline(
                                  iso,
                                  entry.leaveType,
                                  bookingDeadlines,
                                  new Date()
                                ).allowed;
                                const codeMeta = LEAVE_TYPE_SHORT_CODES[entry.leaveType];
                                const hasWarning = isDayFull || isDayDeadlineBlocked;
                                return (
                                  <span
                                    key={iso}
                                    title={
                                      isDayFull
                                        ? `${iso}: โควต้าเต็ม 3/3`
                                        : isDayDeadlineBlocked
                                        ? `${iso}: เกินกำหนดเวลาของเดือนนี้`
                                        : `${iso}: ${LEAVE_TYPE_LABELS[entry.leaveType]}`
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                                      hasWarning
                                        ? 'bg-red-50 border-red-300 text-red-800'
                                        : 'bg-white border-violet-200 text-violet-950'
                                    }`}
                                  >
                                    <span
                                      className={`inline-flex items-center justify-center px-1 py-0.2 rounded text-[9px] font-bold border ${codeMeta.badgeClass}`}
                                    >
                                      {codeMeta.code}
                                    </span>
                                    <span className="font-mono-nums">{formatThaiShortDate(iso)}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePickedDate(iso)}
                                      className="text-slate-400 hover:text-red-700 font-bold leading-none cursor-pointer"
                                      aria-label={`นำวันที่ ${iso} ออก`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            ตั้งแต่วันที่
                          </label>
                          <input
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => {
                              setStartDate(e.target.value);
                              setSelectedInspectorDate(e.target.value);
                              const parsed = new Date(`${e.target.value}T00:00:00`);
                              if (!Number.isNaN(parsed.getTime())) {
                                setCalYear(parsed.getFullYear());
                                setCalMonth(parsed.getMonth());
                              }
                              if (e.target.value > endDate) {
                                setEndDate(e.target.value);
                              }
                            }}
                            className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            ถึงวันที่
                          </label>
                          <input
                            type="date"
                            required
                            min={startDate}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Half-Day Selector when single date is picked */}
                  <AnimatePresence>
                    {isSingleDay && !isScheduleRequest && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="space-y-1.5"
                      >
                        <label className="block text-xs font-semibold text-slate-700">
                          รูปแบบช่วงเวลา (ลาเต็มวัน หรือ ลาครึ่งวัน 0.5 วัน)
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['full', 'morning', 'afternoon'] as const).map((portion) => {
                            const active = dayPortion === portion;
                            return (
                              <button
                                key={portion}
                                type="button"
                                onClick={() => setDayPortion(portion)}
                                className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'border-violet-900 bg-violet-50/70 text-violet-950 font-semibold'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                {portion === 'full'
                                  ? 'เต็มวัน (1.0)'
                                  : portion === 'morning'
                                    ? 'ครึ่งเช้า (0.5)'
                                    : 'ครึ่งบ่าย (0.5)'}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Per-Day Leave Type & Reason Customizer */}
                  {resolvedDayEntries.length > 0 && (
                    <div className="border border-violet-200/80 rounded-2xl p-3.5 bg-violet-50/35 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            กำหนดประเภทและวัตถุประสงค์แยกตามวัน ({resolvedDayEntries.length} วัน)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            ปรับรหัสประเภทการลาและเหตุผลเฉพาะวันได้ตามต้องการ
                          </p>
                        </div>
                        {hasPerDayCustomization && (
                          <button
                            type="button"
                            onClick={() => setDayOverrides({})}
                            className="text-[11px] font-semibold text-violet-900 hover:underline cursor-pointer shrink-0"
                          >
                            ใช้ประเภท &amp; เหตุผลหลักกับทุกวัน
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                        {resolvedDayEntries.map((entry) => {
                          const codeMeta = LEAVE_TYPE_SHORT_CODES[entry.leaveType];
                          const ov = dayOverrides[entry.date];
                          const isCustom =
                            ov?.leaveType !== undefined || ov?.reason !== undefined;
                          const isDayFull =
                            (dailyCountMap.get(entry.date) || 0) >= DAILY_LEAVE_HARD_CAP;
                          const dayDeadline = evaluateBookingDeadline(
                            entry.date,
                            entry.leaveType,
                            bookingDeadlines,
                            new Date()
                          );
                          return (
                            <div
                              key={entry.date}
                              className={`rounded-xl border p-2.5 space-y-2 ${
                                isDayFull || !dayDeadline.allowed
                                  ? 'bg-red-50/75 border-red-300'
                                  : isCustom
                                  ? 'bg-white border-violet-300'
                                  : 'bg-white/90 border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded border text-[10px] font-bold ${codeMeta.badgeClass}`}
                                  >
                                    {codeMeta.code}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900 font-mono-nums">
                                    {formatThaiShortDate(entry.date)}
                                  </span>
                                  {holidayMap.get(entry.date) && (
                                    <span className="text-[10px] text-rose-700 font-medium">
                                      · {holidayMap.get(entry.date)}
                                    </span>
                                  )}
                                  {!dayDeadline.allowed && (
                                    <span className="text-[10px] text-red-700 font-semibold">
                                      · เกินกำหนดปิดรับ
                                    </span>
                                  )}
                                </div>
                                <select
                                  value={entry.leaveType}
                                  onChange={(e) => {
                                    const nextLt = e.target.value as LeaveType;
                                    setDayOverrides((prev) => ({
                                      ...prev,
                                      [entry.date]: {
                                        ...prev[entry.date],
                                        leaveType: nextLt,
                                      },
                                    }));
                                  }}
                                  className="min-h-[34px] px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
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
                                value={ov?.reason !== undefined ? ov.reason : ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDayOverrides((prev) => ({
                                    ...prev,
                                    [entry.date]: {
                                      ...prev[entry.date],
                                      reason: val,
                                    },
                                  }));
                                }}
                                placeholder={
                                  reason.trim()
                                    ? `วัตถุประสงค์เฉพาะวันนี้ (เว้นว่าง = "${reason.trim().slice(0, 40)}")`
                                    : 'ระบุวัตถุประสงค์/เหตุผลสำหรับวันนี้ (หรือกรอกเหตุผลหลักด้านล่าง)'
                                }
                                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Working Days & Holiday Breakdown Card */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">
                          {isScheduleRequest
                            ? 'จำนวนวันขอหยุด / ขอเข้าเวร'
                            : 'จำนวนวันลาสุทธิ'}
                        </p>
                        <p className="text-lg font-bold text-slate-900 font-mono-nums">
                          {computedDays} {isScheduleRequest ? 'วัน' : 'วันทำการ'}
                          {!isScheduleRequest && effectivePortion !== 'full' && (
                            <span className="ml-2 text-xs font-medium text-violet-900">
                              ({DAY_PORTION_LABELS[effectivePortion]})
                            </span>
                          )}
                        </p>
                        {hasMixedSelectedTypes && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {(Object.keys(daysBreakdown.byType) as LeaveType[]).map((lt) => {
                              const cnt = daysBreakdown.byType[lt] || 0;
                              if (cnt <= 0) return null;
                              const cm = LEAVE_TYPE_SHORT_CODES[lt];
                              return (
                                <span
                                  key={lt}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${cm.badgeClass}`}
                                >
                                  {cm.code} {cm.shortLabel}: {cnt} วัน
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      {!isScheduleRequest && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer min-h-[36px]">
                          <input
                            type="checkbox"
                            checked={includeWeekends}
                            onChange={(e) => setIncludeWeekends(e.target.checked)}
                            className="w-4 h-4 accent-violet-900"
                          />
                          นับรวมวันหยุด
                        </label>
                      )}
                    </div>

                    {!isScheduleRequest &&
                      !includeWeekends &&
                      (daysBreakdown.weekendDays > 0 || daysBreakdown.matchedHolidays.length > 0) && (
                        <p className="text-[11px] text-slate-600 border-t border-slate-200/80 pt-2">
                          รวมทั้งหมด {daysBreakdown.calendarDays} วันปฏิทิน
                          {daysBreakdown.weekendDays > 0 &&
                            ` · สุดสัปดาห์ ${daysBreakdown.weekendDays} วัน`}
                          {daysBreakdown.matchedHolidays.length > 0 &&
                            ` · วันหยุดราชการ ${daysBreakdown.matchedHolidays.length} วัน (${daysBreakdown.matchedHolidays
                              .map((h) => h.name)
                              .join(', ')})`}
                        </p>
                      )}
                  </div>

                  {/* OR Shift Conflict Detector */}
                  <AnimatePresence>
                    {conflictingShiftsInSelection.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950"
                      >
                        <CalendarClock className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
                        <div className="space-y-1.5 flex-1">
                          <p className="font-bold">
                            แจ้งเตือน: คุณมีตารางเวรห้องผ่าตัดตรงกับช่วงวันที่ขอลา ({conflictingShiftsInSelection.length} เวร)
                          </p>
                          <ul className="space-y-0.5 text-[11px] text-amber-900">
                            {conflictingShiftsInSelection.map((sh) => (
                              <li key={sh.shiftId}>
                                · {sh.date}: {SHIFT_TYPE_LABELS[sh.shiftType]} ({sh.location})
                              </li>
                            ))}
                          </ul>
                          <button
                            type="button"
                            onClick={() => {
                              setSwapShiftId(conflictingShiftsInSelection[0].shiftId);
                              setBookingSubTab('shifts');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-900 underline cursor-pointer"
                          >
                            ไปที่หน้าสลับเวร OR ออนไลน์ →
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Hard Daily Cap 3-Person Blocker */}
                  <AnimatePresence>
                    {blockedDatesInSelection.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-300 rounded-xl text-xs text-red-900"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                        <div>
                          <p className="font-bold">
                            ไม่สามารถจองวันลาได้ (ครบโควต้า {DAILY_LEAVE_HARD_CAP} คน/วันแล้ว)
                          </p>
                          <p className="mt-0.5 font-mono-nums">
                            วันที่เต็มแล้ว: {blockedDatesInSelection.join(', ')} กรุณาเลือกวันอื่นที่ยังมีโควต้าว่าง
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <AnimatePresence>
                    {exceedsBalance && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900"
                      >
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {exceededQuotaMessages.join(' · ')} — หัวหน้างานจะพิจารณาเป็นกรณีพิเศษ
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      3. เหตุผล / วัตถุประสงค์หลัก
                    </label>
                    <textarea
                      rows={2}
                      required={resolvedDayEntries.some((d) => !d.reason.trim())}
                      maxLength={SCHEMA_LIMITS.REASON_MAX}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="ระบุเหตุผลสั้นๆ เพื่อประกอบการพิจารณาของหัวหน้างาน"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        4. ผู้ปฏิบัติงานแทน (ถ้ามี)
                      </label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.NAME_MAX}
                        value={substituteName}
                        onChange={(e) => setSubstituteName(e.target.value)}
                        placeholder="ชื่อ-นามสกุลผู้รับแทน"
                        className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        เบอร์ติดต่อระหว่างลา
                      </label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.CONTACT_LEAVE_MAX}
                        value={contactDuringLeave}
                        onChange={(e) => setContactDuringLeave(e.target.value)}
                        placeholder="08X-XXX-XXXX"
                        className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                      />
                    </div>
                  </div>

                  {/* Attachment */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      5. แนบเอกสารประกอบ (ไม่บังคับ · JPG, PNG, PDF ไม่เกิน 2 MB)
                    </label>
                    {!attachmentUrl ? (
                      <label className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 border border-dashed border-slate-300 rounded-xl text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer">
                        <Upload className="w-4 h-4 text-violet-900" />
                        <span>{uploadingFile ? 'กำลังอัปโหลด...' : 'เลือกไฟล์เอกสารแนบ'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                          disabled={uploadingFile}
                          onChange={handleFileSelected}
                          className="sr-only"
                        />
                      </label>
                    ) : (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-violet-50 border border-violet-200 rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => openAuthenticatedAttachment(attachmentUrl)}
                          className="inline-flex items-center gap-1.5 font-medium text-violet-900 hover:underline truncate cursor-pointer"
                        >
                          <Paperclip className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{attachmentName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachmentName('');
                            setAttachmentUrl('');
                          }}
                          className="p-1.5 text-red-700 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
                          aria-label="ลบไฟล์แนบ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
                  </div>

                  <div className="border-t border-slate-100 pt-3.5 space-y-2">
                    <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-violet-900" />
                      ช่องทางแจ้งเตือนผลพิจารณาอัตโนมัติ
                    </p>
                    <div className="flex flex-wrap gap-4">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={notifyEmail}
                          onChange={(e) => setNotifyEmail(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        Email ({contact.email || 'ยังไม่ได้ระบุ'})
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={notifyLine}
                          onChange={(e) => setNotifyLine(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        LINE {contact.lineUserId ? '(ผูก LINE ID แล้ว)' : '(แจ้งเตือนกลุ่ม)'}
                      </label>
                    </div>
                  </div>

                  <AnimatePresence>
                    {submitMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className={`p-3.5 rounded-xl text-xs font-medium border space-y-2 ${
                          submitMessage.type === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-900'
                        }`}
                      >
                        <p>{submitMessage.text}</p>
                        {submitMessage.type === 'ok' && (
                          <button
                            type="button"
                            onClick={() => setBookingSubTab('requests')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 underline cursor-pointer"
                          >
                            ติดตามสถานะคำขอของฉัน →
                          </button>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={
                      submitting ||
                      uploadingFile ||
                      effectiveSelectedDates.length === 0 ||
                      blockedDatesInSelection.length > 0 ||
                      !deadlineEvaluation.allowed
                    }
                    className="w-full min-h-[48px] px-5 py-3 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {effectiveSelectedDates.length === 0
                      ? 'กรุณาเลือกวันที่อย่างน้อย 1 วัน'
                      : !deadlineEvaluation.allowed
                      ? 'เกินกำหนดเวลาขอลาหยุดของเดือนที่เลือก'
                      : blockedDatesInSelection.length > 0
                      ? `ไม่สามารถจองได้ (ครบโควต้า ${DAILY_LEAVE_HARD_CAP} คน/วัน)`
                      : submitting
                      ? 'กำลังส่งคำขอขึ้นระบบคลาวด์...'
                      : `ยืนยันส่งคำขอจอง (${effectiveSelectedDates.length} วัน)`}
                  </motion.button>
                </form>
              </section>

              {/* Right: Interactive Department Quota Calendar & Colleagues Queue Inspector */}
              <section className="lg:col-span-6 surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-violet-900" />
                      ปฏิทินเช็กโควต้า &amp; คิวผู้ขอลา ({['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][calMonth]} {calYear + 543})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      คลิกวันที่บนปฏิทินเพื่อเพิ่ม/นำออกวันจอง และดูลำดับผู้ขอก่อน → หลัง (ไม่เกิน {DAILY_LEAVE_HARD_CAP} คน/วัน)
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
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
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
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
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                      aria-label="เดือนถัดไป"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
                  {['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'].map((wd) => (
                    <div key={wd}>{wd}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell) => {
                    if (cell.day === null) {
                      return <div key={cell.iso} className="min-h-[76px]" />;
                    }
                    const isSelectedDay = !cell.isFull && effectiveSelectedDateSet.has(cell.iso);
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        title={
                          cell.colleagues.length > 0
                            ? `${cell.iso} (${cell.count}/${DAILY_LEAVE_HARD_CAP}): ${cell.colleagues.map((c) => c.applicantName).join(', ')}`
                            : `${cell.iso}: ว่าง (${cell.count}/${DAILY_LEAVE_HARD_CAP})${cell.holidayName ? ` · ${cell.holidayName}` : ''}`
                        }
                        onClick={() => {
                          setSelectedInspectorDate(cell.iso);
                          if (dateSelectionMode === 'multi') {
                            if (!cell.isFull || effectiveSelectedDateSet.has(cell.iso)) {
                              handleTogglePickedDate(cell.iso);
                            }
                          } else if (!cell.isFull) {
                            setStartDate(cell.iso);
                            setEndDate(cell.iso);
                          }
                        }}
                        className={`min-h-[76px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                          cell.isFull
                            ? selectedInspectorDate === cell.iso
                              ? 'bg-red-100 border-red-400 text-red-900 ring-1 ring-red-400'
                              : 'bg-red-50 border-red-200 text-red-700 hover:border-red-400'
                            : isSelectedDay
                            ? 'bg-violet-900 border-violet-900 text-white'
                            : selectedInspectorDate === cell.iso
                            ? 'bg-violet-100/80 border-violet-600 text-violet-950'
                            : cell.holidayName
                            ? 'bg-rose-50/60 border-rose-200 text-rose-800 hover:border-violet-700'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-violet-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span className="text-xs font-bold font-mono-nums leading-none">
                            {cell.day}
                          </span>
                          <span
                            className={`text-[10px] font-mono-nums leading-none ${
                              cell.isFull
                                ? 'text-red-700 font-bold'
                                : isSelectedDay
                                ? 'text-purple-200'
                                : cell.count > 0
                                ? 'text-violet-800 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            {cell.isFull ? '3/3' : `${cell.count}/${DAILY_LEAVE_HARD_CAP}`}
                          </span>
                        </div>
                        <div className="w-full space-y-0.5 mt-1 overflow-hidden">
                          {cell.colleagues.slice(0, 2).map((col, idx) => {
                            const shortName = col.applicantName.split(' ')[0] || col.applicantName;
                            const code = col.leaveType ? LEAVE_TYPE_SHORT_CODES[col.leaveType]?.code : '';
                            return (
                              <span
                                key={col.requestId}
                                className={`block text-[9px] leading-tight truncate rounded px-1 py-[1px] font-medium ${
                                  isSelectedDay
                                    ? 'bg-purple-800/80 text-purple-100'
                                    : cell.isFull
                                    ? 'bg-red-100/80 text-red-900'
                                    : 'bg-violet-100/80 text-violet-950'
                                }`}
                              >
                                #{idx + 1} {code ? `${code} ` : ''}{shortName}
                              </span>
                            );
                          })}
                          {cell.colleagues.length > 2 && (
                            <span
                              className={`block text-[9px] font-mono-nums leading-none px-0.5 ${
                                isSelectedDay ? 'text-purple-200' : 'text-slate-500'
                              }`}
                            >
                              +{cell.colleagues.length - 2} คน
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Date Booked Colleagues Inspector */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900 font-mono-nums block">
                        คิวผู้จองวันลาวันที่ {selectedInspectorDate} ({inspectorColleagues.length}/{DAILY_LEAVE_HARD_CAP} คน)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        เรียงลำดับตามเวลาที่ขอก่อน → หลัง
                      </span>
                    </div>
                    {holidayMap.get(selectedInspectorDate) && (
                      <span className="text-[11px] font-semibold text-rose-700">
                        {holidayMap.get(selectedInspectorDate)}
                      </span>
                    )}
                  </div>

                  {inspectorColleagues.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      ยังไม่มีผู้จองวันลาในวันนี้ (ว่างจองได้สูงสุด {DAILY_LEAVE_HARD_CAP} คน)
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {inspectorColleagues.map((col, idx) => {
                        const codeMeta = col.leaveType ? LEAVE_TYPE_SHORT_CODES[col.leaveType] : null;
                        const timeStr = formatThaiRequestTime(col.createdAtMs);
                        return (
                          <div
                            key={col.requestId}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 px-3 bg-white border border-violet-100 rounded-xl"
                          >
                            <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-violet-900 text-white text-[10px] font-bold font-mono-nums shrink-0">
                                #{idx + 1}
                              </span>
                              {codeMeta && (
                                <span
                                  title={codeMeta.shortLabel}
                                  className={`inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${codeMeta.badgeClass}`}
                                >
                                  {codeMeta.code}
                                </span>
                              )}
                              <span className="font-semibold text-slate-900">{col.applicantName}</span>
                              <span className="text-[11px] text-slate-500">
                                · {resolveDepartmentGroupLabel(col.departmentGroup, orgOptions)}
                                {col.dayPortion && col.dayPortion !== 'full'
                                  ? ` · ${DAY_PORTION_LABELS[col.dayPortion]}`
                                  : ''}
                                {timeStr ? ` · ขอ ${timeStr} น.` : ''}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                col.status === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {col.status === 'approved' ? 'อนุมัติแล้ว' : 'รอพิจารณา'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {/* TAB 2: MY LEAVE REQUESTS & SUBSTITUTE HANDOVER INBOX */}
        {bookingSubTab === 'requests' && (
          <motion.div
            key="tab-requests"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="space-y-6"
          >
            {pendingSubstituteInbox.length > 0 && (
              <section className="bg-amber-50/90 border border-amber-200 rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-amber-950">
                  <UserCheck className="w-5 h-5 text-amber-800" />
                  <div>
                    <h2 className="text-base font-bold">
                      คำขอรับรองการปฏิบัติงานแทนที่รอคุณยืนยัน ({pendingSubstituteInbox.length} รายการ)
                    </h2>
                    <p className="text-xs text-amber-900">
                      เพื่อนร่วมงานระบุชื่อคุณเป็นผู้ปฏิบัติงานแทน กรุณากดยืนยันหรือปฏิเสธเพื่อแจ้งหัวหน้างาน
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingSubstituteInbox.map((req) => (
                    <div
                      key={req.requestId}
                      className="bg-white border border-amber-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{req.applicantName}</span>
                          <span className="font-mono-nums font-semibold text-violet-900">
                            {LEAVE_TYPE_LABELS[req.leaveType]} · {req.totalDays} วัน
                          </span>
                        </div>
                        <p className="text-slate-600 font-mono-nums">
                          วันที่ขอ: {formatRequestDateSummary(req, 5)}
                        </p>
                        <p className="text-slate-700">เหตุผล: {req.reason}</p>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={respondingSubId === req.requestId}
                          onClick={() => handleRespondSubstitute(req.requestId, 'accepted')}
                          className="flex-1 min-h-[42px] px-3 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          ยืนยันรับเวรแทน
                        </button>
                        <button
                          type="button"
                          disabled={respondingSubId === req.requestId}
                          onClick={() => handleRespondSubstitute(req.requestId, 'declined')}
                          className="min-h-[42px] px-4 py-2 bg-white border border-red-200 text-red-700 text-xs font-semibold rounded-xl hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                        >
                          ปฏิเสธ
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="surface-soft rounded-3xl p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    ติดตามสถานะคำขอลาของคุณ (เรียลไทม์)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    อัปเดตผลการอนุมัติแบบรายวัน เอกสารแนบ และพิมพ์ใบลาราชการ PDF ได้ทันที
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(myRequests.length > 0 || myShifts.length > 0) && (
                    <button
                      type="button"
                      onClick={() => downloadPersonalScheduleIcs(myRequests, myShifts, profile.displayName)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-violet-900 bg-white border border-violet-200/80 rounded-xl hover:bg-violet-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      ปฏิทินทั้งหมด (.ics)
                    </button>
                  )}
                  {myRequests.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportMyCsv}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-violet-900 bg-violet-50/80 border border-violet-200/80 rounded-xl hover:bg-violet-100/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ส่งออก CSV
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        { id: 'all', label: 'ทั้งหมด' },
                        { id: 'pending', label: 'รอพิจารณา' },
                        { id: 'approved', label: 'อนุมัติแล้ว' },
                        { id: 'rejected', label: 'ไม่อนุมัติ' },
                      ] as const
                    ).map((tab) => {
                      const active = statusFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStatusFilter(tab.id)}
                          className={`relative min-h-[36px] px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="myLeaveStatusPill"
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
              </div>

              {filteredRequests.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-700">
                    ยังไม่มีรายการคำขอลาในหมวดหมู่นี้
                  </p>
                  <button
                    type="button"
                    onClick={() => setBookingSubTab('booking')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    ไปหน้าจองวันลาใหม่
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  <AnimatePresence mode="popLayout">
                    {filteredRequests.map((req) => {
                      const decisionSummary = getRequestDayDecisionSummary(req);
                      const dayEntries = resolveDayEntries(req);
                      const showPerDayList =
                        decisionSummary.isPartial ||
                        hasMixedLeaveTypes(req) ||
                        hasMixedDayReasons(req);
                      return (
                        <motion.div
                          layout
                          key={req.requestId}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="py-5 first:pt-0 last:pb-0 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <StaffAvatar
                                photoUrl={profile.photoUrl}
                                name={req.applicantName}
                                size="xs"
                              />
                              <div className="inline-flex items-center gap-1">
                                {getRequestUniqueLeaveTypes(req).map((lt) => (
                                  <span
                                    key={lt}
                                    className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${LEAVE_TYPE_SHORT_CODES[lt].badgeClass}`}
                                  >
                                    {LEAVE_TYPE_SHORT_CODES[lt].code}
                                  </span>
                                ))}
                              </div>
                              <span className="font-semibold text-slate-900 text-sm">
                                {formatRequestLeaveTypeSummary(req)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-nums text-slate-700">
                                {formatRequestDateSummary(req, 5)} ({req.totalDays} วัน
                                {req.dayPortion && req.dayPortion !== 'full'
                                  ? ` · ${req.dayPortion === 'morning' ? 'ครึ่งวันเช้า' : 'ครึ่งวันบ่าย'}`
                                  : ''})
                              </span>
                              {isNonConsecutiveDates(resolveRequestDates(req)) && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-800 text-[10px] font-semibold">
                                  หลายวันไม่ติดกัน
                                </span>
                              )}
                              {decisionSummary.isPartial && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold font-mono-nums">
                                  อนุมัติบางวัน {decisionSummary.approvedCount}/{decisionSummary.totalCount} วัน
                                </span>
                              )}
                            </div>
                            <StatusBadgeText status={req.status} />
                          </div>

                          <p className="text-sm text-slate-700">{req.reason}</p>

                          {showPerDayList && (
                            <div className="bg-violet-50/55 border border-violet-100 rounded-xl px-3 py-2.5 space-y-1.5">
                              <p className="text-[11px] font-semibold text-violet-950">
                                รายละเอียดและผลพิจารณาแยกตามวัน
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {dayEntries.map((entry) => {
                                  const cm = LEAVE_TYPE_SHORT_CODES[entry.leaveType];
                                  const daySt = resolveDayStatus(req, entry.date);
                                  return (
                                    <div
                                      key={entry.date}
                                      className={`flex items-start justify-between gap-2 text-[11px] border rounded-lg px-2.5 py-1.5 ${
                                        daySt === 'rejected'
                                          ? 'bg-red-50/70 border-red-200'
                                          : 'bg-white/95 border-violet-100'
                                      }`}
                                    >
                                      <div className="flex items-start gap-1.5 min-w-0">
                                        <span
                                          className={`inline-flex items-center justify-center px-1.5 py-0.2 rounded border text-[10px] font-bold shrink-0 mt-0.5 ${cm.badgeClass}`}
                                        >
                                          {cm.code}
                                        </span>
                                        <div className="min-w-0">
                                          <span className="font-mono-nums font-semibold text-slate-900">
                                            {formatThaiShortDate(entry.date)}
                                          </span>
                                          {entry.reason && (
                                            <span className="text-slate-600 ml-1.5 break-words">
                                              {entry.reason}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      {req.status !== 'pending' && req.status !== 'cancelled' && (
                                        <span
                                          className={`text-[10px] font-bold shrink-0 mt-0.5 ${
                                            daySt === 'approved'
                                              ? 'text-emerald-700'
                                              : daySt === 'rejected'
                                              ? 'text-red-700'
                                              : 'text-slate-500'
                                          }`}
                                        >
                                          {daySt === 'approved'
                                            ? '✓ อนุมัติ'
                                            : daySt === 'rejected'
                                            ? '✕ ไม่อนุมัติ'
                                            : 'รอ'}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* 3-Step Animated Approval Progress Stepper */}
                          <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl px-3.5 py-2.5 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-medium">
                              <span className="text-violet-900">1. ยื่นคำขอแล้ว</span>
                              <span
                                className={
                                  req.status === 'approved'
                                    ? 'text-emerald-700 font-semibold'
                                    : req.status === 'rejected'
                                    ? 'text-red-700 font-semibold'
                                    : req.status === 'cancelled'
                                    ? 'text-slate-500'
                                    : 'text-amber-700 font-semibold'
                                }
                              >
                                2.{' '}
                                {req.status === 'pending'
                                  ? 'รอหัวหน้างานพิจารณา'
                                  : decisionSummary.isPartial
                                  ? `อนุมัติ ${decisionSummary.approvedCount} จาก ${decisionSummary.totalCount} วัน`
                                  : LEAVE_STATUS_LABELS[req.status]}
                              </span>
                              <span
                                className={
                                  req.status === 'approved' || req.status === 'rejected'
                                    ? 'text-violet-900 font-semibold'
                                    : 'text-slate-400'
                                }
                              >
                                3. แจ้งผล Email / LINE
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{
                                  scaleX:
                                    req.status === 'approved' || req.status === 'rejected'
                                      ? 1
                                      : req.status === 'cancelled'
                                      ? 0.35
                                      : 0.56,
                                }}
                                transition={{ duration: 0.45, ease: EASE_OUT }}
                                style={{ originX: 0 }}
                                className={`h-full rounded-full ${
                                  req.status === 'approved'
                                    ? 'bg-emerald-600'
                                    : req.status === 'rejected'
                                    ? 'bg-red-600'
                                    : req.status === 'cancelled'
                                    ? 'bg-slate-400'
                                    : 'bg-amber-500'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                            {req.substituteName && (
                              <span>
                                ผู้ปฏิบัติงานแทน: <strong className="text-slate-700">{req.substituteName}</strong> ·{' '}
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
                              </span>
                            )}
                            {req.reviewedByName && <span>ผู้พิจารณา: {req.reviewedByName}</span>}
                            {req.supervisorNote && (
                              <span className="text-slate-700 font-medium">
                                ความเห็นหัวหน้างาน: {req.supervisorNote}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5" />
                                {req.notifyEmail ? 'Email เปิด' : 'Email ปิด'}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="w-3.5 h-3.5" />
                                {req.notifyLine ? 'LINE เปิด' : 'LINE ปิด'}
                              </span>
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
                              {req.status !== 'pending' && req.status !== 'cancelled' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-violet-900 font-medium">
                                    {NOTIFICATION_STATUS_LABELS[req.notificationStatus]}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => downloadSingleLeaveIcs(req)}
                                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-violet-900 border border-violet-200 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="เพิ่มช่วงวันลานี้ลง Google Calendar / Apple Calendar"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                                เพิ่มลงปฏิทิน
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintingRequest(req)}
                                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                พิมพ์ใบลา
                              </button>
                              {req.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={cancellingId === req.requestId}
                                  onClick={() => handleCancelRequest(req.requestId)}
                                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  {cancellingId === req.requestId ? 'กำลังยกเลิก...' : 'ยกเลิกคำขอ'}
                                </button>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>
          </motion.div>
        )}

        {/* TAB 3: OR SHIFTS & ONLINE SHIFT SWAP */}
        {bookingSubTab === 'shifts' && (
          <motion.div
            key="tab-shifts"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="space-y-6"
          >
            {incomingPendingSwaps.length > 0 && (
              <section className="bg-violet-50/90 border border-violet-200 rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-violet-950">
                  <ArrowLeftRight className="w-5 h-5 text-violet-800" />
                  <div>
                    <h2 className="text-base font-bold">
                      คำขอสลับเวรห้องผ่าตัดที่รอคุณตอบรับ ({incomingPendingSwaps.length} รายการ)
                    </h2>
                    <p className="text-xs text-violet-900">
                      เพื่อนร่วมงานเสนอขอแลกเวรกับคุณ กรุณาตอบรับหรือปฏิเสธเพื่อส่งต่อหัวหน้างานอนุมัติ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {incomingPendingSwaps.map((swp) => (
                    <div
                      key={swp.swapId}
                      className="bg-white border border-violet-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{swp.requesterName}</span>
                          <span className="font-mono-nums font-semibold text-violet-900">
                            {swp.shiftDate}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">{SHIFT_TYPE_LABELS[swp.shiftType]}</p>
                        <p className="text-slate-600">เหตุผล: {swp.reason}</p>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={respondingSwapId === swp.swapId}
                          onClick={() => handleRespondSwap(swp.swapId, 'accepted')}
                          className="flex-1 min-h-[40px] px-3 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          ตกลงรับเวรแทน
                        </button>
                        <button
                          type="button"
                          disabled={respondingSwapId === swp.swapId}
                          onClick={() => handleRespondSwap(swp.swapId, 'declined')}
                          className="min-h-[40px] px-4 py-2 bg-white border border-red-200 text-red-700 text-xs font-semibold rounded-xl hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                        >
                          ปฏิเสธ
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section id="my-shifts-section" className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <ArrowLeftRight className="w-5 h-5 text-violet-900" />
                    ตารางเวรปฏิบัติงานของฉัน &amp; กระดานขอสลับเวรออนไลน์
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ตรวจสอบตารางเวรห้องผ่าตัดที่ได้รับมอบหมาย และยื่นคำขอสลับเวรกับเพื่อนร่วมงานให้หัวหน้างานอนุมัติแบบเรียลไทม์
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {myShifts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => downloadPersonalScheduleIcs(myRequests, myShifts, profile.displayName)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-violet-900 bg-violet-50 border border-violet-200 rounded-xl hover:bg-violet-100 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      เพิ่มตารางเวรลงปฏิทิน (.ics)
                    </button>
                  )}
                  <span className="text-xs font-mono-nums font-semibold text-violet-900">
                    เวรของฉันทั้งหมด {myShifts.length} รายการ
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-6 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">ตารางเวรที่ได้รับมอบหมาย</h3>
                  {myShifts.length === 0 ? (
                    <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                      ยังไม่มีรายการจัดตารางเวรที่ได้รับมอบหมายในระบบ
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                      {myShifts.map((sh) => {
                        const selected = swapShiftId === sh.shiftId;
                        return (
                          <div
                            key={sh.shiftId}
                            className={`border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                              selected
                                ? 'border-violet-900 bg-violet-50/50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="space-y-1 text-xs">
                              <p className="font-bold text-slate-900 font-mono-nums text-sm">
                                {sh.date}
                              </p>
                              <p className="font-medium text-violet-900">
                                {SHIFT_TYPE_LABELS[sh.shiftType]}
                              </p>
                              <p className="text-slate-500">สถานที่: {sh.location}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => downloadSingleShiftIcs(sh)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                                title="เพิ่มเวรนี้ลงปฏิทินมือถือ (.ics)"
                              >
                                <Calendar className="w-3.5 h-3.5 text-violet-800" />
                                .ics
                              </button>
                              <button
                                type="button"
                                onClick={() => setSwapShiftId(sh.shiftId)}
                                className="min-h-[36px] px-3 py-1.5 text-xs font-semibold border border-violet-900/30 text-violet-900 rounded-lg hover:bg-violet-50 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {selected ? 'เลือกสลับเวรนี้อยู่' : 'ขอสลับเวรนี้'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 space-y-6">
                  <form
                    onSubmit={handleCreateSwapRequest}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900">ยื่นคำขอสลับเวรปฏิบัติงาน</h3>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        เลือกเวรที่ต้องการขอสลับ
                      </label>
                      <select
                        value={swapShiftId}
                        onChange={(e) => setSwapShiftId(e.target.value)}
                        disabled={myShifts.length === 0}
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                      >
                        {myShifts.length === 0 ? (
                          <option value="">ไม่มีตารางเวรในระบบ</option>
                        ) : (
                          myShifts.map((sh) => (
                            <option key={sh.shiftId} value={sh.shiftId}>
                              {sh.date} · {SHIFT_TYPE_LABELS[sh.shiftType]} ({sh.location})
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          ชื่อเพื่อนร่วมงานผู้รับเวรแทน *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={SCHEMA_LIMITS.NAME_MAX}
                          value={swapTargetName}
                          onChange={(e) => setSwapTargetName(e.target.value)}
                          placeholder="ระบุชื่อ-นามสกุลผู้รับสลับเวร"
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          รหัสประจำตัวระบบผู้รับเวร (ไม่บังคับ)
                        </label>
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.ID_MAX}
                          value={swapTargetUid}
                          onChange={(e) => setSwapTargetUid(e.target.value)}
                          placeholder="วาง UID เพื่อส่งให้เพื่อนกดรับโดยตรง"
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        เหตุผลการขอสลับเวร
                      </label>
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.REASON_MAX}
                        value={swapReason}
                        onChange={(e) => setSwapReason(e.target.value)}
                        placeholder="เช่น ติดภารกิจส่วนตัว / ขอสลับวันลาพักผ่อน"
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>

                    {swapMessage && (
                      <p
                        className={`text-xs rounded-xl px-3.5 py-2.5 ${
                          swapMessage.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {swapMessage.text}
                      </p>
                    )}

                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="submit"
                      disabled={submittingSwap || myShifts.length === 0}
                      className="w-full min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                    >
                      {submittingSwap ? 'กำลังส่งคำขอ...' : 'ส่งคำขอสลับเวรให้หัวหน้างาน'}
                    </motion.button>
                  </form>

                  {myRequestedSwaps.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-700">
                        ประวัติคำขอสลับเวรที่คุณส่ง ({myRequestedSwaps.length})
                      </h4>
                      {myRequestedSwaps.map((swp) => (
                        <div
                          key={swp.swapId}
                          className="bg-white border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 font-mono-nums">
                              {swp.shiftDate} · {SHIFT_TYPE_LABELS[swp.shiftType]}
                            </span>
                            <span
                              className={`font-semibold ${
                                swp.supervisorStatus === 'approved'
                                  ? 'text-emerald-700'
                                  : swp.supervisorStatus === 'rejected'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {SWAP_SUPERVISOR_STATUS_LABELS[swp.supervisorStatus]}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            ขอสลับกับ: <strong className="text-slate-900">{swp.targetName}</strong> ·{' '}
                            <span>{SWAP_TARGET_STATUS_LABELS[swp.targetStatus]}</span>
                          </p>
                          {swp.supervisorStatus === 'pending' && (
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                disabled={cancellingSwapId === swp.swapId}
                                onClick={() => handleCancelSwap(swp.swapId)}
                                className="text-xs text-red-700 hover:underline cursor-pointer"
                              >
                                {cancellingSwapId === swp.swapId ? 'กำลังยกเลิก...' : 'ยกเลิกคำขอสลับเวร'}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 4: SMART LONG-WEEKEND PLANNER & ANALYTICS */}
        {bookingSubTab === 'planner' && (
          <motion.div
            key="tab-planner"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
          >
            <LeavePlannerTools
              profile={profile}
              myRequests={myRequests}
              customHolidays={customHolidays}
              dailyCountMap={dailyCountMap}
              onApplyDates={(startIso, endIso, note) => {
                setLeaveType('annual');
                setDateSelectionMode('range');
                setStartDate(startIso);
                setEndDate(endIso);
                setPickedDates(enumerateDateSpan(startIso, endIso, MAX_MULTI_BOOKING_DATES));
                setSelectedInspectorDate(startIso);
                const parsed = new Date(`${startIso}T00:00:00`);
                if (!Number.isNaN(parsed.getTime())) {
                  setCalYear(parsed.getFullYear());
                  setCalMonth(parsed.getMonth());
                }
                if (!reason.trim()) {
                  setReason(note);
                }
                setSubmitMessage({
                  type: 'ok',
                  text: `นำเข้าช่วงวันลาอัจฉริยะ (${startIso} ถึง ${endIso}) ลงแบบฟอร์มเรียบร้อยแล้ว`,
                });
                setBookingSubTab('booking');
              }}
            />
          </motion.div>
        )}

        {/* TAB 5: PROFILE PHOTO, LINE / EMAIL NOTIFICATIONS & PASSWORD */}
        {bookingSubTab === 'profile' && (
          <motion.div
            key="tab-profile"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="space-y-6"
          >
            {/* Card 1: Personal Profile Photo Upload & Live Channel Readiness */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-5 surface-soft rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-violet-900">
                  <Camera className="w-5 h-5" />
                  <h2 className="text-base font-bold text-slate-900">
                    รูปโปรไฟล์สมาชิก
                  </h2>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <StaffAvatar photoUrl={profile.photoUrl} name={profile.displayName} size="xl" />
                  <div className="space-y-2 text-center sm:text-left">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      อัปโหลดรูปภาพตัวเอง (JPG, PNG หรือ WEBP ระบบย่อขนาดให้อัตโนมัติ) เพื่อแสดงในพอร์ทัลส่วนตัว คิวอนุมัติ และรายชื่อกลุ่มงาน
                    </p>
                    <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 transition-colors cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{uploadingPhoto ? 'กำลังอัปโหลด...' : profile.photoUrl ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingPhoto}
                        onChange={handleProfilePhotoChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
                {photoFeedback && (
                  <p
                    className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                      photoFeedback.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {photoFeedback.text}
                  </p>
                )}
              </section>

              <section className="lg:col-span-7 surface-soft rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-violet-900">
                  <Bell className="w-5 h-5" />
                  <h2 className="text-base font-bold text-slate-900">
                    ความพร้อมการแจ้งเตือน LINE และ Email + วิธีรับ LINE User ID
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="border border-slate-200 rounded-xl p-3 bg-white">
                    <p className="font-semibold text-slate-900">ระบบ Email</p>
                    <p className={notifyHealth?.emailConfigured ? 'text-emerald-700 font-medium mt-0.5' : 'text-amber-700 mt-0.5'}>
                      {notifyHealth?.emailConfigured ? 'พร้อมส่งอัตโนมัติ' : 'รอตั้งค่า SMTP'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3 bg-white">
                    <p className="font-semibold text-slate-900">ระบบ LINE Push</p>
                    <p className={notifyHealth?.lineConfigured ? 'text-emerald-700 font-medium mt-0.5' : 'text-amber-700 mt-0.5'}>
                      {notifyHealth?.lineConfigured ? 'พร้อมส่งอัตโนมัติ' : 'รอตั้งค่า LINE Token'}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3 bg-white">
                    <p className="font-semibold text-slate-900">ค้นหา LINE ID อัตโนมัติ</p>
                    <p className={notifyHealth?.lineWebhookReady ? 'text-emerald-700 font-medium mt-0.5' : 'text-slate-600 mt-0.5'}>
                      {notifyHealth?.lineWebhookReady ? 'เปิดใช้งาน Webhook แล้ว' : 'กรอกรหัส U... ด้านล่าง'}
                    </p>
                  </div>
                </div>

                <div className="bg-violet-50/75 border border-violet-200/80 rounded-2xl p-3.5 text-xs text-violet-950 space-y-1">
                  <p className="font-bold">วิธีรับรหัส LINE User ID ของคุณเพื่อรับแจ้งเตือนส่วนตัว:</p>
                  <p className="text-violet-900 leading-relaxed">
                    1. เพิ่มบัญชี LINE Official ของกลุ่มงานวิสัญญีเป็นเพื่อน · 2. พิมพ์คำว่า <strong>id</strong> หรือ <strong>รหัส</strong> ในแชท · 3. ระบบจะตอบกลับรหัสที่ขึ้นต้นด้วย <span className="font-mono font-semibold">U...</span> ให้นำมาวางในช่อง LINE User ID ด้านล่างแล้วกดบันทึก
                  </p>
                </div>
              </section>
            </div>

            {/* Card 2: Personal Info, Tenure, Username & Notification Settings Form */}
            <form
              onSubmit={handleSaveSettings}
              className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  ข้อมูลบุคลากร อายุราชการ ชื่อผู้ใช้งาน และช่องทางแจ้งเตือน (Email &amp; LINE)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  ข้อมูลอีเมล เบอร์โทร และ LINE User ID ถูกจัดเก็บแยกในคอลเลกชันส่วนตัวที่ปลอดภัยสูงสุด
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ชื่อ-นามสกุล
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.NAME_MAX}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ตำแหน่ง
                  </label>
                  <PositionSelectField
                    value={editPosition}
                    onChange={setEditPosition}
                    positions={orgOptions.positions}
                    inputClassName="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    สายงานในกลุ่มงาน
                  </label>
                  <select
                    value={editGroup}
                    onChange={(e) => setEditGroup(e.target.value as DepartmentGroup)}
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ประเภทบุคลากรภาครัฐ
                  </label>
                  <select
                    value={editEmpType}
                    onChange={(e) => setEditEmpType(e.target.value as EmploymentType)}
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    อายุราชการ / อายุงาน (ปี)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={editTenureYears}
                    onChange={(e) => setEditTenureYears(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono-nums focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                  <p className="text-[11px] text-violet-800 mt-1 tabular-nums">
                    สิทธิสะสมสูงสุด {getAnnualCarryOverCap(editTenureYears, editEmpType)} วัน (
                    {editEmpType === 'ministry_staff' || editEmpType === 'government_employee'
                      ? 'เกณฑ์ พกส. / พนักงานราชการ รวมไม่เกิน 15 วัน'
                      : editTenureYears >= 10
                      ? 'รับราชการตั้งแต่ 10 ปีขึ้นไป'
                      : 'รับราชการน้อยกว่า 10 ปี'}
                    )
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    อีเมลสำหรับรับแจ้งเตือน
                  </label>
                  <input
                    type="email"
                    maxLength={SCHEMA_LIMITS.EMAIL_MAX}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="name@surinhospital.go.th"
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    เบอร์โทรศัพท์ติดต่อ
                  </label>
                  <input
                    type="tel"
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="08X-XXX-XXXX"
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    LINE User ID (LINE Push)
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.LINE_ID_MAX}
                    value={editLineId}
                    onChange={(e) => setEditLineId(e.target.value)}
                    placeholder="เช่น U1234567890..."
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ชื่อผู้ใช้งาน (Username)
                  </label>
                  {profile.username ? (
                    <div className="min-h-[44px] px-3.5 py-2 bg-violet-50 border border-violet-200 rounded-xl text-sm font-mono text-violet-900 flex items-center justify-between max-w-md">
                      <span>@{profile.username}</span>
                      <span className="text-[11px] font-sans text-violet-700">ลงทะเบียนแล้ว</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 max-w-md">
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.USERNAME_MAX}
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        placeholder="เช่น nurse01"
                        className="flex-1 min-h-[44px] px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                      />
                      <button
                        type="button"
                        disabled={claimingUsername || !editUsername.trim()}
                        onClick={handleClaimUsername}
                        className="min-h-[44px] px-3 py-2 bg-violet-100 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-200 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {claimingUsername ? '...' : 'ตั้งชื่อ'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={editEmailEnabled}
                    onChange={(e) => setEditEmailEnabled(e.target.checked)}
                    className="w-4 h-4 accent-violet-900"
                  />
                  เปิดรับแจ้งเตือนผลอนุมัติทาง Email
                </label>
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={editLineEnabled}
                    onChange={(e) => setEditLineEnabled(e.target.checked)}
                    className="w-4 h-4 accent-violet-900"
                  />
                  เปิดรับแจ้งเตือนผลอนุมัติทาง LINE
                </label>
              </div>

              {settingsFeedback && (
                <p className="text-sm font-medium text-violet-900">{settingsFeedback}</p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 bg-violet-900 text-white text-sm font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                </button>
              </div>
            </form>

            {isPasswordAuthUser && (
              <form
                onSubmit={handleChangeOwnPassword}
                className="surface-soft rounded-3xl p-6 sm:p-8 space-y-5 border border-violet-200/80"
              >
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                  <KeyRound className="w-5 h-5 text-violet-900" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      เปลี่ยนรหัสผ่านบัญชีผู้ใช้งานด้วยตนเอง
                    </h3>
                    <p className="text-xs text-slate-500">
                      ตั้งรหัสผ่านใหม่ความยาวอย่างน้อย 6 ตัวอักษร เพื่อความปลอดภัยของข้อมูลวันลาส่วนบุคคล
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      รหัสผ่านปัจจุบัน
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={curPassword}
                      onChange={(e) => setCurPassword(e.target.value)}
                      placeholder="กรอกรหัสผ่านเดิม"
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="กำหนดรหัสผ่านใหม่"
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      ยืนยันรหัสผ่านใหม่
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                      className="w-full min-h-[44px] px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-800/20 focus:border-violet-800"
                    />
                  </div>
                </div>

                {passwordFeedback && (
                  <p
                    className={`text-xs rounded-xl px-4 py-2.5 border ${
                      passwordFeedback.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {passwordFeedback.text}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {changingPassword ? 'กำลังอัปเดตรหัสผ่าน...' : 'อัปเดตรหัสผ่านใหม่'}
                  </button>
                </div>
              </form>
            )}

            <PWAInstallButton variant="card" />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {printingRequest && (
          <OfficialLeavePrintModal
            request={printingRequest}
            applicantProfile={profile}
            customHolidays={customHolidays}
            orgOptions={orgOptions}
            onClose={() => setPrintingRequest(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
