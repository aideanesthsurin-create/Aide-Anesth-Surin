import type { Timestamp } from 'firebase/firestore';

export type DepartmentGroup = 'anesthesiologist' | 'nurse_anesthetist' | 'support_staff';
export type EmploymentType = 'civil_servant' | 'government_employee' | 'ministry_staff';
export type UserRole = 'staff' | 'supervisor' | 'hr' | 'admin';
export type LeaveType = 'annual' | 'sick' | 'personal' | 'maternity' | 'training' | 'ordination';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type SubstituteStatus = 'none' | 'pending_acceptance' | 'accepted' | 'declined';
export type NotificationStatus = 'pending' | 'sent' | 'partial' | 'skipped' | 'failed';
export type AnnouncementCategory = 'circular' | 'ita' | 'sop' | 'schedule' | 'news';
export type ActivityCategory = 'conference' | 'workshop' | 'outreach' | 'wellness';

export type DayPortion = 'full' | 'morning' | 'afternoon';
export type ShiftType = 'morning' | 'afternoon' | 'night' | 'oncall';
export type SwapTargetStatus = 'pending' | 'accepted' | 'declined';
export type SwapSupervisorStatus = 'pending' | 'approved' | 'rejected';
export type ItaFeedbackCategory = 'suggestion' | 'complaint' | 'compliment' | 'ita_inquiry';
export type ItaFeedbackStatus = 'new' | 'in_review' | 'resolved';

export const BOOTSTRAP_ADMIN_EMAIL = 'aideanesthsurin@gmail.com';
export const DAILY_LEAVE_HARD_CAP = 3;
export const STAFF_AUTH_EMAIL_DOMAIN = 'staff.anesth-surin.local';

// Verbatim maxLength & pattern constraints synced with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_MIN: 3,
  USERNAME_MAX: 40,
  USERNAME_PATTERN: /^[a-z0-9._-]+$/,
  NAME_MAX: 120,
  POSITION_MAX: 120,
  EMAIL_MAX: 160,
  PHONE_MAX: 32,
  LINE_ID_MAX: 128,
  REASON_MAX: 500,
  NOTE_MAX: 500,
  CONTACT_LEAVE_MAX: 80,
  ATTACHMENT_NAME_MAX: 180,
  ATTACHMENT_URL_MAX: 300,
  ANNOUNCEMENT_TITLE_MAX: 200,
  ANNOUNCEMENT_SUMMARY_MAX: 1200,
  ALBUM_TITLE_MAX: 160,
  ALBUM_DESC_MAX: 800,
  PHOTOGRAPHER_MAX: 120,
  LOCATION_MAX: 80,
  AUDIT_SUMMARY_MAX: 400,
  FEEDBACK_SUBJECT_MAX: 160,
  FEEDBACK_MESSAGE_MAX: 1000,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export const MAX_ALBUM_GALLERY_PHOTOS = 12;

export function getAnnualCarryOverCap(serviceTenureYears?: number): number {
  return (serviceTenureYears ?? 0) >= 10 ? 30 : 20;
}

export interface UserProfile {
  uid: string;
  username?: string;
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
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UsernameLookupRecord {
  username: string;
  authEmail: string;
  uid: string;
  displayName: string;
  updatedAt?: Timestamp | null;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone: string;
  lineUserId: string;
  emailNotifyEnabled: boolean;
  lineNotifyEnabled: boolean;
  updatedAt?: Timestamp | null;
}

export interface StaffColleagueOption {
  uid: string;
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
}

export interface StaffingGuardrailConfig {
  maxAnesthesiologist: number;
  maxNurseAnesthetist: number;
  maxSupportStaff: number;
  updatedAt?: Timestamp | null;
}

export interface HolidayItem {
  date: string;
  name: string;
}

export interface DailyLeaveCount {
  date: string;
  count: number;
  updatedAt?: Timestamp | null;
}

export interface LeaveCoverageSlot {
  requestId: string;
  createdByUid: string;
  applicantName?: string;
  departmentGroup: DepartmentGroup;
  startDate: string;
  endDate: string;
  dayPortion?: DayPortion;
  status: LeaveStatus;
  updatedAt?: Timestamp | null;
}

export interface LeaveRequest {
  requestId: string;
  applicantUid: string;
  applicantName: string;
  applicantPosition: string;
  departmentGroup: DepartmentGroup;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalDays: number;
  dayPortion?: DayPortion;
  reason: string;
  substituteUid: string;
  substituteName: string;
  substituteStatus: SubstituteStatus;
  contactDuringLeave: string;
  attachmentName: string;
  attachmentUrl: string;
  status: LeaveStatus;
  supervisorNote: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt?: Timestamp | null;
  notifyEmail: boolean;
  notifyLine: boolean;
  notificationStatus: NotificationStatus;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Announcement {
  announcementId: string;
  title: string;
  category: AnnouncementCategory;
  summary: string;
  imageUrl?: string;
  publishedDate: string;
  authorUid: string;
  authorName: string;
  isPinned: boolean;
  isPublished: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActivityAlbumItem {
  albumId: string;
  title: string;
  category: ActivityCategory;
  eventDate: string;
  description: string;
  imageUrl: string;
  galleryImages?: string[];
  photographer: string;
  isPinned: boolean;
  isPublished: boolean;
  authorUid: string;
  authorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationLog {
  logId: string;
  leaveRequestId: string;
  recipientUid: string;
  recipientName: string;
  emailSent: boolean;
  lineSent: boolean;
  deliveryDetail: string;
  dispatchedByUid: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
}

export interface ShiftAssignment {
  shiftId: string;
  staffUid: string;
  staffName: string;
  departmentGroup: DepartmentGroup;
  date: string;
  shiftType: ShiftType;
  location: string;
  createdByUid: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShiftSwapRequest {
  swapId: string;
  shiftId: string;
  shiftDate: string;
  shiftType: ShiftType;
  requesterUid: string;
  requesterName: string;
  targetUid: string;
  targetName: string;
  reason: string;
  targetStatus: SwapTargetStatus;
  supervisorStatus: SwapSupervisorStatus;
  reviewedByUid: string;
  reviewedByName: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AuditLogEntry {
  auditId: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
}

export interface ItaFeedbackItem {
  feedbackId: string;
  senderUid: string;
  senderName: string;
  category: ItaFeedbackCategory;
  subject: string;
  message: string;
  status: ItaFeedbackStatus;
  adminReply: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const DEPARTMENT_GROUP_LABELS: Record<DepartmentGroup, string> = {
  anesthesiologist: 'วิสัญญีแพทย์',
  nurse_anesthetist: 'พยาบาลวิสัญญี',
  support_staff: 'เจ้าหน้าที่สนับสนุนบริการ',
};

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  civil_servant: 'ข้าราชการ',
  government_employee: 'พนักงานราชการ',
  ministry_staff: 'พนักงานกระทรวงสาธารณสุข (พกส.)',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  staff: 'เจ้าหน้าที่',
  supervisor: 'หัวหน้างาน / หัวหน้าเวร',
  hr: 'ฝ่ายบุคคล (HR)',
  admin: 'ผู้ดูแลระบบ',
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: 'ลาพักผ่อนประจำปี',
  sick: 'ลาป่วย',
  personal: 'ลากิจส่วนตัว',
  maternity: 'ลาคลอดบุตร',
  training: 'ลาไปศึกษา ฝึกอบรม ดูงาน',
  ordination: 'ลาอุปสมบท / ประกอบพิธีฮัจญ์',
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  pending: 'รอหัวหน้างานพิจารณา',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
  cancelled: 'ยกเลิกคำขอ',
};

export const SUBSTITUTE_STATUS_LABELS: Record<SubstituteStatus, string> = {
  none: 'ไม่ระบุผู้แทน',
  pending_acceptance: 'รอผู้รับเวรแทนยืนยัน',
  accepted: 'ยืนยันรับปฏิบัติงานแทนแล้ว',
  declined: 'ปฏิเสธรับเวรแทน',
};

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  circular: 'หนังสือเวียน / คำสั่ง',
  ita: 'เปิดเผยข้อมูลภาครัฐ (ITA)',
  sop: 'คู่มือ / มาตรฐานปฏิบัติงาน',
  schedule: 'ตารางเวรและบริการ',
  news: 'ข่าวประชาสัมพันธ์',
};

export const NOTIFICATION_STATUS_LABELS: Record<NotificationStatus, string> = {
  pending: 'รอส่งแจ้งเตือน',
  sent: 'แจ้งเตือน Email & LINE แล้ว',
  partial: 'แจ้งเตือนบางช่องทางแล้ว',
  skipped: 'ผู้ขอปิดรับการแจ้งเตือน',
  failed: 'รอตั้งค่าช่องทางส่ง',
};

export const DAY_PORTION_LABELS: Record<DayPortion, string> = {
  full: 'เต็มวัน',
  morning: 'ครึ่งวันเช้า (08:30–12:00 น.)',
  afternoon: 'ครึ่งวันบ่าย (13:00–16:30 น.)',
};

export const SHIFT_TYPE_LABELS: Record<ShiftType, string> = {
  morning: 'เวรเช้า (08:30–16:30 น.)',
  afternoon: 'เวรบ่าย (16:30–00:30 น.)',
  night: 'เวรดึก (00:30–08:30 น.)',
  oncall: 'เวร On-Call ฉุกเฉิน 24 ชม.',
};

export const SWAP_TARGET_STATUS_LABELS: Record<SwapTargetStatus, string> = {
  pending: 'รอเพื่อนร่วมงานตอบรับ',
  accepted: 'เพื่อนร่วมงานตกลงรับเวรแล้ว',
  declined: 'เพื่อนร่วมงานปฏิเสธ',
};

export const SWAP_SUPERVISOR_STATUS_LABELS: Record<SwapSupervisorStatus, string> = {
  pending: 'รอหัวหน้างานอนุมัติ',
  approved: 'อนุมัติการสลับเวรแล้ว',
  rejected: 'ไม่อนุมัติ',
};

export const ITA_CATEGORY_LABELS: Record<ItaFeedbackCategory, string> = {
  suggestion: 'ข้อเสนอแนะเพื่อพัฒนาบริการ',
  ita_inquiry: 'สอบถามข้อมูลความโปร่งใส (ITA)',
  compliment: 'คำชื่นชมบุคลากร / การบริการ',
  complaint: 'แจ้งเรื่องร้องเรียน / ปรับปรุง',
};

export const ITA_STATUS_LABELS: Record<ItaFeedbackStatus, string> = {
  new: 'รับเรื่องใหม่',
  in_review: 'อยู่ระหว่างตรวจสอบ',
  resolved: 'ชี้แจง / ดำเนินการแล้ว',
};

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  conference: 'ประชุมวิชาการและอบรม',
  workshop: 'ฝึกปฏิบัติทักษะวิสัญญี (Workshop)',
  outreach: 'กิจกรรมเพื่อสังคม / วันวิสัญญีโลก',
  wellness: 'สวัสดิการและสร้างเสริมความผูกพันทีม',
};
