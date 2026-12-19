import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updatePassword,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType, provisionAuthUser } from './firebase';
import type { ParsedLeaveCsvRow } from './leaveCsv';
import type { ParsedStaffCsvRow } from './staffCsv';
import {
  ACTIVITY_CATEGORY_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  DAILY_LEAVE_HARD_CAP,
  DEFAULT_BOOKING_DEADLINES,
  evaluateBookingDeadline,
  formatRequestDateSummary,
  formatRequestLeaveTypeSummary,
  formatThaiShortDate,
  getAnnualCarryOverCap,
  getDefaultLeaveQuotasForEmployment,
  getRequestDayDecisionSummary,
  LEAVE_TYPE_LABELS,
  LEAVE_TYPE_SHORT_CODES,
  MAX_ALBUM_GALLERY_PHOTOS,
  MAX_MULTI_BOOKING_DATES,
  normalizeSelectedDates,
  resolveActiveRequestDates,
  resolveDayEntries,
  resolveDayLeaveType,
  resolveDayStatus,
  resolveRequestDates,
  SCHEMA_LIMITS,
  STAFF_AUTH_EMAIL_DOMAIN,
  type ActivityAlbumItem,
  type ActivityCategory,
  type Announcement,
  type AnnouncementCategory,
  type BookingDeadlinesConfig,
  type DailyLeaveCount,
  type DayApprovalStatus,
  type DayPortion,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type HolidayItem,
  type ItaFeedbackCategory,
  type ItaFeedbackItem,
  type ItaFeedbackStatus,
  type LeaveCoverageDayType,
  type LeaveDayDetail,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type MemberRegistrationApplication,
  type MemberRegistrationAuthMethod,
  type MemberRegistrationStatus,
  type NotificationStatus,
  type OrgOptionItem,
  type ShiftAssignment,
  type ShiftSwapRequest,
  type ShiftType,
  type StaffingGuardrailConfig,
  type SubstituteStatus,
  type UserPrivateContact,
  type UserProfile,
  type UserRole,
  type UsernameLookupRecord,
  type WebsiteContentConfig,
  type WelcomePopupConfig,
} from '../types/anesthesiology';
import {
  calculateMixedDaysForEntries,
  computeQuotaUsageByType,
  DEFAULT_THAI_HOLIDAYS,
} from '../data/thaiHolidays';

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function generateSafeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const VALID_LEAVE_TYPE_SET = new Set<LeaveType>(Object.keys(LEAVE_TYPE_SHORT_CODES) as LeaveType[]);

function sanitizeDayDetails(
  dates: string[],
  fallbackLeaveType: LeaveType,
  fallbackReason: string,
  rawDetails?: LeaveDayDetail[]
): {
  dayDetails?: LeaveDayDetail[];
  dayLeaveTypes?: LeaveCoverageDayType[];
  synthesizedReason: string;
  primaryLeaveType: LeaveType;
} {
  const cleanFallbackReason = clampString(fallbackReason, SCHEMA_LIMITS.DAY_REASON_MAX);
  const defaultTypeReason = LEAVE_TYPE_SHORT_CODES[fallbackLeaveType]?.shortLabel || 'ลาราชการ';
  const effectiveFallbackReason = cleanFallbackReason || defaultTypeReason;

  if (!Array.isArray(rawDetails) || rawDetails.length === 0 || dates.length > MAX_MULTI_BOOKING_DATES) {
    return {
      synthesizedReason: clampString(fallbackReason, SCHEMA_LIMITS.REASON_MAX) || defaultTypeReason,
      primaryLeaveType: fallbackLeaveType,
    };
  }

  const byDate = new Map<string, LeaveDayDetail>();
  rawDetails.forEach((item) => {
    if (item && typeof item.date === 'string' && SCHEMA_LIMITS.DATE_PATTERN.test(item.date)) {
      const lt = VALID_LEAVE_TYPE_SET.has(item.leaveType) ? item.leaveType : fallbackLeaveType;
      const safeStatus: DayApprovalStatus | undefined =
        item.status === 'approved' || item.status === 'rejected' || item.status === 'pending'
          ? item.status
          : undefined;
      byDate.set(item.date, {
        date: item.date,
        leaveType: lt,
        reason: clampString(item.reason || '', SCHEMA_LIMITS.DAY_REASON_MAX),
        ...(safeStatus ? { status: safeStatus } : {}),
      });
    }
  });

  const normalized: LeaveDayDetail[] = dates.map((date) => {
    const matched = byDate.get(date);
    const lt = matched ? matched.leaveType : fallbackLeaveType;
    const typeFallback = LEAVE_TYPE_SHORT_CODES[lt]?.shortLabel || defaultTypeReason;
    const reason =
      (matched?.reason && matched.reason.trim()) ||
      cleanFallbackReason ||
      typeFallback;
    return {
      date,
      leaveType: lt,
      reason: clampString(reason, SCHEMA_LIMITS.DAY_REASON_MAX) || typeFallback,
      ...(matched?.status ? { status: matched.status } : {}),
    };
  });

  const dayLeaveTypes: LeaveCoverageDayType[] = normalized.map((d) => ({
    date: d.date,
    leaveType: d.leaveType,
    ...(d.status ? { status: d.status } : {}),
  }));

  const uniqueReasons = Array.from(new Set(normalized.map((d) => d.reason)));
  const synthesizedReason =
    clampString(fallbackReason, SCHEMA_LIMITS.REASON_MAX) ||
    (uniqueReasons.length === 1
      ? uniqueReasons[0]
      : clampString(
          normalized.map((d) => `${formatThaiShortDate(d.date)}: ${d.reason}`).join(' | '),
          SCHEMA_LIMITS.REASON_MAX
        )) ||
    effectiveFallbackReason;

  return {
    dayDetails: normalized,
    dayLeaveTypes,
    synthesizedReason,
    primaryLeaveType: normalized[0]?.leaveType || fallbackLeaveType,
  };
}

function buildQuotaDeltaUpdate(
  appData: UserProfile,
  deltas: Partial<Record<LeaveType, number>>
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (deltas.annual) {
    patch.annualUsed = Math.max(0, Math.min(120, (appData.annualUsed || 0) + deltas.annual));
  }
  if (deltas.sick) {
    patch.sickUsed = Math.max(0, Math.min(120, (appData.sickUsed || 0) + deltas.sick));
  }
  if (deltas.personal) {
    patch.personalUsed = Math.max(0, Math.min(60, (appData.personalUsed || 0) + deltas.personal));
  }
  if (deltas.training) {
    patch.trainingUsed = Math.max(0, Math.min(365, (appData.trainingUsed || 0) + deltas.training));
  }
  if (deltas.maternity) {
    patch.maternityUsed = Math.max(0, Math.min(180, (appData.maternityUsed || 0) + deltas.maternity));
  }
  if (deltas.ordination) {
    patch.ordinationUsed = Math.max(0, Math.min(120, (appData.ordinationUsed || 0) + deltas.ordination));
  }
  if (Object.keys(patch).length === 0) return null;
  patch.updatedAt = serverTimestamp();
  return patch;
}

export function enumerateDateSpan(startDate: string, endDate: string, maxDays = 90): string[] {
  if (!SCHEMA_LIMITS.DATE_PATTERN.test(startDate) || !SCHEMA_LIMITS.DATE_PATTERN.test(endDate)) {
    return [];
  }
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }

  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= end && dates.length <= maxDays) {
    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export async function getActiveReviewerUids(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'department_config', 'reviewers'));
    if (snap.exists()) {
      const data = snap.data() as { reviewerUids?: unknown };
      if (Array.isArray(data.reviewerUids)) {
        return data.reviewerUids
          .filter((id): id is string => typeof id === 'string' && SCHEMA_LIMITS.ID_PATTERN.test(id))
          .slice(0, 20);
      }
    }
    return [];
  } catch {
    return [];
  }
}

let activeSelfRegistrationPromise: Promise<void> | null = null;

export async function waitForPendingRegistration(): Promise<void> {
  if (activeSelfRegistrationPromise) {
    try {
      await activeSelfRegistrationPromise;
    } catch {
      // Registration failed and cleaned up; continue normally
    }
  }
}

export async function checkHasExistingProfile(uid: string): Promise<boolean> {
  await waitForPendingRegistration();
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfileAndContact(firebaseUser: User): Promise<{
  profile: UserProfile;
  contact: UserPrivateContact;
}> {
  await waitForPendingRegistration();
  const uid = firebaseUser.uid;
  const userDocRef = doc(db, 'users', uid);
  const contactDocRef = doc(db, 'users', uid, 'private', 'contact');
  const directoryDocRef = doc(db, 'staff_directory', uid);
  const isBootstrap =
    firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;

  let profile: UserProfile | null = null;
  try {
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  const reviewerUids = await getActiveReviewerUids();
  if (isBootstrap && !reviewerUids.includes(uid)) {
    reviewerUids.unshift(uid);
  }

  if (!profile) {
    const defaultRole: UserRole = isBootstrap ? 'admin' : 'staff';
    const displayName =
      clampString(
        firebaseUser.displayName || firebaseUser.email || 'เจ้าหน้าที่กลุ่มงานวิสัญญี',
        SCHEMA_LIMITS.NAME_MAX
      ) || 'เจ้าหน้าที่กลุ่มงานวิสัญญี';
    const position = isBootstrap
      ? 'หัวหน้ากลุ่มงาน / ผู้ดูแลระบบ'
      : 'พยาบาลวิสัญญี / เจ้าหน้าที่';

    const defaultEmpType: EmploymentType = 'civil_servant';
    const defaultTenure = 5;
    const defaults = getDefaultLeaveQuotasForEmployment(defaultEmpType, defaultTenure);
    const newProfile: Record<string, unknown> = {
      uid,
      displayName,
      position,
      departmentGroup: 'nurse_anesthetist' as DepartmentGroup,
      employmentType: defaultEmpType,
      role: defaultRole,
      serviceTenureYears: defaultTenure,
      annualQuota: defaults.annualQuota,
      annualCarryOver: 5,
      annualUsed: 0,
      sickQuota: defaults.sickQuota,
      sickUsed: 0,
      personalQuota: defaults.personalQuota,
      personalUsed: 0,
      authorizedReviewerUids: reviewerUids.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userDocRef, newProfile);
      await setDoc(directoryDocRef, {
        uid,
        displayName,
        position,
        departmentGroup: 'nurse_anesthetist',
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'login_roster', uid), {
        username: '',
        uid,
        displayName,
        position,
        departmentGroup: 'nurse_anesthetist',
        hasPasswordAccount: false,
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      if (isBootstrap) {
        await setDoc(doc(db, 'department_config', 'reviewers'), {
          reviewerUids: reviewerUids.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
      }
      const createdSnap = await getDoc(userDocRef);
      profile = createdSnap.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }
  } else {
    try {
      await setDoc(
        directoryDocRef,
        {
          uid,
          displayName: clampString(profile.displayName, SCHEMA_LIMITS.NAME_MAX),
          position: clampString(profile.position, SCHEMA_LIMITS.POSITION_MAX),
          departmentGroup: profile.departmentGroup,
          ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
          isActive: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const rawUname = profile.username ? normalizeUsername(profile.username) : '';
      const validUname =
        rawUname && SCHEMA_LIMITS.USERNAME_PATTERN.test(rawUname) ? rawUname : '';
      await setDoc(doc(db, 'login_roster', uid), {
        username: validUname,
        uid,
        displayName: clampString(profile.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
        position: clampString(profile.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
        departmentGroup: profile.departmentGroup,
        hasPasswordAccount: Boolean(validUname),
        isActive: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal sync
    }
  }

  let contact: UserPrivateContact | null = null;
  try {
    const contactSnap = await getDoc(contactDocRef);
    if (contactSnap.exists()) {
      contact = contactSnap.data() as UserPrivateContact;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/contact`);
  }

  if (!contact) {
    const newContact: Record<string, unknown> = {
      uid,
      email: clampString(firebaseUser.email || '', SCHEMA_LIMITS.EMAIL_MAX),
      phone: '',
      lineUserId: '',
      emailNotifyEnabled: true,
      lineNotifyEnabled: true,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(contactDocRef, newContact);
      const createdContact = await getDoc(contactDocRef);
      contact = createdContact.data() as UserPrivateContact;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/private/contact`);
    }
  }

  return { profile: profile!, contact: contact! };
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().slice(0, SCHEMA_LIMITS.USERNAME_MAX);
}

export async function signInWithUsernamePassword(
  usernameOrEmail: string,
  password: string
): Promise<User> {
  const cleaned = usernameOrEmail.trim().toLowerCase();
  if (!cleaned) {
    throw new Error('กรุณากรอกชื่อผู้ใช้งาน (Username)');
  }
  if (!password) {
    throw new Error('กรุณากรอกรหัสผ่าน');
  }

  let authEmail = cleaned;
  if (!cleaned.includes('@')) {
    if (
      cleaned.length < SCHEMA_LIMITS.USERNAME_MIN ||
      cleaned.length > SCHEMA_LIMITS.USERNAME_MAX ||
      !SCHEMA_LIMITS.USERNAME_PATTERN.test(cleaned)
    ) {
      throw new Error('รูปแบบชื่อผู้ใช้งานไม่ถูกต้อง (ใช้ตัวอักษรภาษาอังกฤษ a-z, ตัวเลข, ., _, -)');
    }
    const lookupSnap = await getDoc(doc(db, 'usernames', cleaned));
    if (!lookupSnap.exists()) {
      throw new Error('ไม่พบชื่อผู้ใช้งานนี้ในระบบ กรุณาติดต่อฝ่ายบุคคลหรือผู้ดูแลระบบเพื่อออกบัญชี');
    }
    const record = lookupSnap.data() as UsernameLookupRecord;
    authEmail = record.authEmail;
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, authEmail, password);
    return credential.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error('ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ผู้ดูแลระบบยังไม่ได้เปิดใช้งาน Email/Password Sign-in ใน Firebase Console (Authentication → Sign-in method)'
      );
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('มีการพยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่');
    }
    throw err;
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนดำเนินการเปลี่ยนรหัสผ่าน');
  }
  const usesPassword = user.providerData.some((p) => p.providerId === 'password');
  if (!usesPassword) {
    throw new Error(
      'บัญชีนี้เชื่อมต่อด้วย Google จึงจัดการรหัสผ่านผ่านบัญชี Google โดยตรง'
    );
  }
  if (!currentPassword) {
    throw new Error('กรุณากรอกรหัสผ่านปัจจุบัน');
  }
  if (newPassword.length < 6) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  if (currentPassword === newPassword) {
    throw new Error('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน');
  }

  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านใหม่ไม่ปลอดภัยเพียงพอ (ต้องมีอย่างน้อย 6 ตัวอักษร)');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('มีการลองเปลี่ยนรหัสผ่านหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่');
    }
    throw err;
  }
}

export async function requestPasswordReset(usernameOrEmail: string): Promise<string> {
  const cleaned = usernameOrEmail.trim().toLowerCase();
  if (!cleaned) {
    throw new Error('กรุณากรอกชื่อผู้ใช้งาน (Username) หรืออีเมลของคุณ');
  }

  let targetEmail = cleaned;
  if (!cleaned.includes('@')) {
    if (
      cleaned.length < SCHEMA_LIMITS.USERNAME_MIN ||
      cleaned.length > SCHEMA_LIMITS.USERNAME_MAX ||
      !SCHEMA_LIMITS.USERNAME_PATTERN.test(cleaned)
    ) {
      throw new Error('รูปแบบชื่อผู้ใช้งานไม่ถูกต้อง');
    }
    const lookupSnap = await getDoc(doc(db, 'usernames', cleaned));
    if (!lookupSnap.exists()) {
      throw new Error('ไม่พบชื่อผู้ใช้งานนี้ในระบบ');
    }
    const record = lookupSnap.data() as UsernameLookupRecord;
    targetEmail = record.authEmail;
  }

  if (targetEmail.endsWith(`@${STAFF_AUTH_EMAIL_DOMAIN}`)) {
    throw new Error(
      'บัญชี Username นี้ใช้ระบบออกรหัสผ่านโดยฝ่ายบุคคล/แอดมิน กรุณาติดต่อผู้ดูแลระบบเพื่อรีเซ็ตรหัสผ่าน หรือตั้งรหัสผ่านใหม่ในหน้าข้อมูลส่วนตัวหลังเข้าสู่ระบบ'
    );
  }

  const continueOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const actionCodeSettings = continueOrigin
    ? {
        url: `${continueOrigin}/?authAction=passwordResetDone`,
        handleCodeInApp: false,
      }
    : undefined;

  try {
    if (actionCodeSettings) {
      try {
        await sendPasswordResetEmail(auth, targetEmail, actionCodeSettings);
        return targetEmail;
      } catch (innerErr) {
        const innerCode = (innerErr as { code?: string })?.code || '';
        if (
          innerCode !== 'auth/unauthorized-continue-uri' &&
          innerCode !== 'auth/invalid-continue-uri'
        ) {
          throw innerErr;
        }
      }
    }
    await sendPasswordResetEmail(auth, targetEmail);
    return targetEmail;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/user-not-found') {
      throw new Error('ไม่พบบัญชีที่ใช้อีเมลนี้ในระบบ');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('มีการขอส่งลิงก์ตั้งรหัสผ่านใหม่หลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง');
    }
    throw err;
  }
}

export async function verifyResetActionCode(oobCode: string): Promise<string> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new Error('ไม่พบรหัสยืนยันการรีเซ็ตรหัสผ่านในลิงก์');
  }
  try {
    return await verifyPasswordResetCode(auth, cleanCode);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
      throw new Error(
        'ลิงก์ตั้งรหัสผ่านใหม่หมดอายุแล้ว (มีอายุ 1 ชั่วโมง) หรือถูกใช้งาน/เปิดตรวจสอบไปแล้ว กรุณากดขอลิงก์ใหม่อีกครั้ง'
      );
    }
    throw err;
  }
}

export async function completePasswordReset(
  oobCode: string,
  newPassword: string
): Promise<void> {
  const cleanCode = oobCode.trim();
  if (!cleanCode) {
    throw new Error('ไม่พบรหัสยืนยันการรีเซ็ตรหัสผ่าน');
  }
  if (newPassword.length < 6) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  try {
    await confirmPasswordReset(auth, cleanCode, newPassword);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
      throw new Error(
        'ลิงก์ตั้งรหัสผ่านใหม่หมดอายุแล้วหรือถูกใช้งานไปแล้ว กรุณากดขอลิงก์ใหม่อีกครั้ง'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านใหม่ไม่ปลอดภัยเพียงพอ (ต้องมีอย่างน้อย 6 ตัวอักษร)');
    }
    throw err;
  }
}

export async function claimOwnUsername(
  profile: UserProfile,
  rawUsername: string
): Promise<string> {
  const clean = normalizeUsername(rawUsername);
  if (
    clean.length < SCHEMA_LIMITS.USERNAME_MIN ||
    clean.length > SCHEMA_LIMITS.USERNAME_MAX ||
    !SCHEMA_LIMITS.USERNAME_PATTERN.test(clean)
  ) {
    throw new Error(
      `ชื่อผู้ใช้งานต้องมี ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร และใช้ได้เฉพาะ a-z, 0-9, จุด (.), _ หรือ -`
    );
  }

  const usernameRef = doc(db, 'usernames', clean);
  const existing = await getDoc(usernameRef);
  if (existing.exists() && (existing.data() as UsernameLookupRecord).uid !== profile.uid) {
    throw new Error(`ชื่อผู้ใช้งาน "${clean}" ถูกใช้งานโดยบุคลากรท่านอื่นแล้ว`);
  }

  const prevClean = profile.username ? normalizeUsername(profile.username) : '';
  const authEmail =
    auth.currentUser?.email || `${clean}@${STAFF_AUTH_EMAIL_DOMAIN}`;

  try {
    const safeName = clampString(profile.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่';
    const safePos = clampString(profile.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่';
    const batch = writeBatch(db);
    batch.set(usernameRef, {
      username: clean,
      authEmail,
      uid: profile.uid,
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'login_roster', profile.uid), {
      username: clean,
      uid: profile.uid,
      displayName: safeName,
      position: safePos,
      departmentGroup: profile.departmentGroup,
      hasPasswordAccount: true,
      isActive: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', profile.uid), {
      username: clean,
      updatedAt: serverTimestamp(),
    });
    if (prevClean && prevClean !== clean && SCHEMA_LIMITS.USERNAME_PATTERN.test(prevClean)) {
      batch.delete(doc(db, 'usernames', prevClean));
      if (prevClean !== profile.uid) {
        batch.delete(doc(db, 'login_roster', prevClean));
      }
    }
    await batch.commit();
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `usernames/${clean}`);
  }
}

export async function updateOwnProfileInfo(
  uid: string,
  updates: {
    displayName: string;
    position: string;
    departmentGroup: DepartmentGroup;
    employmentType: EmploymentType;
    serviceTenureYears?: number;
    username?: string;
  }
): Promise<void> {
  const safeName = clampString(updates.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่';
  const safePos = clampString(updates.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่';
  const safeTenure =
    updates.serviceTenureYears !== undefined
      ? Math.max(0, Math.min(50, Math.round(Number(updates.serviceTenureYears) || 0)))
      : undefined;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: safeName,
      position: safePos,
      departmentGroup: updates.departmentGroup,
      employmentType: updates.employmentType,
      ...(safeTenure !== undefined ? { serviceTenureYears: safeTenure } : {}),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'staff_directory', uid),
      {
        uid,
        displayName: safeName,
        position: safePos,
        departmentGroup: updates.departmentGroup,
        isActive: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    const rawUname = updates.username ? normalizeUsername(updates.username) : '';
    const validUname =
      rawUname && SCHEMA_LIMITS.USERNAME_PATTERN.test(rawUname) ? rawUname : '';
    batch.set(doc(db, 'login_roster', uid), {
      username: validUname,
      uid,
      displayName: safeName,
      position: safePos,
      departmentGroup: updates.departmentGroup,
      hasPasswordAccount: Boolean(validUname),
      isActive: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateOwnContactSettings(
  uid: string,
  updates: {
    email: string;
    phone: string;
    lineUserId: string;
    emailNotifyEnabled: boolean;
    lineNotifyEnabled: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/private/contact`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'contact'), {
      email: clampString(updates.email, SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(updates.phone, SCHEMA_LIMITS.PHONE_MAX),
      lineUserId: clampString(updates.lineUserId, SCHEMA_LIMITS.LINE_ID_MAX),
      emailNotifyEnabled: Boolean(updates.emailNotifyEnabled),
      lineNotifyEnabled: Boolean(updates.lineNotifyEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ParsedApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  isHtmlOrNonJson: boolean;
  rawText: string;
}

export async function parseApiJsonResponse<T = Record<string, unknown>>(
  resp: Response
): Promise<ParsedApiResult<T>> {
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const rawText = await resp.text().catch(() => '');
  const trimmed = rawText.trim();
  const looksHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<') ||
    /^<!doctype/i.test(trimmed);

  if (!trimmed || looksHtml) {
    return {
      ok: resp.ok,
      status: resp.status,
      data: null,
      isHtmlOrNonJson: true,
      rawText,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      ok: resp.ok,
      status: resp.status,
      data: parsed,
      isHtmlOrNonJson: false,
      rawText,
    };
  } catch {
    return {
      ok: resp.ok,
      status: resp.status,
      data: null,
      isHtmlOrNonJson: true,
      rawText,
    };
  }
}

export async function uploadLeaveAttachment(file: File): Promise<{ name: string; url: string }> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('ขนาดไฟล์ต้องไม่เกิน 2 MB');
  }
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.readAsDataURL(file);
  });

  const idToken = await auth.currentUser?.getIdToken();
  const resp = await fetch('/api/attachments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type,
      base64Data,
    }),
  });

  const parsed = await parseApiJsonResponse<{ ok?: boolean; name?: string; url?: string; error?: string }>(resp);
  if (parsed.isHtmlOrNonJson) {
    throw new Error('ไม่พบบริการอัปโหลดเอกสารแนบบนเซิร์ฟเวอร์ (หากใช้งานผ่านลิงก์ Static เช่น GitHub Pages จำเป็นต้องเปิดผ่านเซิร์ฟเวอร์หลัก)');
  }
  const data = parsed.data;
  if (!parsed.ok || !data?.url) {
    throw new Error(data?.error || 'อัปโหลดเอกสารแนบไม่สำเร็จ');
  }
  return {
    name: clampString(data.name || file.name, SCHEMA_LIMITS.ATTACHMENT_NAME_MAX),
    url: clampString(data.url, SCHEMA_LIMITS.ATTACHMENT_URL_MAX),
  };
}

const ALLOWED_PROFILE_PHOTO_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const COMPACT_DATA_URL_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function isSupportedProfilePhotoFile(file: File): boolean {
  if (file.type && ALLOWED_PROFILE_PHOTO_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });
}

async function optimizeProfilePhotoForUpload(
  file: File
): Promise<{ dataUrl: string; mimeType: string; fileName: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('ไม่สามารถประมวลผลไฟล์รูปภาพได้'));
      el.src = objectUrl;
    });

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
      throw new Error('ไฟล์รูปภาพไม่ถูกต้องหรือเสียหาย');
    }

    const attempts: Array<{ maxSide: number; quality: number }> = [
      { maxSide: 280, quality: 0.84 },
      { maxSide: 256, quality: 0.74 },
      { maxSide: 224, quality: 0.66 },
      { maxSide: 192, quality: 0.6 },
      { maxSide: 160, quality: 0.54 },
    ];

    let bestDataUrl = '';
    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxSide / Math.max(srcWidth, srcHeight));
      const targetWidth = Math.max(1, Math.round(srcWidth * scale));
      const targetHeight = Math.max(1, Math.round(srcHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
      bestDataUrl = candidate;
      if (candidate.length <= SCHEMA_LIMITS.PHOTO_URL_MAX - 2000) {
        break;
      }
    }

    if (!COMPACT_DATA_URL_PATTERN.test(bestDataUrl)) {
      throw new Error('ไม่สามารถแปลงรูปโปรไฟล์เป็น JPEG ได้');
    }

    const safeBaseName = (file.name || 'avatar').replace(/\.[^/.]+$/, '');
    return {
      dataUrl: bestDataUrl,
      mimeType: 'image/jpeg',
      fileName: `${safeBaseName || 'avatar'}.jpg`,
    };
  } catch {
    if (file.size <= 2 * 1024 * 1024) {
      const fallbackUrl = await readFileAsDataUrl(file);
      return {
        dataUrl: fallbackUrl,
        mimeType: file.type || 'image/jpeg',
        fileName: file.name || 'avatar.jpg',
      };
    }
    throw new Error('ไม่สามารถประมวลผลไฟล์รูปภาพขนาดใหญ่ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WEBP อื่น');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProfilePhoto(file: File): Promise<string> {
  if (!isSupportedProfilePhotoFile(file)) {
    throw new Error('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('ขนาดไฟล์รูปภาพต้นฉบับต้องไม่เกิน 20 MB');
  }

  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนอัปโหลดรูปโปรไฟล์');
  }

  const optimized = await optimizeProfilePhotoForUpload(file);

  try {
    const resp = await fetch('/api/profile-photo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        fileName: optimized.fileName,
        mimeType: optimized.mimeType,
        base64Data: optimized.dataUrl,
      }),
    });

    const parsed = await parseApiJsonResponse<{ ok?: boolean; url?: string; error?: string }>(resp);
    if (parsed.ok && parsed.data?.url) {
      return clampString(parsed.data.url, SCHEMA_LIMITS.PHOTO_URL_MAX);
    }

    // Real server-side validation/auth JSON error (400/401/403) should surface directly
    const isFallbackStatus =
      parsed.isHtmlOrNonJson ||
      parsed.status === 404 ||
      parsed.status === 405 ||
      parsed.status === 502 ||
      parsed.status === 503 ||
      parsed.status >= 500;

    if (!isFallbackStatus && parsed.data?.error) {
      throw new Error(parsed.data.error);
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !(err instanceof TypeError) &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // Seamless fallback for static hosting (e.g., GitHub Pages) or unavailable /api proxy:
  // store the compact resized JPEG Data URL directly within the strict Firestore photoUrl limit.
  if (
    optimized.dataUrl.length <= SCHEMA_LIMITS.PHOTO_URL_MAX &&
    COMPACT_DATA_URL_PATTERN.test(optimized.dataUrl)
  ) {
    return optimized.dataUrl;
  }

  throw new Error('ไฟล์รูปภาพยังมีขนาดใหญ่เกินกำหนด กรุณาเลือกรูปภาพที่มีความละเอียดเล็กลง');
}

export async function updateOwnProfilePhoto(uid: string, photoUrl: string): Promise<void> {
  const trimmed = photoUrl.trim();
  const safePhotoUrl = trimmed.startsWith('data:image/')
    ? trimmed
    : clampString(trimmed, SCHEMA_LIMITS.ATTACHMENT_URL_MAX);

  if (
    trimmed.startsWith('data:image/') &&
    (safePhotoUrl.length > SCHEMA_LIMITS.PHOTO_URL_MAX || !COMPACT_DATA_URL_PATTERN.test(safePhotoUrl))
  ) {
    throw new Error('ข้อมูลรูปโปรไฟล์ไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด');
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      photoUrl: safePhotoUrl,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'staff_directory', uid),
      {
        photoUrl: safePhotoUrl,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function openAuthenticatedAttachment(attachmentUrl: string): Promise<void> {
  const idToken = await auth.currentUser?.getIdToken();
  const resp = await fetch(attachmentUrl, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  if (!resp.ok) {
    throw new Error('ไม่สามารถเปิดดูเอกสารแนบได้');
  }
  const blob = await resp.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}

class BusinessValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessValidationError';
  }
}

export async function submitLeaveRequest(params: {
  profile: UserProfile;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  totalDays: number;
  dayPortion?: DayPortion;
  reason: string;
  substituteUid: string;
  substituteName: string;
  contactDuringLeave: string;
  attachmentName: string;
  attachmentUrl: string;
  notifyEmail: boolean;
  notifyLine: boolean;
  bookingDeadlines?: BookingDeadlinesConfig;
}): Promise<string> {
  const hasExplicitDates = Array.isArray(params.selectedDates) && params.selectedDates.length > 0;
  if (hasExplicitDates && params.selectedDates!.length > MAX_MULTI_BOOKING_DATES) {
    throw new Error(`สามารถเลือกวันแบบไม่ติดกันได้สูงสุด ${MAX_MULTI_BOOKING_DATES} วันต่อ 1 คำขอ`);
  }
  const dates = hasExplicitDates
    ? normalizeSelectedDates(params.selectedDates!, MAX_MULTI_BOOKING_DATES)
    : enumerateDateSpan(params.startDate, params.endDate, 90);
  if (dates.length === 0) {
    throw new Error('กรุณาเลือกวันที่ที่ต้องการขอลา/ขอหยุดให้ถูกต้อง');
  }
  if (dates.length > 90) {
    throw new Error('การยื่นคำขอลา 1 ครั้งต้องมีระยะเวลาไม่เกิน 90 วันปฏิทิน');
  }
  const effectiveStartDate = dates[0];
  const effectiveEndDate = dates[dates.length - 1];

  const { dayDetails, dayLeaveTypes, synthesizedReason, primaryLeaveType } = sanitizeDayDetails(
    dates,
    params.leaveType,
    params.reason,
    params.dayDetails
  );

  let activeDeadlines = params.bookingDeadlines;
  if (!activeDeadlines) {
    try {
      const dlSnap = await getDoc(doc(db, 'department_config', 'booking_deadlines'));
      activeDeadlines = dlSnap.exists()
        ? (dlSnap.data() as BookingDeadlinesConfig)
        : DEFAULT_BOOKING_DEADLINES;
    } catch {
      activeDeadlines = DEFAULT_BOOKING_DEADLINES;
    }
  }

  const nowDate = new Date();
  for (const d of dates) {
    const dayType = resolveDayLeaveType({ leaveType: primaryLeaveType, dayDetails }, d);
    const evalResult = evaluateBookingDeadline(d, dayType, activeDeadlines, nowDate);
    if (!evalResult.allowed) {
      throw new BusinessValidationError(evalResult.reasonIfBlocked);
    }
  }

  const requestId = generateSafeId('lr');
  const reviewerUids = await getActiveReviewerUids();
  const mergedReviewers = Array.from(
    new Set([...(params.profile.authorizedReviewerUids || []), ...reviewerUids])
  ).slice(0, 20);

  const safeSubUid = clampString(params.substituteUid, SCHEMA_LIMITS.ID_MAX);
  const substituteStatus: SubstituteStatus = safeSubUid ? 'pending_acceptance' : 'none';
  const effectivePortion: DayPortion =
    dates.length === 1 && (params.dayPortion === 'morning' || params.dayPortion === 'afternoon')
      ? params.dayPortion
      : 'full';
  const effectiveTotalDays =
    effectivePortion === 'full'
      ? Math.max(0.5, Math.min(180, Number(params.totalDays) || dates.length))
      : 0.5;

  const storedSelectedDates = dates.length <= MAX_MULTI_BOOKING_DATES ? { selectedDates: dates } : {};
  const storedDayDetails = dayDetails ? { dayDetails } : {};
  const storedDayLeaveTypes = dayLeaveTypes ? { dayLeaveTypes } : {};

  const payload: Record<string, unknown> = {
    requestId,
    applicantUid: params.profile.uid,
    applicantName: clampString(params.profile.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
    applicantPosition: clampString(params.profile.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
    departmentGroup: params.profile.departmentGroup,
    leaveType: primaryLeaveType,
    startDate: effectiveStartDate,
    endDate: effectiveEndDate,
    ...storedSelectedDates,
    ...storedDayDetails,
    totalDays: effectiveTotalDays,
    dayPortion: effectivePortion,
    reason: synthesizedReason,
    substituteUid: safeSubUid,
    substituteName: clampString(params.substituteName, SCHEMA_LIMITS.NAME_MAX),
    substituteStatus,
    contactDuringLeave: clampString(params.contactDuringLeave, SCHEMA_LIMITS.CONTACT_LEAVE_MAX),
    attachmentName: clampString(params.attachmentName, SCHEMA_LIMITS.ATTACHMENT_NAME_MAX),
    attachmentUrl: clampString(params.attachmentUrl, SCHEMA_LIMITS.ATTACHMENT_URL_MAX),
    status: 'pending',
    supervisorNote: '',
    reviewedByUid: '',
    reviewedByName: '',
    notifyEmail: Boolean(params.notifyEmail),
    notifyLine: Boolean(params.notifyLine),
    notificationStatus: 'pending' as NotificationStatus,
    authorizedReviewerUids: mergedReviewers,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const coveragePayload: Record<string, unknown> = {
    requestId,
    createdByUid: params.profile.uid,
    applicantName: clampString(params.profile.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
    departmentGroup: params.profile.departmentGroup,
    leaveType: primaryLeaveType,
    startDate: effectiveStartDate,
    endDate: effectiveEndDate,
    ...storedSelectedDates,
    ...storedDayLeaveTypes,
    dayPortion: effectivePortion,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      // Read all daily count docs BEFORE any writes
      const countRefs = dates.map((d) => doc(db, 'daily_leave_counts', d));
      const countSnaps = await Promise.all(countRefs.map((ref) => tx.get(ref)));

      const fullDates: string[] = [];
      const currentCounts: number[] = countSnaps.map((snap, idx) => {
        const count = snap.exists() ? Number((snap.data() as DailyLeaveCount).count || 0) : 0;
        if (count >= DAILY_LEAVE_HARD_CAP) {
          fullDates.push(dates[idx]);
        }
        return count;
      });

      if (fullDates.length > 0) {
        throw new BusinessValidationError(
          `ไม่สามารถจองวันลาได้ เนื่องจากวันที่ ${fullDates.join(', ')} มีผู้จองวันลาครบ ${DAILY_LEAVE_HARD_CAP} คนแล้ว`
        );
      }

      dates.forEach((d, idx) => {
        const ref = countRefs[idx];
        const nextCount = currentCounts[idx] + 1;
        tx.set(ref, {
          date: d,
          count: nextCount,
          updatedAt: serverTimestamp(),
        });
      });

      tx.set(doc(db, 'leave_requests', requestId), payload);
      tx.set(doc(db, 'leave_coverage', requestId), coveragePayload);
    });

    // Fire-and-forget supervisor/admin notification for new request
    void (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) return;
        await fetch('/api/notify-leave-submitted', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            requestId,
            applicantName: clampString(params.profile.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
            departmentGroup: params.profile.departmentGroup,
            leaveTypeLabel: formatRequestLeaveTypeSummary({
              leaveType: primaryLeaveType,
              startDate: effectiveStartDate,
              endDate: effectiveEndDate,
              selectedDates: dates.length <= MAX_MULTI_BOOKING_DATES ? dates : undefined,
              dayDetails,
            }),
            dateSummary: formatRequestDateSummary(
              {
                startDate: effectiveStartDate,
                endDate: effectiveEndDate,
                selectedDates: dates.length <= MAX_MULTI_BOOKING_DATES ? dates : undefined,
              },
              6
            ),
            totalDays: effectiveTotalDays,
            reason: synthesizedReason,
            substituteName: clampString(params.substituteName, SCHEMA_LIMITS.NAME_MAX),
          }),
        });
      } catch {
        // Non-blocking alert failure must never affect saved booking
      }
    })();

    return requestId;
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `leave_requests/${requestId}`);
  }
}

export async function respondToSubstituteRequest(
  requestId: string,
  response: 'accepted' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'leave_requests', requestId), {
      substituteStatus: response,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${requestId}`);
  }
}

export async function cancelOwnLeaveRequest(requestId: string): Promise<void> {
  const reqRef = doc(db, 'leave_requests', requestId);
  const covRef = doc(db, 'leave_coverage', requestId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new BusinessValidationError('ไม่พบคำขอลาในระบบ');
      }
      const reqData = reqSnap.data() as LeaveRequest;
      if (reqData.status !== 'pending') {
        throw new BusinessValidationError('สามารถยกเลิกได้เฉพาะคำขอที่ยังรอพิจารณาเท่านั้น');
      }

      const covSnap = await tx.get(covRef);
      const dates = resolveRequestDates(reqData, 90);
      const countRefs = dates.map((d) => doc(db, 'daily_leave_counts', d));
      const countSnaps = await Promise.all(countRefs.map((r) => tx.get(r)));

      tx.update(reqRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      if (covSnap.exists()) {
        tx.update(covRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }

      countSnaps.forEach((snap, idx) => {
        if (snap.exists()) {
          const prev = Number((snap.data() as DailyLeaveCount).count || 0);
          tx.update(countRefs[idx], {
            count: Math.max(0, prev - 1),
            updatedAt: serverTimestamp(),
          });
        }
      });
    });
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${requestId}`);
  }
}

export async function reviewLeaveRequest(params: {
  request: LeaveRequest;
  reviewer: UserProfile;
  decision: 'approved' | 'rejected';
  supervisorNote: string;
  dayDecisions?: Record<string, 'approved' | 'rejected'>;
}): Promise<{
  emailSent: boolean;
  lineSent: boolean;
  details: string;
  notificationStatus: NotificationStatus;
  finalStatus: 'approved' | 'rejected';
  approvedCount: number;
  rejectedCount: number;
}> {
  const requestRef = doc(db, 'leave_requests', params.request.requestId);
  const coverageRef = doc(db, 'leave_coverage', params.request.requestId);
  const applicantRef = doc(db, 'users', params.request.applicantUid);
  const safeNote = clampString(params.supervisorNote, SCHEMA_LIMITS.NOTE_MAX);

  let outcomeFinalStatus: 'approved' | 'rejected' = params.decision;
  let outcomeApprovedEntries: LeaveDayDetail[] = [];
  let outcomeRejectedEntries: LeaveDayDetail[] = [];
  let outcomeDecidedEntries: LeaveDayDetail[] = [];
  let outcomeEffectiveTotalDays = params.request.totalDays || 1;
  let outcomeLeaveTypeSummary = formatRequestLeaveTypeSummary(params.request);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(requestRef);
      if (!reqSnap.exists()) {
        throw new BusinessValidationError('ไม่พบรายการคำขอลาในระบบ');
      }
      const reqData = reqSnap.data() as LeaveRequest;
      if (reqData.status !== 'pending') {
        throw new BusinessValidationError('คำขอนี้ได้รับการพิจารณาไปแล้ว');
      }

      const rawEntries = resolveDayEntries(reqData, 90);
      const decidedEntries: LeaveDayDetail[] = rawEntries.map((entry) => {
        const chosen = params.dayDecisions?.[entry.date] || params.decision;
        const statusVal: DayApprovalStatus = chosen === 'rejected' ? 'rejected' : 'approved';
        const fallbackReason =
          LEAVE_TYPE_SHORT_CODES[entry.leaveType]?.shortLabel || 'ลาราชการ';
        return {
          date: entry.date,
          leaveType: entry.leaveType,
          reason:
            clampString(entry.reason || reqData.reason || fallbackReason, SCHEMA_LIMITS.DAY_REASON_MAX) ||
            fallbackReason,
          status: statusVal,
        };
      });

      const approvedEntries = decidedEntries.filter((d) => d.status === 'approved');
      const rejectedEntries = decidedEntries.filter((d) => d.status === 'rejected');
      const finalStatus: 'approved' | 'rejected' =
        approvedEntries.length > 0 ? 'approved' : 'rejected';

      const covSnap = await tx.get(coverageRef);
      const appSnap = finalStatus === 'approved' ? await tx.get(applicantRef) : null;
      const applicantData =
        appSnap && appSnap.exists() ? (appSnap.data() as UserProfile) : null;

      // Release daily_leave_counts slots for rejected dates (all dates if fully rejected, or rejected subset if partial)
      const datesToRelease =
        finalStatus === 'rejected'
          ? resolveRequestDates(reqData, 90)
          : rejectedEntries.map((d) => d.date);
      const countRefs = datesToRelease.map((d) => doc(db, 'daily_leave_counts', d));
      const countSnaps = await Promise.all(countRefs.map((r) => tx.get(r)));

      let effectiveTotalDays = Math.max(0.5, Number(reqData.totalDays) || rawEntries.length || 1);
      if (finalStatus === 'approved' && rejectedEntries.length > 0) {
        const portionForCalc: DayPortion =
          approvedEntries.length === 1 && (reqData.dayPortion === 'morning' || reqData.dayPortion === 'afternoon')
            ? reqData.dayPortion
            : 'full';
        const calc = calculateMixedDaysForEntries(
          approvedEntries,
          DEFAULT_THAI_HOLIDAYS,
          false,
          portionForCalc
        );
        effectiveTotalDays =
          calc.workingDays > 0
            ? calc.workingDays
            : portionForCalc === 'full'
            ? approvedEntries.length
            : 0.5;
      }

      const canPersistDayDetails =
        decidedEntries.length > 0 && decidedEntries.length <= MAX_MULTI_BOOKING_DATES;

      const reqUpdatePayload: Record<string, unknown> = {
        status: finalStatus,
        ...(canPersistDayDetails ? { dayDetails: decidedEntries } : {}),
        totalDays: Math.max(0.5, Math.min(180, effectiveTotalDays)),
        supervisorNote: safeNote,
        reviewedByUid: params.reviewer.uid,
        reviewedByName: clampString(params.reviewer.displayName, SCHEMA_LIMITS.NAME_MAX),
        reviewedAt: serverTimestamp(),
        notificationStatus: 'pending',
        updatedAt: serverTimestamp(),
      };

      tx.update(requestRef, reqUpdatePayload);

      if (covSnap.exists()) {
        const covDayTypes: LeaveCoverageDayType[] = decidedEntries.map((d) => ({
          date: d.date,
          leaveType: d.leaveType,
          status: d.status,
        }));
        tx.update(coverageRef, {
          status: finalStatus,
          ...(canPersistDayDetails ? { dayLeaveTypes: covDayTypes } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      countSnaps.forEach((snap, idx) => {
        if (snap.exists()) {
          const prev = Number((snap.data() as DailyLeaveCount).count || 0);
          tx.update(countRefs[idx], {
            count: Math.max(0, prev - 1),
            updatedAt: serverTimestamp(),
          });
        }
      });

      if (finalStatus === 'approved' && applicantData) {
        const usageByType = computeQuotaUsageByType(
          {
            ...reqData,
            dayDetails: canPersistDayDetails ? decidedEntries : reqData.dayDetails,
            totalDays: effectiveTotalDays,
          },
          DEFAULT_THAI_HOLIDAYS
        );
        const quotaPatch = buildQuotaDeltaUpdate(applicantData, usageByType);
        if (quotaPatch) {
          tx.update(applicantRef, quotaPatch);
        }
      }

      outcomeFinalStatus = finalStatus;
      outcomeApprovedEntries = approvedEntries;
      outcomeRejectedEntries = rejectedEntries;
      outcomeDecidedEntries = decidedEntries;
      outcomeEffectiveTotalDays = effectiveTotalDays;
      outcomeLeaveTypeSummary = formatRequestLeaveTypeSummary({
        leaveType: reqData.leaveType,
        startDate: reqData.startDate,
        endDate: reqData.endDate,
        selectedDates: reqData.selectedDates,
        dayDetails: canPersistDayDetails ? decidedEntries : reqData.dayDetails,
      });
    });
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${params.request.requestId}`);
  }

  let recipientEmail = '';
  let recipientLineUserId = '';
  let allowEmail = params.request.notifyEmail;
  let allowLine = params.request.notifyLine;

  try {
    const contactSnap = await getDoc(
      doc(db, 'users', params.request.applicantUid, 'private', 'contact')
    );
    if (contactSnap.exists()) {
      const contact = contactSnap.data() as UserPrivateContact;
      recipientEmail = contact.email || '';
      recipientLineUserId = contact.lineUserId || '';
      allowEmail = allowEmail && contact.emailNotifyEnabled;
      allowLine = allowLine && contact.lineNotifyEnabled;
    }
  } catch {
    // Non-fatal fallback
  }

  let emailSent = false;
  let lineSent = false;
  let details = 'ผู้ขอปิดรับการแจ้งเตือนอัตโนมัติ';
  let notificationStatus: NotificationStatus = 'skipped';

  const approvedDates = outcomeApprovedEntries.map((d) => d.date);
  const rejectedDates = outcomeRejectedEntries.map((d) => d.date);
  const perDaySummaryLines = outcomeDecidedEntries.map((d) => {
    const code = LEAVE_TYPE_SHORT_CODES[d.leaveType]?.code || d.leaveType;
    const label = LEAVE_TYPE_SHORT_CODES[d.leaveType]?.shortLabel || LEAVE_TYPE_LABELS[d.leaveType];
    const decisionTh = d.status === 'rejected' ? 'ไม่อนุมัติ' : 'อนุมัติ';
    return `${formatThaiShortDate(d.date)} (${code} · ${label}): ${decisionTh}`;
  });

  if (allowEmail || allowLine) {
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/notify-leave-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          status: outcomeFinalStatus,
          recipientName: params.request.applicantName,
          recipientEmail,
          recipientLineUserId,
          leaveType: params.request.leaveType,
          leaveTypeLabelOverride: outcomeLeaveTypeSummary,
          startDate: params.request.startDate,
          endDate: params.request.endDate,
          totalDays: outcomeEffectiveTotalDays,
          reviewerName: params.reviewer.displayName,
          supervisorNote: safeNote,
          notifyEmail: allowEmail,
          notifyLine: allowLine,
          approvedDates,
          rejectedDates,
          perDaySummaryLines,
        }),
      });

      const parsed = await parseApiJsonResponse<{
        emailSent: boolean;
        lineSent: boolean;
        details: string;
      }>(resp);

      if (parsed.ok && parsed.data) {
        const result = parsed.data;
        emailSent = Boolean(result.emailSent);
        lineSent = Boolean(result.lineSent);
        details = result.details || 'ดำเนินการส่งแจ้งเตือนแล้ว';
        if (emailSent && lineSent) {
          notificationStatus = 'sent';
        } else if (emailSent || lineSent) {
          notificationStatus = 'partial';
        } else {
          notificationStatus = 'failed';
        }
      } else {
        details = `เซิร์ฟเวอร์แจ้งเตือนตอบกลับ HTTP ${resp.status}`;
        notificationStatus = 'failed';
      }
    } catch (err) {
      details = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อบริการแจ้งเตือนได้';
      notificationStatus = 'failed';
    }
  }

  try {
    await updateDoc(requestRef, {
      notificationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${params.request.requestId}`);
  }

  const logId = generateSafeId('nlog');
  try {
    await setDoc(doc(db, 'notification_logs', logId), {
      logId,
      leaveRequestId: params.request.requestId,
      recipientUid: params.request.applicantUid,
      recipientName: clampString(params.request.applicantName, SCHEMA_LIMITS.NAME_MAX),
      emailSent,
      lineSent,
      deliveryDetail: clampString(details, 400),
      dispatchedByUid: params.reviewer.uid,
      authorizedReviewerUids: params.request.authorizedReviewerUids.slice(0, 20),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notification_logs/${logId}`);
  }

  const auditActionText =
    outcomeFinalStatus === 'approved' && outcomeRejectedEntries.length > 0
      ? `อนุมัติบางส่วน (อนุมัติ ${outcomeApprovedEntries.length} วัน · ไม่อนุมัติ ${outcomeRejectedEntries.length} วัน)`
      : outcomeFinalStatus === 'approved'
      ? 'อนุมัติ'
      : 'ไม่อนุมัติ';

  await writeAuditLog({
    actorUid: params.reviewer.uid,
    actorName: params.reviewer.displayName,
    action: outcomeFinalStatus === 'approved' ? 'leave_approve' : 'leave_reject',
    targetType: 'leave_request',
    targetId: params.request.requestId,
    summary: `${auditActionText}ใบลาของ ${params.request.applicantName} (${params.request.startDate}–${params.request.endDate}, อนุมัติ ${outcomeEffectiveTotalDays} วัน)`,
    reviewerUids: params.request.authorizedReviewerUids,
  });

  return {
    emailSent,
    lineSent,
    details,
    notificationStatus,
    finalStatus: outcomeFinalStatus,
    approvedCount: outcomeApprovedEntries.length,
    rejectedCount: outcomeRejectedEntries.length,
  };
}

export async function updateStaffQuotaAndRole(params: {
  targetUser: UserProfile;
  allUsers: UserProfile[];
  updates: {
    displayName: string;
    position: string;
    departmentGroup: DepartmentGroup;
    employmentType: EmploymentType;
    role: UserRole;
    serviceTenureYears?: number;
    annualQuota: number;
    annualCarryOver: number;
    annualUsed: number;
    sickQuota: number;
    sickUsed: number;
    personalQuota: number;
    personalUsed: number;
    trainingUsed?: number;
    maternityUsed?: number;
    ordinationUsed?: number;
  };
}): Promise<void> {
  const reviewerUids = Array.from(
    new Set(
      params.allUsers
        .map((u) => (u.uid === params.targetUser.uid ? { ...u, role: params.updates.role } : u))
        .filter((u) => u.role === 'supervisor' || u.role === 'hr' || u.role === 'admin')
        .map((u) => u.uid)
    )
  ).slice(0, 20);

  const path = `users/${params.targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.targetUser.uid), {
      displayName: clampString(params.updates.displayName, SCHEMA_LIMITS.NAME_MAX),
      position: clampString(params.updates.position, SCHEMA_LIMITS.POSITION_MAX),
      departmentGroup: params.updates.departmentGroup,
      employmentType: params.updates.employmentType,
      role: params.updates.role,
      ...(params.updates.serviceTenureYears !== undefined
        ? {
            serviceTenureYears: Math.max(
              0,
              Math.min(50, Math.round(Number(params.updates.serviceTenureYears) || 0))
            ),
          }
        : {}),
      annualQuota: Math.max(0, Math.min(60, Number(params.updates.annualQuota) || 0)),
      annualCarryOver: Math.max(0, Math.min(60, Number(params.updates.annualCarryOver) || 0)),
      annualUsed: Math.max(0, Math.min(120, Number(params.updates.annualUsed) || 0)),
      sickQuota: Math.max(0, Math.min(120, Number(params.updates.sickQuota) || 0)),
      sickUsed: Math.max(0, Math.min(120, Number(params.updates.sickUsed) || 0)),
      personalQuota: Math.max(0, Math.min(60, Number(params.updates.personalQuota) || 0)),
      personalUsed: Math.max(0, Math.min(60, Number(params.updates.personalUsed) || 0)),
      ...(params.updates.trainingUsed !== undefined
        ? { trainingUsed: Math.max(0, Math.min(365, Number(params.updates.trainingUsed) || 0)) }
        : {}),
      ...(params.updates.maternityUsed !== undefined
        ? { maternityUsed: Math.max(0, Math.min(180, Number(params.updates.maternityUsed) || 0)) }
        : {}),
      ...(params.updates.ordinationUsed !== undefined
        ? { ordinationUsed: Math.max(0, Math.min(120, Number(params.updates.ordinationUsed) || 0)) }
        : {}),
      authorizedReviewerUids: reviewerUids,
      updatedAt: serverTimestamp(),
    });

    // Propagate updated reviewer list across all staff docs so newly promoted supervisors/HR can list
    params.allUsers.forEach((other) => {
      if (other.uid !== params.targetUser.uid) {
        batch.update(doc(db, 'users', other.uid), {
          authorizedReviewerUids: reviewerUids,
          updatedAt: serverTimestamp(),
        });
      }
    });

    batch.set(
      doc(db, 'staff_directory', params.targetUser.uid),
      {
        uid: params.targetUser.uid,
        displayName: clampString(params.updates.displayName, SCHEMA_LIMITS.NAME_MAX),
        position: clampString(params.updates.position, SCHEMA_LIMITS.POSITION_MAX),
        departmentGroup: params.updates.departmentGroup,
        ...(params.targetUser.photoUrl ? { photoUrl: params.targetUser.photoUrl } : {}),
        isActive: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    const rawUname = params.targetUser.username
      ? normalizeUsername(params.targetUser.username)
      : '';
    const validUname =
      rawUname && SCHEMA_LIMITS.USERNAME_PATTERN.test(rawUname) ? rawUname : '';
    batch.set(doc(db, 'login_roster', params.targetUser.uid), {
      username: validUname,
      uid: params.targetUser.uid,
      displayName: clampString(params.updates.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      position: clampString(params.updates.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
      departmentGroup: params.updates.departmentGroup,
      hasPasswordAccount: Boolean(validUname),
      isActive: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'department_config', 'reviewers'), {
      reviewerUids,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Sync admins registry if admin is promoting/demoting an admin
    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      if (params.updates.role === 'admin' && params.targetUser.role !== 'admin') {
        try {
          const contactSnap = await getDoc(doc(db, 'users', params.targetUser.uid, 'private', 'contact'));
          const targetEmail = contactSnap.exists()
            ? String((contactSnap.data() as UserPrivateContact).email || '')
            : `${params.targetUser.uid}@surinhospital.go.th`;
          await setDoc(doc(db, 'admins', params.targetUser.uid), {
            uid: params.targetUser.uid,
            email: clampString(targetEmail || 'staff@surinhospital.go.th', SCHEMA_LIMITS.EMAIL_MAX),
            grantedByUid: currentUid,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Only admins can grant admin registry
        }
      } else if (
        params.updates.role !== 'admin' &&
        params.targetUser.role === 'admin' &&
        params.targetUser.uid !== currentUid
      ) {
        try {
          await deleteDoc(doc(db, 'admins', params.targetUser.uid));
        } catch {
          // Ignore if non-admin or absent
        }
      }
    }
    await writeAuditLog({
      actorUid: currentUid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'staff_quota_role_update',
      targetType: 'user_profile',
      targetId: params.targetUser.uid,
      summary: `อัปเดตสิทธิ์ (${params.updates.role}) และโควตาวันลาของ ${params.updates.displayName}`,
      reviewerUids,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Full Admin CRUD Operations ---

export async function adminGetStaffContact(uid: string): Promise<UserPrivateContact | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    return snap.exists() ? (snap.data() as UserPrivateContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/contact`);
  }
}

export async function adminCreateStaffMember(params: {
  allUsers: UserProfile[];
  customUid?: string;
  username?: string;
  password?: string;
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
  employmentType: EmploymentType;
  role: UserRole;
  serviceTenureYears?: number;
  annualQuota: number;
  annualCarryOver: number;
  annualUsed: number;
  sickQuota: number;
  sickUsed: number;
  personalQuota: number;
  personalUsed: number;
  email: string;
  phone: string;
  lineUserId: string;
}): Promise<string> {
  const rawUsername = (params.username || '').trim();
  const rawPassword = params.password || '';
  let cleanUsername = '';

  if (rawUsername || rawPassword) {
    cleanUsername = normalizeUsername(rawUsername);
    if (
      cleanUsername.length < SCHEMA_LIMITS.USERNAME_MIN ||
      cleanUsername.length > SCHEMA_LIMITS.USERNAME_MAX ||
      !SCHEMA_LIMITS.USERNAME_PATTERN.test(cleanUsername)
    ) {
      throw new BusinessValidationError(
        `Username ต้องมี ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร และใช้ได้เฉพาะ a-z, 0-9, ., _, -`
      );
    }
    if (rawPassword.length < 6) {
      throw new BusinessValidationError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    }
    const existingLookup = await getDoc(doc(db, 'usernames', cleanUsername));
    if (existingLookup.exists()) {
      throw new BusinessValidationError(`Username "${cleanUsername}" ถูกใช้งานในระบบแล้ว`);
    }
  }

  let uid = '';
  const authEmailForLogin = cleanUsername ? `${cleanUsername}@${STAFF_AUTH_EMAIL_DOMAIN}` : '';
  if (cleanUsername && rawPassword) {
    uid = await provisionAuthUser(authEmailForLogin, rawPassword);
  } else {
    const candidateUid = (params.customUid || '').trim();
    uid =
      candidateUid && SCHEMA_LIMITS.ID_PATTERN.test(candidateUid)
        ? candidateUid.slice(0, SCHEMA_LIMITS.ID_MAX)
        : generateSafeId('staff');
  }

  const reviewerUids = Array.from(
    new Set([
      ...params.allUsers
        .filter((u) => u.role === 'supervisor' || u.role === 'hr' || u.role === 'admin')
        .map((u) => u.uid),
      ...(params.role === 'supervisor' || params.role === 'hr' || params.role === 'admin' ? [uid] : []),
    ])
  ).slice(0, 20);

  const safeName = clampString(params.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่';
  const safePos = clampString(params.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      uid,
      ...(cleanUsername ? { username: cleanUsername } : {}),
      displayName: safeName,
      position: safePos,
      departmentGroup: params.departmentGroup,
      employmentType: params.employmentType,
      role: params.role,
      ...(params.serviceTenureYears !== undefined
        ? {
            serviceTenureYears: Math.max(
              0,
              Math.min(50, Math.round(Number(params.serviceTenureYears) || 0))
            ),
          }
        : {}),
      annualQuota: Math.max(0, Math.min(60, Number(params.annualQuota) || 0)),
      annualCarryOver: Math.max(0, Math.min(60, Number(params.annualCarryOver) || 0)),
      annualUsed: Math.max(0, Math.min(120, Number(params.annualUsed) || 0)),
      sickQuota: Math.max(0, Math.min(120, Number(params.sickQuota) || 0)),
      sickUsed: Math.max(0, Math.min(120, Number(params.sickUsed) || 0)),
      personalQuota: Math.max(0, Math.min(60, Number(params.personalQuota) || 0)),
      personalUsed: Math.max(0, Math.min(60, Number(params.personalUsed) || 0)),
      trainingUsed: 0,
      maternityUsed: 0,
      ordinationUsed: 0,
      authorizedReviewerUids: reviewerUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      email: clampString(params.email, SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(params.phone, SCHEMA_LIMITS.PHONE_MAX),
      lineUserId: clampString(params.lineUserId, SCHEMA_LIMITS.LINE_ID_MAX),
      emailNotifyEnabled: true,
      lineNotifyEnabled: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'staff_directory', uid), {
      uid,
      displayName: safeName,
      position: safePos,
      departmentGroup: params.departmentGroup,
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    if (cleanUsername) {
      batch.set(doc(db, 'usernames', cleanUsername), {
        username: cleanUsername,
        authEmail: authEmailForLogin,
        uid,
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'login_roster', uid), {
      username: cleanUsername,
      uid,
      displayName: safeName,
      position: safePos,
      departmentGroup: params.departmentGroup,
      hasPasswordAccount: Boolean(cleanUsername),
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    if (params.role !== 'staff') {
      batch.set(doc(db, 'department_config', 'reviewers'), {
        reviewerUids,
        updatedAt: serverTimestamp(),
      });
      params.allUsers.forEach((other) => {
        batch.update(doc(db, 'users', other.uid), {
          authorizedReviewerUids: reviewerUids,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();

    if (params.role === 'admin' && auth.currentUser?.uid) {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: clampString(params.email || authEmailForLogin || `${uid}@surinhospital.go.th`, SCHEMA_LIMITS.EMAIL_MAX),
        grantedByUid: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'admin_create_staff',
      targetType: 'user_profile',
      targetId: uid,
      summary: `เพิ่มบุคลากรใหม่: ${safeName}${cleanUsername ? ` (Username: ${cleanUsername})` : ''} (${params.role})`,
      reviewerUids,
    });

    return uid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }
}

export async function adminUpdateStaffMemberAndContact(params: {
  targetUser: UserProfile;
  allUsers: UserProfile[];
  profileUpdates: {
    displayName: string;
    position: string;
    departmentGroup: DepartmentGroup;
    employmentType: EmploymentType;
    role: UserRole;
    serviceTenureYears?: number;
    annualQuota: number;
    annualCarryOver: number;
    annualUsed: number;
    sickQuota: number;
    sickUsed: number;
    personalQuota: number;
    personalUsed: number;
    trainingUsed?: number;
    maternityUsed?: number;
    ordinationUsed?: number;
  };
  contactUpdates: {
    email: string;
    phone: string;
    lineUserId: string;
    emailNotifyEnabled: boolean;
    lineNotifyEnabled: boolean;
  };
}): Promise<void> {
  await updateStaffQuotaAndRole({
    targetUser: params.targetUser,
    allUsers: params.allUsers,
    updates: params.profileUpdates,
  });

  try {
    await setDoc(doc(db, 'users', params.targetUser.uid, 'private', 'contact'), {
      uid: params.targetUser.uid,
      email: clampString(params.contactUpdates.email, SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(params.contactUpdates.phone, SCHEMA_LIMITS.PHONE_MAX),
      lineUserId: clampString(params.contactUpdates.lineUserId, SCHEMA_LIMITS.LINE_ID_MAX),
      emailNotifyEnabled: Boolean(params.contactUpdates.emailNotifyEnabled),
      lineNotifyEnabled: Boolean(params.contactUpdates.lineNotifyEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.targetUser.uid}/private/contact`);
  }
}

export interface CsvStaffImportRowResult {
  rowNumber: number;
  displayName: string;
  username: string;
  outcome: 'created' | 'updated' | 'skipped' | 'failed';
  detail: string;
}

export async function importStaffMembersFromCsv(params: {
  rows: ParsedStaffCsvRow[];
  existingUsers: UserProfile[];
  duplicateStrategy: 'skip' | 'update';
  onProgress?: (progress: { current: number; total: number; lastName: string }) => void;
}): Promise<{
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  results: CsvStaffImportRowResult[];
}> {
  const workingUsers: UserProfile[] = [...params.existingUsers];
  const results: CsvStaffImportRowResult[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const total = params.rows.length;

  for (let i = 0; i < total; i += 1) {
    const row = params.rows[i];
    const label = row.data.displayName || `แถวที่ ${row.rowNumber}`;
    params.onProgress?.({ current: i + 1, total, lastName: label });

    if (row.status === 'error') {
      failedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        displayName: label,
        username: row.data.username,
        outcome: 'failed',
        detail: row.messages.join(' | ') || 'ข้อมูลไม่ถูกต้อง',
      });
      continue;
    }

    if (row.status === 'existing_match' && row.matchedUser) {
      if (params.duplicateStrategy === 'skip') {
        skippedCount += 1;
        results.push({
          rowNumber: row.rowNumber,
          displayName: row.data.displayName,
          username: row.data.username || row.matchedUser.username || '',
          outcome: 'skipped',
          detail: 'พบสมาชิกเดิมในระบบ (เลือกข้ามรายการซ้ำ)',
        });
        continue;
      }

      const existing = row.matchedUser;
      try {
        const existingContact = await adminGetStaffContact(existing.uid).catch(() => null);
        const keepOwnRole =
          existing.uid === auth.currentUser?.uid
            ? existing.role
            : row.providedFields.role
              ? row.data.role
              : existing.role;

        const profileUpdates = {
          displayName: row.data.displayName || existing.displayName,
          position: row.providedFields.position ? row.data.position : existing.position,
          departmentGroup: row.providedFields.departmentGroup
            ? row.data.departmentGroup
            : existing.departmentGroup,
          employmentType: row.providedFields.employmentType
            ? row.data.employmentType
            : existing.employmentType,
          role: keepOwnRole,
          serviceTenureYears: row.providedFields.serviceTenureYears
            ? row.data.serviceTenureYears
            : existing.serviceTenureYears ?? 0,
          annualQuota: row.providedFields.annualQuota
            ? row.data.annualQuota
            : existing.annualQuota,
          annualCarryOver: row.providedFields.annualCarryOver
            ? row.data.annualCarryOver
            : existing.annualCarryOver,
          annualUsed: row.providedFields.annualUsed
            ? row.data.annualUsed
            : existing.annualUsed,
          sickQuota: row.providedFields.sickQuota ? row.data.sickQuota : existing.sickQuota,
          sickUsed: row.providedFields.sickUsed ? row.data.sickUsed : existing.sickUsed,
          personalQuota: row.providedFields.personalQuota
            ? row.data.personalQuota
            : existing.personalQuota,
          personalUsed: row.providedFields.personalUsed
            ? row.data.personalUsed
            : existing.personalUsed,
          trainingUsed: existing.trainingUsed ?? 0,
          maternityUsed: existing.maternityUsed ?? 0,
          ordinationUsed: existing.ordinationUsed ?? 0,
        };

        await adminUpdateStaffMemberAndContact({
          targetUser: existing,
          allUsers: workingUsers,
          profileUpdates,
          contactUpdates: {
            email: row.providedFields.email ? row.data.email : existingContact?.email || '',
            phone: row.providedFields.phone ? row.data.phone : existingContact?.phone || '',
            lineUserId: row.providedFields.lineUserId
              ? row.data.lineUserId
              : existingContact?.lineUserId || '',
            emailNotifyEnabled: existingContact?.emailNotifyEnabled ?? true,
            lineNotifyEnabled: existingContact?.lineNotifyEnabled ?? true,
          },
        });

        const idx = workingUsers.findIndex((u) => u.uid === existing.uid);
        if (idx >= 0) {
          workingUsers[idx] = { ...existing, ...profileUpdates };
        }

        updatedCount += 1;
        results.push({
          rowNumber: row.rowNumber,
          displayName: profileUpdates.displayName,
          username: row.data.username || existing.username || '',
          outcome: 'updated',
          detail: 'อัปเดตข้อมูลและสิทธิวันลาเรียบร้อย',
        });
      } catch (err) {
        failedCount += 1;
        results.push({
          rowNumber: row.rowNumber,
          displayName: row.data.displayName,
          username: row.data.username,
          outcome: 'failed',
          detail: err instanceof Error ? err.message : 'ไม่สามารถอัปเดตข้อมูลได้',
        });
      }
      continue;
    }

    // Create new staff member
    try {
      const newUid = await adminCreateStaffMember({
        allUsers: workingUsers,
        username: row.data.username,
        password: row.data.password,
        displayName: row.data.displayName,
        position: row.data.position,
        departmentGroup: row.data.departmentGroup,
        employmentType: row.data.employmentType,
        role: row.data.role,
        serviceTenureYears: row.data.serviceTenureYears,
        annualQuota: row.data.annualQuota,
        annualCarryOver: row.data.annualCarryOver,
        annualUsed: row.data.annualUsed,
        sickQuota: row.data.sickQuota,
        sickUsed: row.data.sickUsed,
        personalQuota: row.data.personalQuota,
        personalUsed: row.data.personalUsed,
        email: row.data.email,
        phone: row.data.phone,
        lineUserId: row.data.lineUserId,
      });

      const reviewerUids = Array.from(
        new Set([
          ...workingUsers
            .filter((u) => u.role === 'supervisor' || u.role === 'hr' || u.role === 'admin')
            .map((u) => u.uid),
          ...(row.data.role !== 'staff' ? [newUid] : []),
        ])
      ).slice(0, 20);

      workingUsers.push({
        uid: newUid,
        ...(row.data.username ? { username: row.data.username } : {}),
        displayName: row.data.displayName,
        position: row.data.position,
        departmentGroup: row.data.departmentGroup,
        employmentType: row.data.employmentType,
        role: row.data.role,
        serviceTenureYears: row.data.serviceTenureYears,
        annualQuota: row.data.annualQuota,
        annualCarryOver: row.data.annualCarryOver,
        annualUsed: row.data.annualUsed,
        sickQuota: row.data.sickQuota,
        sickUsed: row.data.sickUsed,
        personalQuota: row.data.personalQuota,
        personalUsed: row.data.personalUsed,
        trainingUsed: 0,
        maternityUsed: 0,
        ordinationUsed: 0,
        authorizedReviewerUids: reviewerUids,
      });

      createdCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        displayName: row.data.displayName,
        username: row.data.username,
        outcome: 'created',
        detail: row.data.username
          ? `สร้างบัญชีใหม่สำเร็จ (@${row.data.username})`
          : 'สร้างทะเบียนบุคลากรใหม่สำเร็จ',
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        displayName: row.data.displayName,
        username: row.data.username,
        outcome: 'failed',
        detail: err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชีบุคลากรได้',
      });
    }
  }

  if (createdCount > 0 || updatedCount > 0) {
    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'admin_csv_import_staff',
      targetType: 'user_profile_batch',
      targetId: `csv_${Date.now().toString(36)}`,
      summary: `นำเข้าสมาชิกจาก CSV: สร้างใหม่ ${createdCount} · อัปเดต ${updatedCount} · ข้าม ${skippedCount} · ไม่สำเร็จ ${failedCount}`,
    }).catch(() => undefined);
  }

  return {
    createdCount,
    updatedCount,
    skippedCount,
    failedCount,
    results,
  };
}

export async function adminDeleteStaffMember(
  targetUid: string,
  username?: string
): Promise<void> {
  if (auth.currentUser?.uid === targetUid) {
    throw new BusinessValidationError('ไม่สามารถลบบัญชีแอดมินที่กำลังใช้งานอยู่ได้');
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', targetUid, 'private', 'contact'));
    batch.delete(doc(db, 'staff_directory', targetUid));
    batch.delete(doc(db, 'admins', targetUid));
    batch.delete(doc(db, 'login_roster', targetUid));
    if (username) {
      const cleanUname = normalizeUsername(username);
      if (cleanUname && SCHEMA_LIMITS.USERNAME_PATTERN.test(cleanUname)) {
        batch.delete(doc(db, 'usernames', cleanUname));
        if (cleanUname !== targetUid) {
          batch.delete(doc(db, 'login_roster', cleanUname));
        }
      }
    }
    batch.delete(doc(db, 'users', targetUid));
    await batch.commit();
    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'admin_delete_staff',
      targetType: 'user_profile',
      targetId: targetUid,
      summary: `ลบทะเบียนบุคลากร UID: ${targetUid}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUid}`);
  }
}

export async function adminCreateLeaveRequest(params: {
  applicant: UserProfile;
  adminUser: UserProfile;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  totalDays: number;
  dayPortion?: DayPortion;
  reason: string;
  substituteName: string;
  contactDuringLeave: string;
  status: LeaveStatus;
  supervisorNote: string;
}): Promise<string> {
  const hasExplicitDates = Array.isArray(params.selectedDates) && params.selectedDates.length > 0;
  const dates = hasExplicitDates
    ? normalizeSelectedDates(params.selectedDates!, MAX_MULTI_BOOKING_DATES)
    : enumerateDateSpan(params.startDate, params.endDate, 90);
  if (dates.length === 0) {
    throw new BusinessValidationError('ช่วงวันที่ไม่ถูกต้อง');
  }
  const effectiveStartDate = dates[0];
  const effectiveEndDate = dates[dates.length - 1];
  const storedSelectedDates = dates.length <= MAX_MULTI_BOOKING_DATES ? { selectedDates: dates } : {};
  const { dayDetails, dayLeaveTypes, synthesizedReason, primaryLeaveType } = sanitizeDayDetails(
    dates,
    params.leaveType,
    params.reason || 'ลาราชการ (บันทึกโดยแอดมิน)',
    params.dayDetails
  );
  const storedDayDetails = dayDetails ? { dayDetails } : {};
  const storedDayLeaveTypes = dayLeaveTypes ? { dayLeaveTypes } : {};

  const requestId = generateSafeId('lr');
  const reviewerUids = await getActiveReviewerUids();
  const mergedReviewers = Array.from(
    new Set([...(params.applicant.authorizedReviewerUids || []), ...reviewerUids, params.adminUser.uid])
  ).slice(0, 20);

  const occupiesDailyCap = params.status === 'pending' || params.status === 'approved';
  const reqRef = doc(db, 'leave_requests', requestId);
  const covRef = doc(db, 'leave_coverage', requestId);
  const applicantRef = doc(db, 'users', params.applicant.uid);

  const effectivePortion: DayPortion =
    dates.length === 1 && (params.dayPortion === 'morning' || params.dayPortion === 'afternoon')
      ? params.dayPortion
      : 'full';
  const effectiveDays =
    effectivePortion === 'full'
      ? Math.max(0.5, Math.min(180, Number(params.totalDays) || dates.length))
      : 0.5;

  const payload: Record<string, unknown> = {
    requestId,
    applicantUid: params.applicant.uid,
    applicantName: clampString(params.applicant.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
    applicantPosition: clampString(params.applicant.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
    departmentGroup: params.applicant.departmentGroup,
    leaveType: primaryLeaveType,
    startDate: effectiveStartDate,
    endDate: effectiveEndDate,
    ...storedSelectedDates,
    ...storedDayDetails,
    totalDays: effectiveDays,
    dayPortion: effectivePortion,
    reason: synthesizedReason,
    substituteUid: '',
    substituteName: clampString(params.substituteName, SCHEMA_LIMITS.NAME_MAX),
    substituteStatus: 'none' as SubstituteStatus,
    contactDuringLeave: clampString(params.contactDuringLeave, SCHEMA_LIMITS.CONTACT_LEAVE_MAX),
    attachmentName: '',
    attachmentUrl: '',
    status: params.status,
    supervisorNote: clampString(params.supervisorNote, SCHEMA_LIMITS.NOTE_MAX),
    reviewedByUid: params.status === 'pending' ? '' : params.adminUser.uid,
    reviewedByName:
      params.status === 'pending' ? '' : clampString(params.adminUser.displayName, SCHEMA_LIMITS.NAME_MAX),
    ...(params.status !== 'pending' ? { reviewedAt: serverTimestamp() } : {}),
    notifyEmail: false,
    notifyLine: false,
    notificationStatus: 'skipped' as NotificationStatus,
    authorizedReviewerUids: mergedReviewers,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const countRefs = occupiesDailyCap ? dates.map((d) => doc(db, 'daily_leave_counts', d)) : [];
      const countSnaps = await Promise.all(countRefs.map((r) => tx.get(r)));
      const appSnap = params.status === 'approved' ? await tx.get(applicantRef) : null;

      if (occupiesDailyCap) {
        const fullDates: string[] = [];
        const currentCounts = countSnaps.map((snap, idx) => {
          const count = snap.exists() ? Number((snap.data() as DailyLeaveCount).count || 0) : 0;
          if (count >= DAILY_LEAVE_HARD_CAP) fullDates.push(dates[idx]);
          return count;
        });
        if (fullDates.length > 0) {
          throw new BusinessValidationError(
            `ไม่สามารถจองวันลาได้ เนื่องจากวันที่ ${fullDates.join(', ')} มีผู้จองวันลาครบ ${DAILY_LEAVE_HARD_CAP} คนแล้ว`
          );
        }
        dates.forEach((d, idx) => {
          tx.set(countRefs[idx], {
            date: d,
            count: currentCounts[idx] + 1,
            updatedAt: serverTimestamp(),
          });
        });
      }

      tx.set(reqRef, payload);
      tx.set(covRef, {
        requestId,
        createdByUid: params.applicant.uid,
        applicantName: clampString(params.applicant.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
        departmentGroup: params.applicant.departmentGroup,
        leaveType: primaryLeaveType,
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        ...storedSelectedDates,
        ...storedDayLeaveTypes,
        dayPortion: effectivePortion,
        status: params.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (params.status === 'approved' && appSnap?.exists()) {
        const appData = appSnap.data() as UserProfile;
        const usageByType = computeQuotaUsageByType(
          {
            leaveType: primaryLeaveType,
            startDate: effectiveStartDate,
            endDate: effectiveEndDate,
            selectedDates: dates,
            dayDetails,
            dayPortion: effectivePortion,
            totalDays: effectiveDays,
          },
          DEFAULT_THAI_HOLIDAYS
        );
        const quotaPatch = buildQuotaDeltaUpdate(appData, usageByType);
        if (quotaPatch) {
          tx.update(applicantRef, quotaPatch);
        }
      }
    });
    await writeAuditLog({
      actorUid: params.adminUser.uid,
      actorName: params.adminUser.displayName,
      action: 'admin_create_leave',
      targetType: 'leave_request',
      targetId: requestId,
      summary: `แอดมินสร้างใบลาให้ ${params.applicant.displayName} (${formatRequestDateSummary({ startDate: effectiveStartDate, endDate: effectiveEndDate, selectedDates: dates })}, ${effectiveDays} วัน, สถานะ ${params.status})`,
      reviewerUids: mergedReviewers,
    });
    return requestId;
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `leave_requests/${requestId}`);
  }
}

export interface CsvLeaveImportRowResult {
  rowNumber: number;
  applicantName: string;
  leaveSummary: string;
  outcome: 'created' | 'skipped' | 'failed';
  detail: string;
}

export async function importLeaveRequestsFromCsv(params: {
  rows: ParsedLeaveCsvRow[];
  actorUser: UserProfile;
  overlapStrategy: 'skip' | 'import_anyway';
  allowExceedDailyCap: boolean;
  deductQuotaBalances: boolean;
  customHolidays?: HolidayItem[];
  onProgress?: (progress: { current: number; total: number; lastLabel: string }) => void;
}): Promise<{
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  results: CsvLeaveImportRowResult[];
}> {
  const reviewerUids = await getActiveReviewerUids();
  const holidays = [...DEFAULT_THAI_HOLIDAYS, ...(params.customHolidays || [])];
  const results: CsvLeaveImportRowResult[] = [];
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const total = params.rows.length;

  for (let i = 0; i < total; i += 1) {
    const row = params.rows[i];
    const applicantName = row.matchedUser?.displayName || row.applicantIdentifier || `แถวที่ ${row.rowNumber}`;
    const summaryLabel = `${LEAVE_TYPE_SHORT_CODES[row.leaveType]?.shortLabel || row.leaveType} (${formatRequestDateSummary({ startDate: row.startDate, endDate: row.endDate, selectedDates: row.selectedDates })}, ${row.totalDays} วัน)`;
    params.onProgress?.({ current: i + 1, total, lastLabel: `${applicantName} · ${summaryLabel}` });

    if (row.rowStatus === 'blank_type') {
      skippedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: formatRequestDateSummary({ startDate: row.startDate, endDate: row.endDate, selectedDates: row.selectedDates }),
        outcome: 'skipped',
        detail: row.messages.join(' | ') || 'ไม่ได้ระบุประเภทการลา (ว่าง) — ข้ามรายการ',
      });
      continue;
    }

    if (row.rowStatus === 'error' || !row.matchedUser) {
      failedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: summaryLabel,
        outcome: 'failed',
        detail: row.messages.join(' | ') || 'ข้อมูลวันลาไม่ถูกต้อง',
      });
      continue;
    }

    if (row.rowStatus === 'duplicate_overlap' && params.overlapStrategy === 'skip') {
      skippedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: summaryLabel,
        outcome: 'skipped',
        detail: row.messages.join(' | ') || 'ข้ามรายการวันลาซ้ำ',
      });
      continue;
    }

    const applicant = row.matchedUser;
    const dates = normalizeSelectedDates(row.selectedDates, MAX_MULTI_BOOKING_DATES);
    if (dates.length === 0) {
      failedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: summaryLabel,
        outcome: 'failed',
        detail: 'ไม่พบวันที่ที่ถูกต้อง',
      });
      continue;
    }

    const effectiveStartDate = dates[0];
    const effectiveEndDate = dates[dates.length - 1];
    const storedSelectedDates = dates.length <= MAX_MULTI_BOOKING_DATES ? { selectedDates: dates } : {};
    const { dayDetails, dayLeaveTypes, synthesizedReason, primaryLeaveType } = sanitizeDayDetails(
      dates,
      row.leaveType,
      row.reason || 'นำเข้าข้อมูลวันลาจากไฟล์ CSV'
    );
    const storedDayDetails = dayDetails ? { dayDetails } : {};
    const storedDayLeaveTypes = dayLeaveTypes ? { dayLeaveTypes } : {};

    const effectivePortion: DayPortion =
      dates.length === 1 && (row.dayPortion === 'morning' || row.dayPortion === 'afternoon')
        ? row.dayPortion
        : 'full';
    const effectiveDays =
      effectivePortion === 'full'
        ? Math.max(0.5, Math.min(180, Number(row.totalDays) || dates.length))
        : 0.5;

    const requestId = generateSafeId('lr');
    const mergedReviewers = Array.from(
      new Set([...(applicant.authorizedReviewerUids || []), ...reviewerUids, params.actorUser.uid])
    ).slice(0, 20);
    const occupiesDailyCap = row.status === 'pending' || row.status === 'approved';
    const reqRef = doc(db, 'leave_requests', requestId);
    const covRef = doc(db, 'leave_coverage', requestId);
    const applicantRef = doc(db, 'users', applicant.uid);

    const payload: Record<string, unknown> = {
      requestId,
      applicantUid: applicant.uid,
      applicantName: clampString(applicant.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      applicantPosition: clampString(applicant.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
      departmentGroup: applicant.departmentGroup,
      leaveType: primaryLeaveType,
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      ...storedSelectedDates,
      ...storedDayDetails,
      totalDays: effectiveDays,
      dayPortion: effectivePortion,
      reason: synthesizedReason,
      substituteUid: '',
      substituteName: clampString(row.substituteName, SCHEMA_LIMITS.NAME_MAX),
      substituteStatus: 'none' as SubstituteStatus,
      contactDuringLeave: clampString(row.contactDuringLeave, SCHEMA_LIMITS.CONTACT_LEAVE_MAX),
      attachmentName: '',
      attachmentUrl: '',
      status: row.status,
      supervisorNote: clampString(row.supervisorNote, SCHEMA_LIMITS.NOTE_MAX),
      reviewedByUid: row.status === 'pending' ? '' : params.actorUser.uid,
      reviewedByName:
        row.status === 'pending' ? '' : clampString(params.actorUser.displayName, SCHEMA_LIMITS.NAME_MAX),
      ...(row.status !== 'pending' ? { reviewedAt: serverTimestamp() } : {}),
      notifyEmail: false,
      notifyLine: false,
      notificationStatus: 'skipped' as NotificationStatus,
      authorizedReviewerUids: mergedReviewers,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const countRefs = occupiesDailyCap ? dates.map((d) => doc(db, 'daily_leave_counts', d)) : [];
        const countSnaps = await Promise.all(countRefs.map((r) => tx.get(r)));
        const shouldDeductQuota = params.deductQuotaBalances && row.status === 'approved';
        const appSnap = shouldDeductQuota ? await tx.get(applicantRef) : null;

        if (occupiesDailyCap) {
          const fullDates: string[] = [];
          const currentCounts = countSnaps.map((snap, idx) => {
            const count = snap.exists() ? Number((snap.data() as DailyLeaveCount).count || 0) : 0;
            if (count >= DAILY_LEAVE_HARD_CAP) fullDates.push(dates[idx]);
            return count;
          });
          if (!params.allowExceedDailyCap && fullDates.length > 0) {
            throw new BusinessValidationError(
              `วันที่ ${fullDates.join(', ')} มีผู้จองวันลาครบ ${DAILY_LEAVE_HARD_CAP} คนแล้ว`
            );
          }
          dates.forEach((d, idx) => {
            const nextCount = Math.min(DAILY_LEAVE_HARD_CAP, currentCounts[idx] + 1);
            tx.set(countRefs[idx], {
              date: d,
              count: nextCount,
              updatedAt: serverTimestamp(),
            });
          });
        }

        tx.set(reqRef, payload);
        tx.set(covRef, {
          requestId,
          createdByUid: applicant.uid,
          applicantName: clampString(applicant.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
          departmentGroup: applicant.departmentGroup,
          leaveType: primaryLeaveType,
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          ...storedSelectedDates,
          ...storedDayLeaveTypes,
          dayPortion: effectivePortion,
          status: row.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (shouldDeductQuota && appSnap?.exists()) {
          const appData = appSnap.data() as UserProfile;
          const usageByType = computeQuotaUsageByType(
            {
              leaveType: primaryLeaveType,
              startDate: effectiveStartDate,
              endDate: effectiveEndDate,
              selectedDates: dates,
              dayDetails,
              dayPortion: effectivePortion,
              totalDays: effectiveDays,
            },
            holidays
          );
          const quotaPatch = buildQuotaDeltaUpdate(appData, usageByType);
          if (quotaPatch) {
            tx.update(applicantRef, quotaPatch);
          }
        }
      });

      createdCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: summaryLabel,
        outcome: 'created',
        detail:
          params.deductQuotaBalances && row.status === 'approved'
            ? 'นำเข้าใบลาและปรับยอดวันลาเรียบร้อย'
            : 'นำเข้าข้อมูลวันลาเรียบร้อย',
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        rowNumber: row.rowNumber,
        applicantName,
        leaveSummary: summaryLabel,
        outcome: 'failed',
        detail: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลวันลาได้',
      });
    }
  }

  if (createdCount > 0) {
    await writeAuditLog({
      actorUid: params.actorUser.uid,
      actorName: params.actorUser.displayName,
      action: 'admin_csv_import_leaves',
      targetType: 'leave_request_batch',
      targetId: `csv_leave_${Date.now().toString(36)}`,
      summary: `นำเข้าข้อมูลการลาจาก CSV: สำเร็จ ${createdCount} · ข้าม ${skippedCount} · ไม่สำเร็จ ${failedCount}`,
      reviewerUids,
    }).catch(() => undefined);
  }

  return {
    createdCount,
    skippedCount,
    failedCount,
    results,
  };
}

export async function adminUpdateLeaveRequest(params: {
  existingRequest: LeaveRequest;
  adminUser: UserProfile;
  updates: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    selectedDates?: string[];
    dayDetails?: LeaveDayDetail[];
    totalDays: number;
    dayPortion?: DayPortion;
    reason: string;
    substituteName: string;
    status: LeaveStatus;
    supervisorNote: string;
  };
}): Promise<void> {
  const reqRef = doc(db, 'leave_requests', params.existingRequest.requestId);
  const covRef = doc(db, 'leave_coverage', params.existingRequest.requestId);
  const applicantRef = doc(db, 'users', params.existingRequest.applicantUid);

  const hasExplicitNewDates =
    Array.isArray(params.updates.selectedDates) && params.updates.selectedDates.length > 0;
  const resolvedNewDates = hasExplicitNewDates
    ? normalizeSelectedDates(params.updates.selectedDates!, MAX_MULTI_BOOKING_DATES)
    : enumerateDateSpan(params.updates.startDate, params.updates.endDate, 90);
  if (resolvedNewDates.length === 0) {
    throw new BusinessValidationError('กรุณาเลือกวันที่ให้ถูกต้อง');
  }
  const effectiveStartDate = resolvedNewDates[0];
  const effectiveEndDate = resolvedNewDates[resolvedNewDates.length - 1];
  const selectedDatesUpdate =
    resolvedNewDates.length <= MAX_MULTI_BOOKING_DATES ? resolvedNewDates : deleteField();

  const { dayDetails, dayLeaveTypes, synthesizedReason, primaryLeaveType } = sanitizeDayDetails(
    resolvedNewDates,
    params.updates.leaveType,
    params.updates.reason || 'ลาราชการ',
    params.updates.dayDetails
  );
  const dayDetailsUpdate = dayDetails ? dayDetails : deleteField();
  const dayLeaveTypesUpdate = dayLeaveTypes ? dayLeaveTypes : deleteField();

  const oldDates =
    params.existingRequest.status === 'pending' || params.existingRequest.status === 'approved'
      ? resolveActiveRequestDates(params.existingRequest, 90)
      : [];
  const newDates =
    params.updates.status === 'pending' || params.updates.status === 'approved'
      ? (dayDetails
          ? dayDetails.filter((d) => d.status !== 'rejected').map((d) => d.date)
          : resolvedNewDates)
      : [];

  const allAffectedDates = Array.from(new Set([...oldDates, ...newDates]));

  const effectivePortion: DayPortion =
    resolvedNewDates.length === 1 &&
    (params.updates.dayPortion === 'morning' || params.updates.dayPortion === 'afternoon')
      ? params.updates.dayPortion
      : 'full';

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new BusinessValidationError('ไม่พบคำขอลาที่ต้องการแก้ไข');
      }
      const covSnap = await tx.get(covRef);
      const appSnap = await tx.get(applicantRef);

      const dateRefs = allAffectedDates.map((d) => doc(db, 'daily_leave_counts', d));
      const dateSnaps = await Promise.all(dateRefs.map((r) => tx.get(r)));

      const oldSet = new Set(oldDates);
      const newSet = new Set(newDates);
      const fullDates: string[] = [];

      const nextCountByDate = new Map<string, number>();
      allAffectedDates.forEach((d, idx) => {
        const snap = dateSnaps[idx];
        const cur = snap.exists() ? Number((snap.data() as DailyLeaveCount).count || 0) : 0;
        const delta = (newSet.has(d) ? 1 : 0) - (oldSet.has(d) ? 1 : 0);
        const nextVal = Math.max(0, cur + delta);
        if (delta > 0 && nextVal > DAILY_LEAVE_HARD_CAP) {
          fullDates.push(d);
        }
        nextCountByDate.set(d, Math.min(DAILY_LEAVE_HARD_CAP, nextVal));
      });

      if (fullDates.length > 0) {
        throw new BusinessValidationError(
          `ไม่สามารถเปลี่ยนวันลาได้ เนื่องจากวันที่ ${fullDates.join(', ')} มีผู้จองครบ ${DAILY_LEAVE_HARD_CAP} คนแล้ว`
        );
      }

      allAffectedDates.forEach((d, idx) => {
        tx.set(dateRefs[idx], {
          date: d,
          count: nextCountByDate.get(d) ?? 0,
          updatedAt: serverTimestamp(),
        });
      });

      const safeTotalDays =
        effectivePortion === 'full'
          ? Math.max(0.5, Math.min(180, Number(params.updates.totalDays) || resolvedNewDates.length))
          : 0.5;

      tx.update(reqRef, {
        leaveType: primaryLeaveType,
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        selectedDates: selectedDatesUpdate,
        dayDetails: dayDetailsUpdate,
        totalDays: safeTotalDays,
        dayPortion: effectivePortion,
        reason: synthesizedReason,
        substituteName: clampString(params.updates.substituteName, SCHEMA_LIMITS.NAME_MAX),
        status: params.updates.status,
        supervisorNote: clampString(params.updates.supervisorNote, SCHEMA_LIMITS.NOTE_MAX),
        ...(params.updates.status !== 'pending'
          ? {
              reviewedByUid: params.adminUser.uid,
              reviewedByName: clampString(params.adminUser.displayName, SCHEMA_LIMITS.NAME_MAX),
              reviewedAt: serverTimestamp(),
            }
          : {}),
        updatedAt: serverTimestamp(),
      });

      if (covSnap.exists()) {
        tx.update(covRef, {
          applicantName: clampString(params.existingRequest.applicantName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
          leaveType: primaryLeaveType,
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          selectedDates: selectedDatesUpdate,
          dayLeaveTypes: dayLeaveTypesUpdate,
          dayPortion: effectivePortion,
          status: params.updates.status,
          updatedAt: serverTimestamp(),
        });
      }

      // Reconcile user leave balance counters if approved days changed
      if (appSnap.exists()) {
        const appData = appSnap.data() as UserProfile;
        const deltas: Partial<Record<LeaveType, number>> = {};

        if (params.existingRequest.status === 'approved') {
          const prevUsage = computeQuotaUsageByType(params.existingRequest, DEFAULT_THAI_HOLIDAYS);
          (Object.keys(prevUsage) as LeaveType[]).forEach((lt) => {
            deltas[lt] = (deltas[lt] || 0) - (prevUsage[lt] || 0);
          });
        }
        if (params.updates.status === 'approved') {
          const nextUsage = computeQuotaUsageByType(
            {
              leaveType: primaryLeaveType,
              startDate: effectiveStartDate,
              endDate: effectiveEndDate,
              selectedDates: resolvedNewDates,
              dayDetails,
              dayPortion: effectivePortion,
              totalDays: safeTotalDays,
            },
            DEFAULT_THAI_HOLIDAYS
          );
          (Object.keys(nextUsage) as LeaveType[]).forEach((lt) => {
            deltas[lt] = (deltas[lt] || 0) + (nextUsage[lt] || 0);
          });
        }

        const quotaPatch = buildQuotaDeltaUpdate(appData, deltas);
        if (quotaPatch) {
          tx.update(applicantRef, quotaPatch);
        }
      }
    });
    await writeAuditLog({
      actorUid: params.adminUser.uid,
      actorName: params.adminUser.displayName,
      action: 'admin_update_leave',
      targetType: 'leave_request',
      targetId: params.existingRequest.requestId,
      summary: `แอดมินแก้ไขใบลาของ ${params.existingRequest.applicantName} (${params.updates.startDate}–${params.updates.endDate}, สถานะ ${params.updates.status})`,
      reviewerUids: params.existingRequest.authorizedReviewerUids,
    });
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${params.existingRequest.requestId}`);
  }
}

export async function adminDeleteLeaveRequest(req: LeaveRequest): Promise<void> {
  const reqRef = doc(db, 'leave_requests', req.requestId);
  const covRef = doc(db, 'leave_coverage', req.requestId);
  const applicantRef = doc(db, 'users', req.applicantUid);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) return;
      const curReq = reqSnap.data() as LeaveRequest;
      const covSnap = await tx.get(covRef);
      const appSnap = curReq.status === 'approved' ? await tx.get(applicantRef) : null;

      const occupiesSlots = curReq.status === 'pending' || curReq.status === 'approved';
      const dates = occupiesSlots ? resolveActiveRequestDates(curReq, 90) : [];
      const countRefs = dates.map((d) => doc(db, 'daily_leave_counts', d));
      const countSnaps = await Promise.all(countRefs.map((r) => tx.get(r)));

      countSnaps.forEach((snap, idx) => {
        if (snap.exists()) {
          const prev = Number((snap.data() as DailyLeaveCount).count || 0);
          tx.update(countRefs[idx], {
            count: Math.max(0, prev - 1),
            updatedAt: serverTimestamp(),
          });
        }
      });

      if (appSnap?.exists() && curReq.status === 'approved') {
        const appData = appSnap.data() as UserProfile;
        const prevUsage = computeQuotaUsageByType(curReq, DEFAULT_THAI_HOLIDAYS);
        const refundDeltas: Partial<Record<LeaveType, number>> = {};
        (Object.keys(prevUsage) as LeaveType[]).forEach((lt) => {
          refundDeltas[lt] = -(prevUsage[lt] || 0);
        });
        const quotaPatch = buildQuotaDeltaUpdate(appData, refundDeltas);
        if (quotaPatch) {
          tx.update(applicantRef, quotaPatch);
        }
      }

      if (covSnap.exists()) {
        tx.delete(covRef);
      }
      tx.delete(reqRef);
    });
    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'admin_delete_leave',
      targetType: 'leave_request',
      targetId: req.requestId,
      summary: `แอดมินลบคำขอลาของ ${req.applicantName} (${req.startDate}–${req.endDate})`,
      reviewerUids: req.authorizedReviewerUids,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leave_requests/${req.requestId}`);
  }
}

export async function adminSyncDailyLeaveCounts(
  allRequests: LeaveRequest[],
  existingCounts: DailyLeaveCount[]
): Promise<number> {
  const computed = new Map<string, number>();
  allRequests
    .filter((r) => r.status === 'pending' || r.status === 'approved')
    .forEach((r) => {
      resolveActiveRequestDates(r, 90).forEach((d) => {
        computed.set(d, Math.min(DAILY_LEAVE_HARD_CAP, (computed.get(d) || 0) + 1));
      });
    });

  const allDates = new Set<string>([
    ...computed.keys(),
    ...existingCounts.map((c) => c.date),
  ]);

  try {
    const batch = writeBatch(db);
    let updatedCount = 0;
    allDates.forEach((d) => {
      const target = computed.get(d) || 0;
      batch.set(doc(db, 'daily_leave_counts', d), {
        date: d,
        count: target,
        updatedAt: serverTimestamp(),
      });
      updatedCount += 1;
    });
    if (updatedCount > 0) {
      await batch.commit();
    }
    return updatedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'daily_leave_counts');
  }
}

export async function saveStaffingRules(rules: Omit<StaffingGuardrailConfig, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'department_config', 'staffing_rules'), {
      maxAnesthesiologist: Math.max(1, Math.min(20, Number(rules.maxAnesthesiologist) || 2)),
      maxNurseAnesthetist: Math.max(1, Math.min(40, Number(rules.maxNurseAnesthetist) || 4)),
      maxSupportStaff: Math.max(1, Math.min(20, Number(rules.maxSupportStaff) || 2)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'department_config/staffing_rules');
  }
}

export async function saveCustomHolidays(holidays: HolidayItem[]): Promise<void> {
  const sanitized = holidays
    .filter((h) => SCHEMA_LIMITS.DATE_PATTERN.test(h.date) && h.name.trim().length > 0)
    .slice(0, 60)
    .map((h) => ({ date: h.date, name: clampString(h.name, 100) }));

  try {
    await setDoc(doc(db, 'department_config', 'holidays'), {
      customHolidays: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'department_config/holidays');
  }
}

export async function saveBookingDeadlines(
  config: Omit<BookingDeadlinesConfig, 'updatedAt'>
): Promise<void> {
  const safeCutoffDay = Math.max(1, Math.min(28, Math.round(Number(config.defaultCutoffDay) || 10)));
  const safeBoundary = config.cutoffBoundary === 'end_of_day' ? 'end_of_day' : 'before_day';
  const validTypes = Object.keys(LEAVE_TYPE_SHORT_CODES) as LeaveType[];
  const safeExempt = Array.from(
    new Set(config.exemptLeaveTypes.filter((lt) => validTypes.includes(lt)))
  ).slice(0, 9);

  const monthRegex = /^[0-9]{4}-[0-9]{2}$/;
  const safeOverrides = config.monthlyOverrides
    .filter((item) => monthRegex.test(item.month))
    .slice(0, 36)
    .map((item) => ({
      month: item.month,
      mode: item.mode === 'open' || item.mode === 'closed' ? item.mode : 'custom',
      deadlineDate: SCHEMA_LIMITS.DATE_PATTERN.test(item.deadlineDate) ? item.deadlineDate : '',
      deadlineTime: /^\d{2}:\d{2}$/.test(item.deadlineTime) ? item.deadlineTime : '23:59',
      note: clampString(item.note || '', 200),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  try {
    await setDoc(doc(db, 'department_config', 'booking_deadlines'), {
      enabled: Boolean(config.enabled),
      defaultCutoffDay: safeCutoffDay,
      cutoffBoundary: safeBoundary,
      exemptLeaveTypes: safeExempt,
      monthlyOverrides: safeOverrides,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'department_config/booking_deadlines');
  }
}

export async function saveDepartmentOrgOptions(
  config: Omit<DepartmentOrgOptionsConfig, 'updatedAt'>,
  actorName?: string
): Promise<void> {
  const sanitizeOptionList = (items: OrgOptionItem[], prefix: string): OrgOptionItem[] => {
    const seenIds = new Set<string>();
    const seenLabels = new Set<string>();
    const cleaned: OrgOptionItem[] = [];
    for (const item of items) {
      const label = clampString(item.label || '', 120);
      if (!label) continue;
      const normLabel = label.toLowerCase();
      if (seenLabels.has(normLabel)) continue;

      let id = (item.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) {
        id = `${prefix}_${Date.now().toString(36)}_${cleaned.length + 1}`;
      }
      if (seenIds.has(id)) {
        id = `${id}_${cleaned.length + 1}`.slice(0, 64);
      }
      seenIds.add(id);
      seenLabels.add(normLabel);
      cleaned.push({ id, label });
      if (cleaned.length >= 30) break;
    }
    return cleaned;
  };

  const departmentGroups = sanitizeOptionList(config.departmentGroups, 'dept');
  if (departmentGroups.length === 0) {
    throw new BusinessValidationError('ต้องมีรายการสายงานอย่างน้อย 1 รายการ');
  }

  const employmentTypes = sanitizeOptionList(config.employmentTypes, 'emp');
  if (employmentTypes.length === 0) {
    throw new BusinessValidationError('ต้องมีรายการประเภทการจ้างอย่างน้อย 1 รายการ');
  }

  const seenPos = new Set<string>();
  const positions: string[] = [];
  for (const raw of config.positions) {
    const clean = clampString(raw || '', 120);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenPos.has(key)) continue;
    seenPos.add(key);
    positions.push(clean);
    if (positions.length >= 60) break;
  }
  if (positions.length === 0) {
    throw new BusinessValidationError('ต้องมีรายการตำแหน่งอย่างน้อย 1 รายการ');
  }

  const safeActor = clampString(
    actorName || auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
    SCHEMA_LIMITS.NAME_MAX
  );

  try {
    await setDoc(doc(db, 'department_config', 'org_options'), {
      departmentGroups,
      positions,
      employmentTypes,
      updatedByName: safeActor,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: safeActor,
      action: 'admin_update_org_options',
      targetType: 'department_config',
      targetId: 'org_options',
      summary: `อัปเดตตัวเลือกองค์กร (สายงาน ${departmentGroups.length} · ตำแหน่ง ${positions.length} · ประเภทการจ้าง ${employmentTypes.length})`,
    }).catch(() => undefined);
  } catch (error) {
    if (error instanceof BusinessValidationError) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'department_config/org_options');
  }
}

export async function syncLoginRosterFromUsers(users: UserProfile[]): Promise<number> {
  if (users.length === 0) return 0;

  let synced = 0;
  try {
    // Identify legacy username-keyed login_roster documents so we don't leave duplicates once keyed by uid
    const staleDocIds: string[] = [];
    try {
      const existingRosterSnap = await getDocs(
        query(collection(db, 'login_roster'), where('isActive', '==', true), limit(500))
      );
      const userIdSet = new Set(users.map((u) => u.uid));
      existingRosterSnap.docs.forEach((d) => {
        const data = d.data() as { uid?: string };
        if (data.uid && userIdSet.has(data.uid) && d.id !== data.uid) {
          staleDocIds.push(d.id);
        }
      });
    } catch {
      // Non-fatal if roster query fails before sync
    }

    const CHUNK_SIZE = 200;
    for (let i = 0; i < users.length; i += CHUNK_SIZE) {
      const slice = users.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      slice.forEach((u) => {
        const rawUname = u.username ? normalizeUsername(u.username) : '';
        const validUname =
          rawUname && SCHEMA_LIMITS.USERNAME_PATTERN.test(rawUname) ? rawUname : '';
        batch.set(doc(db, 'login_roster', u.uid), {
          username: validUname,
          uid: u.uid,
          displayName: clampString(u.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
          position: clampString(u.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่',
          departmentGroup: u.departmentGroup || 'nurse_anesthetist',
          hasPasswordAccount: Boolean(validUname),
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        synced += 1;
      });
      await batch.commit();
    }

    for (let i = 0; i < staleDocIds.length; i += CHUNK_SIZE) {
      const slice = staleDocIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      slice.forEach((docId) => batch.delete(doc(db, 'login_roster', docId)));
      await batch.commit().catch(() => undefined);
    }

    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'login_roster');
  }
}

export function generateUniqueStaffUsername(
  displayName: string,
  takenUsernames: Set<string>,
  seedIndex = 1
): string {
  const asciiPart = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 20);
  if (
    asciiPart.length >= SCHEMA_LIMITS.USERNAME_MIN &&
    SCHEMA_LIMITS.USERNAME_PATTERN.test(asciiPart) &&
    !takenUsernames.has(asciiPart)
  ) {
    takenUsernames.add(asciiPart);
    return asciiPart;
  }

  let n = Math.max(1, seedIndex);
  while (n < 9999) {
    const candidate = `anesth${String(n).padStart(2, '0')}`;
    if (!takenUsernames.has(candidate)) {
      takenUsernames.add(candidate);
      return candidate;
    }
    n += 1;
  }
  const fallback = `staff.${Date.now().toString(36).slice(-6)}`;
  takenUsernames.add(fallback);
  return fallback;
}

export async function adminProvisionCredentialsForExistingStaff(params: {
  targets: UserProfile[];
  allUsers: UserProfile[];
  allRequests: LeaveRequest[];
  allShifts: ShiftAssignment[];
  defaultPassword: string;
  onProgress?: (progress: { current: number; total: number; displayName: string }) => void;
}): Promise<{
  provisionedCount: number;
  failedCount: number;
  credentials: Array<{ displayName: string; username: string; uid: string }>;
  errors: string[];
}> {
  if (params.defaultPassword.length < 6) {
    throw new BusinessValidationError('รหัสผ่านเริ่มต้นต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }

  const takenUsernames = new Set<string>(
    params.allUsers
      .map((u) => (u.username ? normalizeUsername(u.username) : ''))
      .filter(Boolean)
  );

  let workingUsers = [...params.allUsers];
  const credentials: Array<{ displayName: string; username: string; uid: string }> = [];
  const errors: string[] = [];
  let provisionedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < params.targets.length; i += 1) {
    const target = params.targets[i];
    params.onProgress?.({
      current: i + 1,
      total: params.targets.length,
      displayName: target.displayName,
    });

    if (!target.uid.startsWith('staff_')) {
      failedCount += 1;
      errors.push(`${target.displayName}: มีบัญชี Auth อยู่แล้ว`);
      continue;
    }

    try {
      let cleanUsername = '';
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const candidate = generateUniqueStaffUsername(
          target.displayName,
          takenUsernames,
          workingUsers.length + i + 1 + attempt
        );
        const existingLookup = await getDoc(doc(db, 'usernames', candidate));
        if (!existingLookup.exists()) {
          cleanUsername = candidate;
          break;
        }
      }
      if (!cleanUsername) {
        throw new Error('ไม่สามารถสุ่ม Username ที่ไม่ซ้ำได้');
      }

      const authEmailForLogin = `${cleanUsername}@${STAFF_AUTH_EMAIL_DOMAIN}`;
      const newUid = await provisionAuthUser(authEmailForLogin, params.defaultPassword);
      const oldUid = target.uid;

      const existingContact = await adminGetStaffContact(oldUid).catch(() => null);
      const reviewerUids = Array.from(
        new Set([
          ...workingUsers
            .filter((u) => u.role === 'supervisor' || u.role === 'hr' || u.role === 'admin')
            .map((u) => (u.uid === oldUid ? newUid : u.uid)),
          ...(target.role !== 'staff' ? [newUid] : []),
        ])
      ).slice(0, 20);

      const safeName = clampString(target.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่';
      const safePos = clampString(target.position, SCHEMA_LIMITS.POSITION_MAX) || 'เจ้าหน้าที่';

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', newUid), {
        uid: newUid,
        username: cleanUsername,
        ...(target.photoUrl ? { photoUrl: target.photoUrl } : {}),
        displayName: safeName,
        position: safePos,
        departmentGroup: target.departmentGroup,
        employmentType: target.employmentType,
        role: target.role,
        ...(target.serviceTenureYears !== undefined
          ? { serviceTenureYears: target.serviceTenureYears }
          : {}),
        annualQuota: target.annualQuota,
        annualCarryOver: target.annualCarryOver,
        annualUsed: target.annualUsed,
        sickQuota: target.sickQuota,
        sickUsed: target.sickUsed,
        personalQuota: target.personalQuota,
        personalUsed: target.personalUsed,
        trainingUsed: target.trainingUsed ?? 0,
        maternityUsed: target.maternityUsed ?? 0,
        ordinationUsed: target.ordinationUsed ?? 0,
        authorizedReviewerUids: reviewerUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', newUid, 'private', 'contact'), {
        uid: newUid,
        email: existingContact?.email || '',
        phone: existingContact?.phone || '',
        lineUserId: existingContact?.lineUserId || '',
        emailNotifyEnabled: existingContact?.emailNotifyEnabled ?? true,
        lineNotifyEnabled: existingContact?.lineNotifyEnabled ?? true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staff_directory', newUid), {
        uid: newUid,
        displayName: safeName,
        position: safePos,
        departmentGroup: target.departmentGroup,
        ...(target.photoUrl ? { photoUrl: target.photoUrl } : {}),
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'usernames', cleanUsername), {
        username: cleanUsername,
        authEmail: authEmailForLogin,
        uid: newUid,
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'login_roster', newUid), {
        username: cleanUsername,
        uid: newUid,
        displayName: safeName,
        position: safePos,
        departmentGroup: target.departmentGroup,
        hasPasswordAccount: true,
        isActive: true,
        updatedAt: serverTimestamp(),
      });

      // Migrate leave requests referencing oldUid
      const relatedRequests = params.allRequests.filter(
        (r) => r.applicantUid === oldUid || r.substituteUid === oldUid
      );
      relatedRequests.forEach((req) => {
        const nextReqId = req.requestId;
        const nextApplicantUid = req.applicantUid === oldUid ? newUid : req.applicantUid;
        const nextSubstituteUid = req.substituteUid === oldUid ? newUid : req.substituteUid;
        // Recreate under a fresh ID when applicantUid changes because applicantUid is immutable on update
        if (req.applicantUid === oldUid) {
          const clonedReqId = generateSafeId('lvmig');
          batch.set(doc(db, 'leave_requests', clonedReqId), {
            ...req,
            requestId: clonedReqId,
            applicantUid: nextApplicantUid,
            substituteUid: nextSubstituteUid,
            authorizedReviewerUids: reviewerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.delete(doc(db, 'leave_requests', nextReqId));

          batch.set(doc(db, 'leave_coverage', clonedReqId), {
            requestId: clonedReqId,
            createdByUid: newUid,
            applicantName: req.applicantName,
            departmentGroup: req.departmentGroup,
            leaveType: req.leaveType,
            startDate: req.startDate,
            endDate: req.endDate,
            ...(req.selectedDates ? { selectedDates: req.selectedDates } : {}),
            ...(req.dayDetails
              ? {
                  dayLeaveTypes: req.dayDetails.map((d) => ({
                    date: d.date,
                    leaveType: d.leaveType,
                    ...(d.status ? { status: d.status } : {}),
                  })),
                }
              : {}),
            ...(req.dayPortion ? { dayPortion: req.dayPortion } : {}),
            status: req.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.delete(doc(db, 'leave_coverage', nextReqId));
        } else {
          batch.update(doc(db, 'leave_requests', nextReqId), {
            substituteUid: nextSubstituteUid,
            updatedAt: serverTimestamp(),
          });
        }
      });

      // Migrate shift assignments referencing oldUid
      const relatedShifts = params.allShifts.filter((s) => s.staffUid === oldUid);
      relatedShifts.forEach((shift) => {
        batch.update(doc(db, 'shift_assignments', shift.shiftId), {
          staffUid: newUid,
          updatedAt: serverTimestamp(),
        });
      });

      // Delete old placeholder records
      batch.delete(doc(db, 'users', oldUid, 'private', 'contact'));
      batch.delete(doc(db, 'staff_directory', oldUid));
      batch.delete(doc(db, 'login_roster', oldUid));
      batch.delete(doc(db, 'users', oldUid));

      await batch.commit();

      workingUsers = workingUsers.map((u) =>
        u.uid === oldUid ? { ...u, uid: newUid, username: cleanUsername } : u
      );
      credentials.push({ displayName: safeName, username: cleanUsername, uid: newUid });
      provisionedCount += 1;
    } catch (err) {
      failedCount += 1;
      errors.push(
        `${target.displayName}: ${err instanceof Error ? err.message : 'ไม่สามารถออกรหัสผ่านได้'}`
      );
    }
  }

  if (provisionedCount > 0) {
    await writeAuditLog({
      actorUid: auth.currentUser?.uid || '',
      actorName: auth.currentUser?.displayName || auth.currentUser?.email || 'ผู้ดูแลระบบ',
      action: 'admin_provision_staff_credentials',
      targetType: 'login_roster',
      targetId: 'bulk_credentials',
      summary: `ออก Username และรหัสผ่านเริ่มต้นให้สมาชิกเดิม ${provisionedCount} รายชื่อ`,
    }).catch(() => undefined);
  }

  return { provisionedCount, failedCount, credentials, errors };
}

export async function uploadPublicMediaImage(file: File): Promise<{ name: string; url: string }> {
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('ขนาดรูปภาพต้องไม่เกิน 3 MB');
  }
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });

  const idToken = await auth.currentUser?.getIdToken();
  const resp = await fetch('/api/media', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type,
      base64Data,
    }),
  });

  const parsed = await parseApiJsonResponse<{ ok?: boolean; name?: string; url?: string; error?: string }>(resp);
  if (parsed.isHtmlOrNonJson) {
    throw new Error('ไม่พบบริการอัปโหลดรูปภาพบนเซิร์ฟเวอร์ (หากเปิดผ่านลิงก์ Static สามารถวาง URL รูปภาพภายนอกแทนได้)');
  }
  const data = parsed.data;
  if (!parsed.ok || !data?.url) {
    throw new Error(data?.error || 'อัปโหลดรูปภาพไม่สำเร็จ');
  }
  return {
    name: clampString(data.name || file.name, SCHEMA_LIMITS.ATTACHMENT_NAME_MAX),
    url: clampString(data.url, SCHEMA_LIMITS.ATTACHMENT_URL_MAX),
  };
}

export async function uploadPopupVideo(file: File): Promise<{ name: string; url: string }> {
  const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
  if (!allowedVideoTypes.includes(file.type) && !/\.(mp4|webm|mov)$/i.test(file.name)) {
    throw new Error('รองรับเฉพาะไฟล์วิดีโอ MP4, WebM หรือ MOV เท่านั้น');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('ขนาดวิดีโอประชาสัมพันธ์ต้องไม่เกิน 25 MB');
  }
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนอัปโหลดวิดีโอ');
  }

  const resp = await fetch('/api/popup-video', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'video/mp4',
      'X-File-Name': encodeURIComponent(file.name || 'pr-video.mp4'),
      Authorization: `Bearer ${idToken}`,
    },
    body: file,
  });

  const parsed = await parseApiJsonResponse<{ ok?: boolean; name?: string; url?: string; error?: string }>(resp);
  if (parsed.isHtmlOrNonJson) {
    throw new Error('ไม่พบบริการอัปโหลดวิดีโอบนเซิร์ฟเวอร์ (หากเปิดผ่านลิงก์ Static สามารถวางลิงก์วิดีโอ HTTPS แทนได้)');
  }
  const data = parsed.data;
  if (!parsed.ok || !data?.url) {
    throw new Error(data?.error || 'อัปโหลดวิดีโอไม่สำเร็จ');
  }
  return {
    name: clampString(data.name || file.name, SCHEMA_LIMITS.ATTACHMENT_NAME_MAX),
    url: clampString(data.url, SCHEMA_LIMITS.ATTACHMENT_URL_MAX),
  };
}

export async function updateWelcomePopupConfig(params: {
  actor: UserProfile;
  config: Omit<WelcomePopupConfig, 'updatedAt' | 'updatedByName'>;
}): Promise<void> {
  const cleanTitle = clampString(params.config.title, 160) || 'ประชาสัมพันธ์กลุ่มงานวิสัญญีวิทยา';
  const cleanBadge = clampString(params.config.badgeText, 60);
  const cleanMessage = clampString(params.config.message, 1200);
  const cleanImage = clampString(params.config.imageUrl, 300);
  const cleanVideo = clampString(params.config.videoUrl, 300);
  const cleanCtaLabel = clampString(params.config.ctaLabel, 60) || 'เข้าสู่หน้าเว็บไซต์หลัก';
  const cleanExternal = clampString(params.config.ctaExternalUrl, 300);
  const safeExternal = cleanExternal.startsWith('https://') ? cleanExternal : '';

  try {
    await setDoc(doc(db, 'department_config', 'welcome_popup'), {
      enabled: Boolean(params.config.enabled),
      badgeText: cleanBadge,
      title: cleanTitle,
      message: cleanMessage,
      mediaMode: params.config.mediaMode,
      imageUrl: cleanImage,
      videoUrl: cleanVideo,
      ctaLabel: cleanCtaLabel,
      ctaTarget: params.config.ctaTarget,
      ctaExternalUrl: safeExternal,
      allowDismissToday: Boolean(params.config.allowDismissToday),
      updatedByName: clampString(params.actor.displayName, SCHEMA_LIMITS.NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'department_config/welcome_popup');
  }
}

export async function publishAnnouncement(params: {
  author: UserProfile;
  title: string;
  category: AnnouncementCategory;
  summary: string;
  imageUrl?: string;
  publishedDate: string;
  isPinned: boolean;
  isPublished?: boolean;
  announcementId?: string;
}): Promise<void> {
  const announcementId =
    params.announcementId && SCHEMA_LIMITS.ID_PATTERN.test(params.announcementId)
      ? params.announcementId
      : generateSafeId('ann');
  const safeImageUrl = clampString(params.imageUrl || '', SCHEMA_LIMITS.ATTACHMENT_URL_MAX);
  try {
    await setDoc(doc(db, 'announcements', announcementId), {
      announcementId,
      title: clampString(params.title, SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX),
      category: params.category,
      summary: clampString(params.summary, SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX),
      ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
      publishedDate: params.publishedDate,
      authorUid: params.author.uid,
      authorName: clampString(params.author.displayName, SCHEMA_LIMITS.NAME_MAX),
      isPinned: Boolean(params.isPinned),
      isPublished: params.isPublished !== undefined ? Boolean(params.isPublished) : true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${announcementId}`);
  }
}

export async function adminUpdateAnnouncement(
  announcement: Announcement,
  updates: {
    title: string;
    category: AnnouncementCategory;
    summary: string;
    imageUrl?: string;
    publishedDate: string;
    isPinned: boolean;
    isPublished: boolean;
  }
): Promise<void> {
  const safeImageUrl = clampString(updates.imageUrl || '', SCHEMA_LIMITS.ATTACHMENT_URL_MAX);
  try {
    await updateDoc(doc(db, 'announcements', announcement.announcementId), {
      title: clampString(updates.title, SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX),
      category: updates.category,
      summary: clampString(updates.summary, SCHEMA_LIMITS.ANNOUNCEMENT_SUMMARY_MAX),
      imageUrl: safeImageUrl,
      publishedDate: updates.publishedDate,
      isPinned: Boolean(updates.isPinned),
      isPublished: Boolean(updates.isPublished),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${announcement.announcementId}`);
  }
}

export async function removeAnnouncement(announcementId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${announcementId}`);
  }
}

export async function broadcastNewsNotification(params: {
  title: string;
  category: AnnouncementCategory;
  summary: string;
  publishedDate: string;
  senderName: string;
  recipientEmails?: string[];
}): Promise<{ lineSent: boolean; emailSentCount: number; detail: string }> {
  const idToken = await auth.currentUser?.getIdToken();
  const resp = await fetch('/api/notify-news-broadcast', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      title: clampString(params.title, SCHEMA_LIMITS.ANNOUNCEMENT_TITLE_MAX),
      categoryLabel: ANNOUNCEMENT_CATEGORY_LABELS[params.category] || 'ข่าวประชาสัมพันธ์',
      summary: clampString(params.summary, 800),
      publishedDate: params.publishedDate,
      senderName: clampString(params.senderName, SCHEMA_LIMITS.NAME_MAX),
      recipientEmails: params.recipientEmails || [],
    }),
  });
  const parsed = await parseApiJsonResponse<{
    ok?: boolean;
    lineSent?: boolean;
    emailSentCount?: number;
    detail?: string;
    error?: string;
  }>(resp);
  if (parsed.isHtmlOrNonJson) {
    throw new Error(`ไม่สามารถเชื่อมต่อบริการส่งแจ้งเตือนข่าวสารได้ (HTTP ${resp.status})`);
  }
  const data = parsed.data;
  if (!parsed.ok || !data) {
    throw new Error(data?.error || `ส่งแจ้งเตือนข่าวสารไม่สำเร็จ (HTTP ${resp.status})`);
  }
  return {
    lineSent: Boolean(data.lineSent),
    emailSentCount: Number(data.emailSentCount || 0),
    detail: data.detail || 'ดำเนินการส่งแจ้งเตือนข่าวสารแล้ว',
  };
}

function sanitizeGalleryImages(coverUrl: string, gallery?: string[]): string[] {
  const combined = [coverUrl, ...(gallery || [])]
    .map((u) => clampString(u, SCHEMA_LIMITS.ATTACHMENT_URL_MAX))
    .filter(Boolean);
  return Array.from(new Set(combined)).slice(0, MAX_ALBUM_GALLERY_PHOTOS);
}

export async function createActivityAlbum(params: {
  author: UserProfile;
  title: string;
  category: ActivityCategory;
  eventDate: string;
  description: string;
  imageUrl: string;
  galleryImages?: string[];
  photographer: string;
  isPinned: boolean;
  isPublished?: boolean;
  albumId?: string;
}): Promise<string> {
  const albumId =
    params.albumId && SCHEMA_LIMITS.ID_PATTERN.test(params.albumId)
      ? params.albumId
      : generateSafeId('alb');
  const safeImageUrl = clampString(params.imageUrl, SCHEMA_LIMITS.ATTACHMENT_URL_MAX);
  const safeGallery = sanitizeGalleryImages(safeImageUrl, params.galleryImages);
  const primaryImage = safeImageUrl || safeGallery[0] || '';
  if (!primaryImage) {
    throw new BusinessValidationError('กรุณาอัปโหลดรูปภาพหรือระบุ URL รูปภาพกิจกรรม');
  }
  try {
    await setDoc(doc(db, 'activity_albums', albumId), {
      albumId,
      title: clampString(params.title, SCHEMA_LIMITS.ALBUM_TITLE_MAX) || 'ภาพกิจกรรมหน่วยงาน',
      category: params.category,
      eventDate: SCHEMA_LIMITS.DATE_PATTERN.test(params.eventDate)
        ? params.eventDate
        : new Date().toISOString().slice(0, 10),
      description: clampString(params.description, SCHEMA_LIMITS.ALBUM_DESC_MAX) || '-',
      imageUrl: primaryImage,
      galleryImages: safeGallery,
      photographer: clampString(params.photographer, SCHEMA_LIMITS.PHOTOGRAPHER_MAX),
      isPinned: Boolean(params.isPinned),
      isPublished: params.isPublished !== undefined ? Boolean(params.isPublished) : true,
      authorUid: params.author.uid,
      authorName: clampString(params.author.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.author.uid,
      actorName: params.author.displayName,
      action: 'album_create',
      targetType: 'activity_album',
      targetId: albumId,
      summary: `เพิ่มภาพกิจกรรม (${ACTIVITY_CATEGORY_LABELS[params.category]}): ${params.title} (${safeGallery.length} ภาพ)`,
    });
    return albumId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activity_albums/${albumId}`);
  }
}

export async function updateActivityAlbum(
  album: ActivityAlbumItem,
  updates: {
    title: string;
    category: ActivityCategory;
    eventDate: string;
    description: string;
    imageUrl: string;
    galleryImages?: string[];
    photographer: string;
    isPinned: boolean;
    isPublished: boolean;
  }
): Promise<void> {
  const safeCover = clampString(updates.imageUrl, SCHEMA_LIMITS.ATTACHMENT_URL_MAX) || album.imageUrl;
  const safeGallery = sanitizeGalleryImages(safeCover, updates.galleryImages ?? album.galleryImages);
  try {
    await updateDoc(doc(db, 'activity_albums', album.albumId), {
      title: clampString(updates.title, SCHEMA_LIMITS.ALBUM_TITLE_MAX) || album.title,
      category: updates.category,
      eventDate: SCHEMA_LIMITS.DATE_PATTERN.test(updates.eventDate)
        ? updates.eventDate
        : album.eventDate,
      description: clampString(updates.description, SCHEMA_LIMITS.ALBUM_DESC_MAX) || '-',
      imageUrl: safeCover,
      galleryImages: safeGallery,
      photographer: clampString(updates.photographer, SCHEMA_LIMITS.PHOTOGRAPHER_MAX),
      isPinned: Boolean(updates.isPinned),
      isPublished: Boolean(updates.isPublished),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `activity_albums/${album.albumId}`);
  }
}

export async function deleteActivityAlbum(albumId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activity_albums', albumId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `activity_albums/${albumId}`);
  }
}

export async function adminDeleteNotificationLog(logId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notification_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notification_logs/${logId}`);
  }
}

export function exportLeaveBalancesCsv(users: UserProfile[]): void {
  const headers = [
    'ชื่อ-นามสกุล',
    'ตำแหน่ง',
    'สายงาน',
    'ประเภทบุคลากร',
    'สิทธิลาพักผ่อนประจำปี',
    'ลาพักผ่อนสะสม',
    'รวมสิทธิพักผ่อน',
    'ใช้ไป (พักผ่อน)',
    'คงเหลือ (พักผ่อน)',
    'ใช้ไป (ลาป่วย)',
    'คงเหลือ (ลาป่วย)',
    'ใช้ไป (ลากิจ)',
    'คงเหลือ (ลากิจ)',
  ];

  const groupTh: Record<string, string> = {
    anesthesiologist: 'วิสัญญีแพทย์',
    nurse_anesthetist: 'พยาบาลวิสัญญี',
    support_staff: 'เจ้าหน้าที่สนับสนุน',
  };
  const empTh: Record<string, string> = {
    civil_servant: 'ข้าราชการ',
    government_employee: 'พนักงานราชการ',
    ministry_staff: 'พนักงานกระทรวงสาธารณสุข',
  };

  const rows = users.map((u) => {
    const totalAnnual = (u.annualQuota || 0) + (u.annualCarryOver || 0);
    const remAnnual = Math.max(0, totalAnnual - (u.annualUsed || 0));
    const remSick = Math.max(0, (u.sickQuota || 0) - (u.sickUsed || 0));
    const remPersonal = Math.max(0, (u.personalQuota || 0) - (u.personalUsed || 0));
    return [
      u.displayName,
      u.position,
      groupTh[u.departmentGroup] || u.departmentGroup,
      empTh[u.employmentType] || u.employmentType,
      u.annualQuota,
      u.annualCarryOver,
      totalAnnual,
      u.annualUsed,
      remAnnual,
      u.sickUsed,
      remSick,
      u.personalUsed,
      remPersonal,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `รายงานสรุปวันลาคงเหลือ_วิสัญญี_รพสุรินทร์_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --- Immutable Audit Trail Helper ---

export async function writeAuditLog(params: {
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  reviewerUids?: string[];
}): Promise<void> {
  const effectiveActorUid = auth.currentUser?.uid || params.actorUid;
  if (!effectiveActorUid || !SCHEMA_LIMITS.ID_PATTERN.test(effectiveActorUid)) {
    return;
  }
  const auditId = generateSafeId('aud');
  const activeReviewers = await getActiveReviewerUids();
  const mergedReviewers = Array.from(
    new Set([...(params.reviewerUids || []), ...activeReviewers, effectiveActorUid])
  )
    .filter((id) => SCHEMA_LIMITS.ID_PATTERN.test(id))
    .slice(0, 20);

  try {
    await setDoc(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: effectiveActorUid,
      actorName: clampString(params.actorName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      action: clampString(params.action, 80) || 'system_action',
      targetType: clampString(params.targetType, 60) || 'record',
      targetId: clampString(params.targetId, SCHEMA_LIMITS.ID_MAX) || auditId,
      summary: clampString(params.summary, SCHEMA_LIMITS.AUDIT_SUMMARY_MAX) || 'บันทึกกิจกรรมระบบ',
      authorizedReviewerUids: mergedReviewers,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal so audit write never blocks already-committed business actions
  }
}

// --- OR Shift Assignments & Online Shift Swaps ---

export async function createShiftAssignment(params: {
  staff: UserProfile;
  date: string;
  shiftType: ShiftType;
  location: string;
  actor: UserProfile;
}): Promise<string> {
  if (!SCHEMA_LIMITS.DATE_PATTERN.test(params.date)) {
    throw new BusinessValidationError('รูปแบบวันที่ไม่ถูกต้อง');
  }
  const shiftId = generateSafeId('shf');
  const reviewerUids = await getActiveReviewerUids();
  const mergedReviewers = Array.from(
    new Set([...(params.staff.authorizedReviewerUids || []), ...reviewerUids, params.actor.uid])
  ).slice(0, 20);

  const safeLocation = clampString(params.location, SCHEMA_LIMITS.LOCATION_MAX) || 'ห้องผ่าตัด (OR)';

  try {
    await setDoc(doc(db, 'shift_assignments', shiftId), {
      shiftId,
      staffUid: params.staff.uid,
      staffName: clampString(params.staff.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      departmentGroup: params.staff.departmentGroup,
      date: params.date,
      shiftType: params.shiftType,
      location: safeLocation,
      createdByUid: params.actor.uid,
      authorizedReviewerUids: mergedReviewers,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      action: 'shift_assign_create',
      targetType: 'shift_assignment',
      targetId: shiftId,
      summary: `จัดตารางเวร ${params.shiftType} วันที่ ${params.date} ให้ ${params.staff.displayName} (${safeLocation})`,
      reviewerUids: mergedReviewers,
    });
    return shiftId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shift_assignments/${shiftId}`);
  }
}

export async function deleteShiftAssignment(shift: ShiftAssignment, actor: UserProfile): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shift_assignments', shift.shiftId));
    await writeAuditLog({
      actorUid: actor.uid,
      actorName: actor.displayName,
      action: 'shift_assign_delete',
      targetType: 'shift_assignment',
      targetId: shift.shiftId,
      summary: `ลบเวร ${shift.shiftType} วันที่ ${shift.date} ของ ${shift.staffName}`,
      reviewerUids: shift.authorizedReviewerUids,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shift_assignments/${shift.shiftId}`);
  }
}

export async function createShiftSwapRequest(params: {
  shift: ShiftAssignment;
  requester: UserProfile;
  targetUid: string;
  targetName: string;
  reason: string;
}): Promise<string> {
  if (params.shift.staffUid !== params.requester.uid) {
    throw new BusinessValidationError('สามารถขอสลับได้เฉพาะเวรที่ได้รับมอบหมายเป็นของตนเองเท่านั้น');
  }
  const safeTargetName = clampString(params.targetName, SCHEMA_LIMITS.NAME_MAX);
  if (!safeTargetName) {
    throw new BusinessValidationError('กรุณาระบุชื่อเพื่อนร่วมงานที่ต้องการขอสลับเวรด้วย');
  }
  const cleanTargetUid = params.targetUid.trim();
  if (cleanTargetUid && !SCHEMA_LIMITS.ID_PATTERN.test(cleanTargetUid)) {
    throw new BusinessValidationError('รหัสผู้รับเวรแทน (UID) ไม่ถูกต้อง');
  }

  const swapId = generateSafeId('swp');
  const reviewerUids = await getActiveReviewerUids();
  const mergedReviewers = Array.from(
    new Set([...(params.requester.authorizedReviewerUids || []), ...(params.shift.authorizedReviewerUids || []), ...reviewerUids])
  ).slice(0, 20);

  try {
    await setDoc(doc(db, 'shift_swaps', swapId), {
      swapId,
      shiftId: params.shift.shiftId,
      shiftDate: params.shift.date,
      shiftType: params.shift.shiftType,
      requesterUid: params.requester.uid,
      requesterName: clampString(params.requester.displayName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      targetUid: cleanTargetUid,
      targetName: safeTargetName,
      reason: clampString(params.reason, SCHEMA_LIMITS.REASON_MAX) || 'ขอแลกเวรปฏิบัติงาน',
      targetStatus: 'pending',
      supervisorStatus: 'pending',
      reviewedByUid: '',
      reviewedByName: '',
      authorizedReviewerUids: mergedReviewers,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return swapId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shift_swaps/${swapId}`);
  }
}

export async function respondToShiftSwapTarget(
  swapId: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'shift_swaps', swapId), {
      targetStatus: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shift_swaps/${swapId}`);
  }
}

export async function cancelOwnShiftSwapRequest(swapId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shift_swaps', swapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shift_swaps/${swapId}`);
  }
}

export async function reviewShiftSwapRequest(params: {
  swap: ShiftSwapRequest;
  reviewer: UserProfile;
  decision: 'approved' | 'rejected';
  resolvedTargetUser?: UserProfile | null;
}): Promise<void> {
  const swapRef = doc(db, 'shift_swaps', params.swap.swapId);
  const shiftRef = doc(db, 'shift_assignments', params.swap.shiftId);

  const finalTargetUid = params.resolvedTargetUser?.uid || params.swap.targetUid;
  const finalTargetName = clampString(
    params.resolvedTargetUser?.displayName || params.swap.targetName,
    SCHEMA_LIMITS.NAME_MAX
  );

  if (params.decision === 'approved' && (!finalTargetUid || !SCHEMA_LIMITS.ID_PATTERN.test(finalTargetUid))) {
    throw new BusinessValidationError('กรุณาเลือกเจ้าหน้าที่ผู้รับเวรแทนจากรายชื่อก่อนกดอนุมัติสลับเวร');
  }

  try {
    await runTransaction(db, async (tx) => {
      const swapSnap = await tx.get(swapRef);
      if (!swapSnap.exists()) {
        throw new BusinessValidationError('ไม่พบคำขอสลับเวรนี้ในระบบ');
      }
      const curSwap = swapSnap.data() as ShiftSwapRequest;
      if (curSwap.supervisorStatus !== 'pending') {
        throw new BusinessValidationError('คำขอสลับเวรนี้ได้รับการพิจารณาไปแล้ว');
      }

      const shiftSnap = await tx.get(shiftRef);

      tx.update(swapRef, {
        targetUid: finalTargetUid,
        targetName: finalTargetName,
        targetStatus:
          params.decision === 'approved'
            ? 'accepted'
            : curSwap.targetStatus,
        supervisorStatus: params.decision,
        reviewedByUid: params.reviewer.uid,
        reviewedByName: clampString(params.reviewer.displayName, SCHEMA_LIMITS.NAME_MAX),
        updatedAt: serverTimestamp(),
      });

      if (params.decision === 'approved' && shiftSnap.exists()) {
        const curShift = shiftSnap.data() as ShiftAssignment;
        tx.update(shiftRef, {
          staffUid: finalTargetUid,
          staffName: finalTargetName,
          departmentGroup: params.resolvedTargetUser?.departmentGroup || curShift.departmentGroup,
          updatedAt: serverTimestamp(),
        });
      }
    });

    await writeAuditLog({
      actorUid: params.reviewer.uid,
      actorName: params.reviewer.displayName,
      action: params.decision === 'approved' ? 'shift_swap_approve' : 'shift_swap_reject',
      targetType: 'shift_swap',
      targetId: params.swap.swapId,
      summary: `${params.decision === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ'}การสลับเวรวันที่ ${params.swap.shiftDate}: ${params.swap.requesterName} → ${finalTargetName}`,
      reviewerUids: params.swap.authorizedReviewerUids,
    });
  } catch (error) {
    if (error instanceof BusinessValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `shift_swaps/${params.swap.swapId}`);
  }
}

// --- Fiscal Year-End Carry-Over Processor (1 ต.ค.) ---

export async function runFiscalYearEndRollover(params: {
  allUsers: UserProfile[];
  maxCarryOverCap: number;
  useSeniorityCap?: boolean;
  actor: UserProfile;
}): Promise<{ updatedUsersCount: number; totalCarriedDays: number }> {
  const safeCap = Math.max(0, Math.min(60, Number(params.maxCarryOverCap) || 20));
  let updatedUsersCount = 0;
  let totalCarriedDays = 0;

  try {
    const CHUNK_SIZE = 350;
    for (let i = 0; i < params.allUsers.length; i += CHUNK_SIZE) {
      const slice = params.allUsers.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      slice.forEach((user) => {
        const totalAnnualAvailable = (user.annualQuota || 0) + (user.annualCarryOver || 0);
        const remainingAnnual = Math.max(0, totalAnnualAvailable - (user.annualUsed || 0));
        const userCap = params.useSeniorityCap
          ? Math.max(
              0,
              getAnnualCarryOverCap(user.serviceTenureYears, user.employmentType) -
                (user.annualQuota || 10)
            )
          : safeCap;
        const nextCarryOver = Math.min(userCap, Math.round(remainingAnnual * 2) / 2);
        totalCarriedDays += nextCarryOver;
        updatedUsersCount += 1;

        batch.update(doc(db, 'users', user.uid), {
          annualCarryOver: nextCarryOver,
          annualUsed: 0,
          sickUsed: 0,
          personalUsed: 0,
          trainingUsed: 0,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    await writeAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      action: 'fiscal_year_rollover',
      targetType: 'system_quota',
      targetId: `fy_${new Date().toISOString().slice(0, 10)}`,
      summary: `ประมวลผลยกยอดวันลาสิ้นปีงบประมาณ (${updatedUsersCount} คน, ${
        params.useSeniorityCap
          ? 'คำนวณตามประเภทบุคลากรและอายุงานอัตโนมัติ (พกส. 15 / ข้าราชการ 20–30 วัน)'
          : `เพดานสะสม ${safeCap} วัน`
      }, ยอดยกไปรวม ${totalCarriedDays} วัน)`,
    });

    return { updatedUsersCount, totalCarriedDays };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users');
  }
}

// --- Pre-Leave 1-Day Advance Reminder Dispatcher ---

export async function dispatchPreLeaveReminders(params: {
  requests: LeaveRequest[];
  targetDate: string;
  actor: UserProfile;
}): Promise<{
  totalTargets: number;
  emailsSent: number;
  linesSent: number;
  summaryDetail: string;
}> {
  const dueRequests = params.requests.filter(
    (r) => r.status === 'approved' && resolveActiveRequestDates(r, 90).includes(params.targetDate)
  );

  if (dueRequests.length === 0) {
    return {
      totalTargets: 0,
      emailsSent: 0,
      linesSent: 0,
      summaryDetail: `ไม่มีผู้ที่เริ่มวันลาอนุมัติในวันที่ ${params.targetDate}`,
    };
  }

  const reminderPayload = await Promise.all(
    dueRequests.slice(0, 50).map(async (r) => {
      let recipientEmail = '';
      let recipientLineUserId = '';
      let allowEmail = r.notifyEmail;
      let allowLine = r.notifyLine;
      try {
        const contactSnap = await getDoc(doc(db, 'users', r.applicantUid, 'private', 'contact'));
        if (contactSnap.exists()) {
          const c = contactSnap.data() as UserPrivateContact;
          recipientEmail = c.email || '';
          recipientLineUserId = c.lineUserId || '';
          allowEmail = allowEmail || c.emailNotifyEnabled;
          allowLine = allowLine || c.lineNotifyEnabled;
        }
      } catch {
        // Non-fatal fallback
      }
      const targetDayType = resolveDayLeaveType(r, params.targetDate);
      return {
        requestId: r.requestId,
        applicantUid: r.applicantUid,
        applicantName: r.applicantName,
        leaveType: targetDayType,
        leaveTypeLabelOverride: LEAVE_TYPE_LABELS[targetDayType],
        startDate: r.startDate,
        endDate: r.endDate,
        totalDays: r.totalDays,
        dayPortion: r.dayPortion || 'full',
        substituteName: r.substituteName,
        recipientEmail,
        recipientLineUserId,
        notifyEmail: allowEmail,
        notifyLine: allowLine,
      };
    })
  );

  const idToken = await auth.currentUser?.getIdToken();
  const resp = await fetch('/api/notify-preleave-reminders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      targetDate: params.targetDate,
      reminders: reminderPayload,
    }),
  });

  const parsed = await parseApiJsonResponse<{
    results: Array<{
      requestId: string;
      applicantUid: string;
      applicantName: string;
      emailSent: boolean;
      lineSent: boolean;
      detail: string;
    }>;
    summaryLineSent: boolean;
    summaryDetail: string;
    error?: string;
  }>(resp);

  if (!parsed.ok || !parsed.data || parsed.isHtmlOrNonJson) {
    throw new Error(parsed.data?.error || `เซิร์ฟเวอร์แจ้งเตือนตอบกลับ HTTP ${resp.status}`);
  }

  const data = parsed.data;

  let emailsSent = 0;
  let linesSent = 0;

  for (const res of data.results || []) {
    if (res.emailSent) emailsSent += 1;
    if (res.lineSent) linesSent += 1;
    const orig = dueRequests.find((r) => r.requestId === res.requestId);
    const logId = generateSafeId('nlog');
    try {
      await setDoc(doc(db, 'notification_logs', logId), {
        logId,
        leaveRequestId: res.requestId || logId,
        recipientUid: res.applicantUid,
        recipientName: clampString(res.applicantName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
        emailSent: Boolean(res.emailSent),
        lineSent: Boolean(res.lineSent),
        deliveryDetail: clampString(`[เตือนล่วงหน้า 1 วัน · ${params.targetDate}] ${res.detail}`, 400),
        dispatchedByUid: params.actor.uid,
        authorizedReviewerUids: orig?.authorizedReviewerUids.slice(0, 20) || [params.actor.uid],
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal log error
    }
  }

  await writeAuditLog({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    action: 'preleave_reminder_dispatch',
    targetType: 'notification_batch',
    targetId: `rem_${params.targetDate}`,
    summary: `ส่งแจ้งเตือนล่วงหน้า 1 วัน สำหรับผู้เริ่มลาวันที่ ${params.targetDate} จำนวน ${dueRequests.length} ราย (Email ${emailsSent}, LINE ${linesSent})`,
  });

  return {
    totalTargets: dueRequests.length,
    emailsSent,
    linesSent,
    summaryDetail: data.summaryDetail,
  };
}

// --- ITA Transparency Feedback Box ---

export async function submitItaFeedback(params: {
  senderUid: string;
  senderName: string;
  category: ItaFeedbackCategory;
  subject: string;
  message: string;
}): Promise<string> {
  const feedbackId = generateSafeId('ita');
  const reviewerUids = await getActiveReviewerUids();

  try {
    await setDoc(doc(db, 'ita_feedback', feedbackId), {
      feedbackId,
      senderUid: params.senderUid,
      senderName: clampString(params.senderName, SCHEMA_LIMITS.NAME_MAX) || 'เจ้าหน้าที่',
      category: params.category,
      subject: clampString(params.subject, SCHEMA_LIMITS.FEEDBACK_SUBJECT_MAX) || 'ข้อเสนอแนะ',
      message: clampString(params.message, SCHEMA_LIMITS.FEEDBACK_MESSAGE_MAX) || '-',
      status: 'new' as ItaFeedbackStatus,
      adminReply: '',
      authorizedReviewerUids: reviewerUids.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return feedbackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ita_feedback/${feedbackId}`);
  }
}

export async function replyItaFeedback(params: {
  feedback: ItaFeedbackItem;
  status: ItaFeedbackStatus;
  adminReply: string;
  actor: UserProfile;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'ita_feedback', params.feedback.feedbackId), {
      status: params.status,
      adminReply: clampString(params.adminReply, SCHEMA_LIMITS.NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      action: 'ita_feedback_reply',
      targetType: 'ita_feedback',
      targetId: params.feedback.feedbackId,
      summary: `อัปเดตสถานะ ITA "${params.feedback.subject}" เป็น ${params.status}`,
      reviewerUids: params.feedback.authorizedReviewerUids,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ita_feedback/${params.feedback.feedbackId}`);
  }
}

export async function adminDeleteItaFeedback(feedbackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ita_feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ita_feedback/${feedbackId}`);
  }
}

// --- Self-Service Member Registration & HR Verification ---

export async function checkUsernameAvailability(rawUsername: string): Promise<{
  available: boolean;
  normalized: string;
  reason?: string;
}> {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized) {
    return {
      available: false,
      normalized: '',
      reason: 'กรุณากรอกชื่อผู้ใช้งาน (Username)',
    };
  }
  if (
    normalized.length < SCHEMA_LIMITS.USERNAME_MIN ||
    normalized.length > SCHEMA_LIMITS.USERNAME_MAX ||
    !SCHEMA_LIMITS.USERNAME_PATTERN.test(normalized)
  ) {
    return {
      available: false,
      normalized,
      reason: `Username ต้องยาว ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร (ใช้ได้เฉพาะ a-z, 0-9, ., _, -)`,
    };
  }
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (snap.exists()) {
      return {
        available: false,
        normalized,
        reason: `ชื่อผู้ใช้งาน "${normalized}" มีผู้ใช้งานแล้ว กรุณาเลือกชื่ออื่น`,
      };
    }
    return { available: true, normalized };
  } catch {
    return {
      available: false,
      normalized,
      reason: 'ไม่สามารถตรวจสอบชื่อผู้ใช้งานได้ในขณะนี้',
    };
  }
}

export interface SelfRegistrationInput {
  authMethod: MemberRegistrationAuthMethod;
  username: string;
  password?: string;
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
  employmentType: EmploymentType;
  serviceTenureYears: number;
  email: string;
  phone: string;
  lineUserId: string;
  emailNotifyEnabled: boolean;
  lineNotifyEnabled: boolean;
  note: string;
  photoFile?: File | null;
}

export async function submitSelfRegistrationApplication(
  params: SelfRegistrationInput
): Promise<{ uid: string; registrationId: string; username: string }> {
  const safeName = clampString(params.displayName, SCHEMA_LIMITS.NAME_MAX);
  const safePos = clampString(params.position, SCHEMA_LIMITS.POSITION_MAX);
  if (!safeName) {
    throw new BusinessValidationError('กรุณากรอกชื่อ-นามสกุล');
  }
  if (!safePos) {
    throw new BusinessValidationError('กรุณากรอกตำแหน่งงาน');
  }

  const cleanUsername = params.username.trim() ? normalizeUsername(params.username) : '';
  if (params.authMethod === 'password' && !cleanUsername) {
    throw new BusinessValidationError('กรุณากำหนดชื่อผู้ใช้งาน (Username) สำหรับเข้าสู่ระบบ');
  }
  if (cleanUsername) {
    if (
      cleanUsername.length < SCHEMA_LIMITS.USERNAME_MIN ||
      cleanUsername.length > SCHEMA_LIMITS.USERNAME_MAX ||
      !SCHEMA_LIMITS.USERNAME_PATTERN.test(cleanUsername)
    ) {
      throw new BusinessValidationError(
        `Username ต้องมี ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร และใช้ได้เฉพาะ a-z, 0-9, ., _, -`
      );
    }
    const existingLookup = await getDoc(doc(db, 'usernames', cleanUsername));
    if (existingLookup.exists()) {
      throw new BusinessValidationError(`ชื่อผู้ใช้งาน "${cleanUsername}" ถูกใช้งานแล้ว กรุณาเลือกชื่ออื่น`);
    }
  }

  if (params.authMethod === 'password') {
    const rawPassword = params.password || '';
    if (rawPassword.length < 6) {
      throw new BusinessValidationError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
    }
  } else {
    const curUser = auth.currentUser;
    if (!curUser || !curUser.emailVerified) {
      throw new BusinessValidationError('กรุณาเชื่อมต่อและยืนยันตัวตนด้วยบัญชี Google ก่อนส่งแบบฟอร์ม');
    }
    const existingProfile = await getDoc(doc(db, 'users', curUser.uid));
    if (existingProfile.exists()) {
      throw new BusinessValidationError('บัญชี Google นี้ได้ลงทะเบียนเป็นสมาชิกในระบบเรียบร้อยแล้ว');
    }
  }

  const safeTenure = Math.max(0, Math.min(50, Math.round(Number(params.serviceTenureYears) || 0)));
  const registrationId = generateSafeId('reg');
  let resultUid = '';

  const runRegistration = async () => {
    let createdAuthUser: User | null = null;
    let uid = '';
    let authEmailForLookup = '';

    if (params.authMethod === 'password') {
      const loginAliasEmail = `${cleanUsername}@${STAFF_AUTH_EMAIL_DOMAIN}`;
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          loginAliasEmail,
          params.password || ''
        );
        createdAuthUser = cred.user;
        uid = cred.user.uid;
        authEmailForLookup = loginAliasEmail;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          throw new BusinessValidationError(
            'ผู้ดูแลระบบยังไม่ได้เปิดใช้งาน Email/Password Sign-in ใน Firebase Console (Authentication → Sign-in method) ท่านสามารถกดปุ่ม "สมัครด้วยบัญชี Google" ด้านล่างแทนได้ทันที'
          );
        }
        if (code === 'auth/email-already-in-use') {
          throw new BusinessValidationError(`ชื่อผู้ใช้งาน "${cleanUsername}" ถูกใช้สร้างบัญชีในระบบแล้ว`);
        }
        if (code === 'auth/weak-password') {
          throw new BusinessValidationError('รหัสผ่านไม่ปลอดภัยเพียงพอ (ต้องมีอย่างน้อย 6 ตัวอักษร)');
        }
        if (code === 'auth/invalid-email') {
          throw new BusinessValidationError('รูปแบบ Username ไม่ถูกต้อง กรุณาใช้ตัวอักษรภาษาอังกฤษ a-z, 0-9, ., _, -');
        }
        throw err;
      }
    } else {
      const curUser = auth.currentUser!;
      uid = curUser.uid;
      authEmailForLookup = curUser.email || `${cleanUsername || uid}@${STAFF_AUTH_EMAIL_DOMAIN}`;
    }

    resultUid = uid;

    try {
      const reviewerUids = await getActiveReviewerUids();
      const safeContactEmail = clampString(
        params.email || (params.authMethod === 'google' ? auth.currentUser?.email || '' : ''),
        SCHEMA_LIMITS.EMAIL_MAX
      );

      const defaults = getDefaultLeaveQuotasForEmployment(params.employmentType, safeTenure);
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), {
        uid,
        ...(cleanUsername ? { username: cleanUsername } : {}),
        displayName: safeName,
        position: safePos,
        departmentGroup: params.departmentGroup,
        employmentType: params.employmentType,
        role: 'staff' as UserRole,
        serviceTenureYears: safeTenure,
        annualQuota: defaults.annualQuota,
        annualCarryOver: 0,
        annualUsed: 0,
        sickQuota: defaults.sickQuota,
        sickUsed: 0,
        personalQuota: defaults.personalQuota,
        personalUsed: 0,
        trainingUsed: 0,
        maternityUsed: 0,
        ordinationUsed: 0,
        authorizedReviewerUids: reviewerUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', uid, 'private', 'contact'), {
        uid,
        email: safeContactEmail,
        phone: clampString(params.phone, SCHEMA_LIMITS.PHONE_MAX),
        lineUserId: clampString(params.lineUserId, SCHEMA_LIMITS.LINE_ID_MAX),
        emailNotifyEnabled: Boolean(params.emailNotifyEnabled),
        lineNotifyEnabled: Boolean(params.lineNotifyEnabled),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'staff_directory', uid), {
        uid,
        displayName: safeName,
        position: safePos,
        departmentGroup: params.departmentGroup,
        isActive: true,
        updatedAt: serverTimestamp(),
      });

      if (cleanUsername) {
        batch.set(doc(db, 'usernames', cleanUsername), {
          username: cleanUsername,
          authEmail: authEmailForLookup,
          uid,
          displayName: safeName,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'login_roster', uid), {
        username: cleanUsername,
        uid,
        displayName: safeName,
        position: safePos,
        departmentGroup: params.departmentGroup,
        hasPasswordAccount: Boolean(cleanUsername),
        isActive: true,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'member_registrations', registrationId), {
        registrationId,
        applicantUid: uid,
        username: cleanUsername,
        displayName: safeName,
        position: safePos,
        departmentGroup: params.departmentGroup,
        employmentType: params.employmentType,
        serviceTenureYears: safeTenure,
        authMethod: params.authMethod,
        note: clampString(params.note, SCHEMA_LIMITS.NOTE_MAX),
        reviewStatus: 'pending_hr_review' as MemberRegistrationStatus,
        reviewerNote: '',
        reviewedByUid: '',
        reviewedByName: '',
        authorizedReviewerUids: reviewerUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      if (params.photoFile) {
        try {
          const uploadedUrl = await uploadProfilePhoto(params.photoFile);
          await updateOwnProfilePhoto(uid, uploadedUrl);
        } catch {
          // Non-fatal: registration already succeeded; member can re-upload in profile tab
        }
      }
    } catch (batchErr) {
      if (createdAuthUser) {
        await deleteUser(createdAuthUser).catch(() => undefined);
      }
      if (batchErr instanceof BusinessValidationError) {
        throw batchErr;
      }
      handleFirestoreError(batchErr, OperationType.CREATE, `member_registrations/${registrationId}`);
    }
  };

  const trackedPromise = runRegistration();
  activeSelfRegistrationPromise = trackedPromise;
  try {
    await trackedPromise;
    return { uid: resultUid, registrationId, username: cleanUsername };
  } finally {
    if (activeSelfRegistrationPromise === trackedPromise) {
      activeSelfRegistrationPromise = null;
    }
  }
}

export async function reviewMemberRegistration(params: {
  application: MemberRegistrationApplication;
  reviewer: UserProfile;
  reviewStatus: 'verified' | 'rejected';
  reviewerNote: string;
}): Promise<void> {
  const safeNote = clampString(params.reviewerNote, SCHEMA_LIMITS.NOTE_MAX);
  try {
    await updateDoc(doc(db, 'member_registrations', params.application.registrationId), {
      reviewStatus: params.reviewStatus,
      reviewerNote: safeNote,
      reviewedByUid: params.reviewer.uid,
      reviewedByName: clampString(params.reviewer.displayName, SCHEMA_LIMITS.NAME_MAX) || 'ผู้ดูแลระบบ',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.reviewer.uid,
      actorName: params.reviewer.displayName,
      action:
        params.reviewStatus === 'verified'
          ? 'member_registration_verify'
          : 'member_registration_reject',
      targetType: 'member_registration',
      targetId: params.application.registrationId,
      summary: `${params.reviewStatus === 'verified' ? 'ยืนยันข้อมูลสมาชิกใหม่' : 'แจ้งแก้ไขข้อมูลสมาชิกใหม่'}ของ ${params.application.displayName}${safeNote ? ` (${safeNote})` : ''}`,
      reviewerUids: params.application.authorizedReviewerUids,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `member_registrations/${params.application.registrationId}`
    );
  }
}

function sanitizeWebImageUrl(url?: string): string {
  const clean = clampString(url || '', 300);
  if (
    clean.startsWith('/api/media/') ||
    clean.startsWith('/src/assets/') ||
    clean.startsWith('/assets/') ||
    clean.startsWith('https://')
  ) {
    return clean;
  }
  return '';
}

export async function saveWebsiteContentConfig(params: {
  actor: UserProfile;
  config: Omit<WebsiteContentConfig, 'updatedAt' | 'updatedByName'>;
  auditSummary?: string;
}): Promise<void> {
  const raw = params.config;
  const payload = {
    hero: {
      eyebrow: clampString(raw.hero.eyebrow || '', 200),
      title: clampString(raw.hero.title || '', 160) || 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
      description: clampString(raw.hero.description || '', 800),
      imageUrl: sanitizeWebImageUrl(raw.hero.imageUrl),
      overlayTag: clampString(raw.hero.overlayTag || '', 160),
      overlayCaption: clampString(raw.hero.overlayCaption || '', 400),
      stats: (raw.hero.stats || [])
        .slice(0, 8)
        .filter((s) => (s.label || '').trim() && (s.value || '').trim())
        .map((s) => ({
          label: clampString(s.label, 120),
          value: clampString(s.value, 60),
          sub: clampString(s.sub || '', 120),
          accent: Boolean(s.accent),
        })),
    },
    bento: {
      sectionEyebrow: clampString(raw.bento.sectionEyebrow || '', 160),
      sectionTitle: clampString(raw.bento.sectionTitle || '', 160),
      primaryTag: clampString(raw.bento.primaryTag || '', 160),
      primaryTitle: clampString(raw.bento.primaryTitle || '', 240),
      primaryDescription: clampString(raw.bento.primaryDescription || '', 600),
      primaryCtaLabel: clampString(raw.bento.primaryCtaLabel || '', 80),
      secondaryTag: clampString(raw.bento.secondaryTag || '', 160),
      secondaryTitle: clampString(raw.bento.secondaryTitle || '', 240),
      secondaryDescription: clampString(raw.bento.secondaryDescription || '', 600),
      secondaryCtaLabel: clampString(raw.bento.secondaryCtaLabel || '', 80),
    },
    stagesSectionEyebrow: clampString(raw.stagesSectionEyebrow || '', 160),
    stagesSectionTitle: clampString(raw.stagesSectionTitle || '', 160),
    stages: (raw.stages || [])
      .slice(0, 10)
      .filter((s) => (s.title || '').trim())
      .map((s, idx) => ({
        id:
          s.id && SCHEMA_LIMITS.ID_PATTERN.test(s.id)
            ? s.id
            : `stage_${idx + 1}`,
        step: clampString(s.step || String(idx + 1).padStart(2, '0'), 20),
        title: clampString(s.title, 160),
        detail: clampString(s.detail || '', 800),
        highlight: clampString(s.highlight || '', 160),
        iconKey: (
          s.iconKey === 'stethoscope' ||
          s.iconKey === 'shield' ||
          s.iconKey === 'activity' ||
          s.iconKey === 'heart'
            ? s.iconKey
            : 'stethoscope'
        ) as WebsiteContentConfig['stages'][number]['iconKey'],
      })),
    servicesSectionEyebrow: clampString(raw.servicesSectionEyebrow || '', 160),
    servicesSectionTitle: clampString(raw.servicesSectionTitle || '', 160),
    services: (raw.services || [])
      .slice(0, 16)
      .filter((s) => (s.title || '').trim())
      .map((s, idx) => ({
        number: clampString(s.number || `${String(idx + 1).padStart(2, '0')}.`, 20),
        title: clampString(s.title, 160),
        englishTitle: clampString(s.englishTitle || '', 160),
        description: clampString(s.description || '', 800),
        availability: clampString(s.availability || '', 160),
      })),
    about: {
      eyebrow: clampString(raw.about.eyebrow || '', 160),
      title: clampString(raw.about.title || '', 200) || 'เกี่ยวกับกลุ่มงานวิสัญญีวิทยา',
      summary: clampString(raw.about.summary || '', 1200),
      chiefImageUrl: sanitizeWebImageUrl(raw.about.chiefImageUrl),
      chiefRoleLabel: clampString(raw.about.chiefRoleLabel || '', 120),
      chiefName: clampString(raw.about.chiefName || '', 120),
      chiefPosition: clampString(raw.about.chiefPosition || '', 160),
      chiefQuote: clampString(raw.about.chiefQuote || '', 800),
      vision: clampString(raw.about.vision || '', 600),
      missions: (raw.about.missions || [])
        .slice(0, 12)
        .map((m) => clampString(m || '', 400))
        .filter(Boolean),
      unitsSectionTitle: clampString(raw.about.unitsSectionTitle || '', 160),
      unitsSectionSubtitle: clampString(raw.about.unitsSectionSubtitle || '', 300),
      units: (raw.about.units || [])
        .slice(0, 16)
        .filter((u) => (u.title || '').trim())
        .map((u, idx) => ({
          num: clampString(u.num || `งานที่ ${String(idx + 1).padStart(2, '0')}`, 40),
          title: clampString(u.title, 160),
          desc: clampString(u.desc || '', 600),
        })),
    },
    staffShowcase: {
      banner1ImageUrl: sanitizeWebImageUrl(raw.staffShowcase.banner1ImageUrl),
      banner1Label: clampString(raw.staffShowcase.banner1Label || '', 160),
      banner2ImageUrl: sanitizeWebImageUrl(raw.staffShowcase.banner2ImageUrl),
      banner2Label: clampString(raw.staffShowcase.banner2Label || '', 160),
      rosterTitle: clampString(raw.staffShowcase.rosterTitle || '', 160),
      rosterSubtitle: clampString(raw.staffShowcase.rosterSubtitle || '', 300),
      members: (raw.staffShowcase.members || [])
        .slice(0, 80)
        .filter((m) => (m.name || '').trim())
        .map((m, idx) => {
          const cleanPhoto = sanitizeWebImageUrl(m.photoUrl);
          return {
            id:
              m.id && SCHEMA_LIMITS.ID_PATTERN.test(m.id)
                ? m.id
                : `st_${idx + 1}_${Date.now().toString(36)}`,
            name: clampString(m.name, 120),
            position: clampString(m.position || '', 160),
            unit: clampString(m.unit || '', 160),
            specialty: clampString(m.specialty || '', 300),
            category:
              m.category === 'physician' || m.category === 'nurse' || m.category === 'support'
                ? m.category
                : 'support',
            ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
          };
        }),
    },
    leavePoliciesTitle: clampString(raw.leavePoliciesTitle || '', 200),
    leavePoliciesSubtitle: clampString(raw.leavePoliciesSubtitle || '', 300),
    leavePolicies: (raw.leavePolicies || [])
      .slice(0, 20)
      .filter((p) => (p.type || '').trim())
      .map((p) => ({
        type: clampString(p.type, 160),
        civilServant: clampString(p.civilServant || '', 240),
        govEmployee: clampString(p.govEmployee || '', 240),
        note: clampString(p.note || '', 400),
      })),
    contact: {
      addressTitle: clampString(raw.contact.addressTitle || '', 120),
      addressDetail: clampString(raw.contact.addressDetail || '', 400),
      phoneTitle: clampString(raw.contact.phoneTitle || '', 120),
      phoneDetail: clampString(raw.contact.phoneDetail || '', 300),
      infoTitle: clampString(raw.contact.infoTitle || '', 120),
      infoDetail: clampString(raw.contact.infoDetail || '', 300),
      infoBadge: clampString(raw.contact.infoBadge || '', 120),
    },
    hiddenDefaultAnnouncementIds: Array.from(
      new Set(
        (raw.hiddenDefaultAnnouncementIds || []).filter(
          (id) => typeof id === 'string' && SCHEMA_LIMITS.ID_PATTERN.test(id)
        )
      )
    ).slice(0, 20),
    hiddenDefaultAlbumIds: Array.from(
      new Set(
        (raw.hiddenDefaultAlbumIds || []).filter(
          (id) => typeof id === 'string' && SCHEMA_LIMITS.ID_PATTERN.test(id)
        )
      )
    ).slice(0, 20),
    updatedByName: clampString(params.actor.displayName, SCHEMA_LIMITS.NAME_MAX) || 'ผู้ดูแลระบบ',
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'department_config', 'website_content'), payload);
    await writeAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      action: 'website_content_update',
      targetType: 'department_config',
      targetId: 'website_content',
      summary: params.auditSummary || 'อัปเดตเนื้อหาหน้าเว็บไซต์สาธารณะ (Website CMS)',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'department_config/website_content');
  }
}
