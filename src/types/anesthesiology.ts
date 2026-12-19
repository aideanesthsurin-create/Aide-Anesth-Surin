import type { Timestamp } from 'firebase/firestore';

export type DefaultDepartmentGroup = 'anesthesiologist' | 'nurse_anesthetist' | 'support_staff';
export type DepartmentGroup = DefaultDepartmentGroup | (string & {});
export type DefaultEmploymentType = 'civil_servant' | 'government_employee' | 'ministry_staff';
export type EmploymentType = DefaultEmploymentType | (string & {});
export type UserRole = 'staff' | 'supervisor' | 'hr' | 'admin';
export type LeaveType =
  | 'off_day'
  | 'annual'
  | 'personal'
  | 'single_morning'
  | 'night_shift'
  | 'sick'
  | 'maternity'
  | 'paternity'
  | 'training'
  | 'ordination'
  | 'military'
  | 'spouse_follow'
  | 'rehab';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type SubstituteStatus = 'none' | 'pending_acceptance' | 'accepted' | 'declined';
export type NotificationStatus = 'pending' | 'sent' | 'partial' | 'skipped' | 'failed';
export type AnnouncementCategory = 'circular' | 'ita' | 'sop' | 'schedule' | 'news';
export type ActivityCategory = 'conference' | 'workshop' | 'outreach' | 'wellness';

export type DayApprovalStatus = 'pending' | 'approved' | 'rejected';

export type DayPortion = 'full' | 'morning' | 'afternoon';
export type ShiftType = 'morning' | 'afternoon' | 'night' | 'oncall';
export type SwapTargetStatus = 'pending' | 'accepted' | 'declined';
export type SwapSupervisorStatus = 'pending' | 'approved' | 'rejected';
export type ItaFeedbackCategory = 'suggestion' | 'complaint' | 'compliment' | 'ita_inquiry';
export type ItaFeedbackStatus = 'new' | 'in_review' | 'resolved';
export type MemberRegistrationStatus = 'pending_hr_review' | 'verified' | 'rejected';
export type MemberRegistrationAuthMethod = 'password' | 'google';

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
  DAY_REASON_MAX: 200,
  NOTE_MAX: 500,
  CONTACT_LEAVE_MAX: 80,
  ATTACHMENT_NAME_MAX: 180,
  ATTACHMENT_URL_MAX: 300,
  PHOTO_URL_MAX: 40000,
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
export const MAX_MULTI_BOOKING_DATES = 60;

export function getAnnualCarryOverCap(
  serviceTenureYears?: number,
  employmentType?: EmploymentType
): number {
  if (employmentType === 'ministry_staff' || employmentType === 'government_employee') {
    return 15;
  }
  return (serviceTenureYears ?? 0) >= 10 ? 30 : 20;
}

export interface EmploymentLeaveQuotaDefaults {
  annualQuota: number;
  carryOverCap: number;
  sickQuota: number;
  personalQuota: number;
  trackLabel: string;
  trackShortLabel: string;
  annualEligibilityNote: string;
  sickRuleNote: string;
  personalRuleNote: string;
  maternityRuleNote: string;
  paternityRuleNote: string;
  ordinationRuleNote: string;
  trainingRuleNote: string;
  specialRuleNote: string;
}

export interface StatutoryLeaveRuleEntry {
  leaveType?: LeaveType;
  title: string;
  allowance: string;
  detail: string;
}

export interface StatutoryLeaveTrackSpec {
  id: 'ministry_staff' | 'civil_servant';
  label: string;
  subtitle: string;
  rules: StatutoryLeaveRuleEntry[];
}

export const STATUTORY_LEAVE_TRACKS: Record<'ministry_staff' | 'civil_servant', StatutoryLeaveTrackSpec> = {
  ministry_staff: {
    id: 'ministry_staff',
    label: 'สายสนับสนุน / ธุรการ (พกส.)',
    subtitle: 'เกณฑ์หลักพนักงานกระทรวงสาธารณสุข',
    rules: [
      {
        leaveType: 'sick',
        title: 'ลาป่วย',
        allowance: 'เท่าที่ป่วยจริง (รับค่าจ้าง ≤ 45 วันทำการ/ปี)',
        detail: 'ลาตั้งแต่ 3 วันทำการขึ้นไปอาจต้องมีใบรับรองแพทย์ ส่วนที่เกิน 45 วันพิจารณาเงินทดแทนประกันสังคมตามเกณฑ์',
      },
      {
        leaveType: 'personal',
        title: 'ลากิจส่วนตัว',
        allowance: '≤ 15 วันทำการ/ปี (ปีแรก 5 วัน)',
        detail: 'ปีแรกที่เริ่มจ้างงานมีสิทธิรับค่าจ้างไม่เกิน 5 วันทำการ',
      },
      {
        leaveType: 'annual',
        title: 'ลาพักผ่อน',
        allowance: '10 วันทำการ/ปี (สะสมรวม ≤ 15 วัน)',
        detail: 'ปีแรกที่จ้างยังไม่ครบ 5 เดือนมักยังไม่มีสิทธิเว้นแต่เข้าเงื่อนไข สะสมรวมปีปัจจุบันได้ไม่เกิน 15 วันทำการ (ยกเว้นพื้นที่พิเศษ)',
      },
      {
        leaveType: 'maternity',
        title: 'ลาคลอดบุตร',
        allowance: 'รวม 90 วัน',
        detail: 'เกณฑ์รับค่าจ้างจากหน่วยงานตามประกาศ/แนวปฏิบัติ (เช่น ไม่เกิน 45–50 วัน) ร่วมกับเงินสงเคราะห์จากประกันสังคม',
      },
      {
        leaveType: 'paternity',
        title: 'ลาช่วยเหลือภริยาที่คลอดบุตร',
        allowance: '≤ 15 วันทำการ / ครั้ง',
        detail: 'ลาติดต่อกันได้ไม่เกิน 15 วันทำการ ต่อการคลอด 1 ครั้ง ตามกรอบเวลาหลังคลอดที่ประกาศกำหนด',
      },
      {
        leaveType: 'ordination',
        title: 'ลาอุปสมบทหรือฮัจญ์',
        allowance: '≤ 120 วัน (1 ครั้ง)',
        detail: '1 ครั้งตลอดอายุการเป็นพนักงาน ต้องทำงานต่อเนื่องตามเกณฑ์ (เช่น ไม่น้อยกว่า 4 ปี)',
      },
      {
        leaveType: 'training',
        title: 'ลาศึกษาต่อในประเทศ',
        allowance: 'ไม่เกิน 2 ปี',
        detail: 'ตามเงื่อนไขอายุงานและสัญญาจ้าง',
      },
      {
        leaveType: 'military',
        title: 'ลาตรวจเลือก / เตรียมพล',
        allowance: 'ตามหมายเรียกของทางราชการ',
        detail: 'ยื่นพร้อมสำเนาหมายเรียกหรือคำสั่งทางราชการ',
      },
    ],
  },
  civil_servant: {
    id: 'civil_servant',
    label: 'ข้าราชการ',
    subtitle: 'ระเบียบสำนักนายกรัฐมนตรีว่าด้วยการลาของข้าราชการ',
    rules: [
      {
        leaveType: 'sick',
        title: 'ลาป่วย',
        allowance: '≤ 60 วันทำการ/ปี (ขยายได้รวม 120 วัน)',
        detail: 'ขยายได้อีก 60 วัน รวมสูงสุด 120 วัน ตั้งแต่ 3 วันทำการขึ้นไปต้องมีใบรับรองแพทย์',
      },
      {
        leaveType: 'personal',
        title: 'ลากิจส่วนตัว',
        allowance: 'ปีแรก ≤ 15 วัน · ปีต่อไป ≤ 45 วัน/ปี',
        detail: 'ลาเลี้ยงดูบุตรต่อเนื่องจากลาคลอดบุตรได้ไม่เกิน 150 วันทำการ (ไม่ได้รับเงินเดือน)',
      },
      {
        leaveType: 'annual',
        title: 'ลาพักผ่อน',
        allowance: '10 วันทำการ/ปี (สะสมรวม ≤ 20 / 30 วัน)',
        detail: 'อายุราชการน้อยกว่า 6 เดือนไม่มีสิทธิ สะสมรวมปีปัจจุบันไม่เกิน 20 วัน หรือ 30 วันหากรับราชการติดต่อกันตั้งแต่ 10 ปีขึ้นไป',
      },
      {
        leaveType: 'maternity',
        title: 'ลาคลอดบุตร',
        allowance: '90 วัน / ครั้ง (ได้รับเงินเดือน)',
        detail: 'สามารถลาเลี้ยงดูบุตรต่อได้ไม่เกิน 150 วันทำการ โดยไม่ได้รับเงินเดือน',
      },
      {
        leaveType: 'paternity',
        title: 'ลาไปช่วยเหลือภริยาที่คลอดบุตร',
        allowance: 'ไม่เกิน 15 วันทำการ',
        detail: 'ตามกรอบเวลาหลังคลอดที่ระเบียบราชการกำหนด',
      },
      {
        leaveType: 'ordination',
        title: 'ลาอุปสมบท / ประกอบพิธีฮัจญ์',
        allowance: 'ไม่เกิน 120 วัน',
        detail: 'ต้องรับราชการมาแล้วไม่น้อยกว่า 12 เดือน',
      },
      {
        leaveType: 'spouse_follow',
        title: 'ลาติดตามคู่สมรส',
        allowance: '≤ 2 ปี (ขยายได้รวม ≤ 4 ปี)',
        detail: 'ตามเงื่อนไขการปฏิบัติงานต่างประเทศของคู่สมรส',
      },
      {
        leaveType: 'rehab',
        title: 'ลาไปฟื้นฟูสมรรถภาพด้านอาชีพ',
        allowance: 'ไม่เกิน 12 เดือน',
        detail: 'กรณีได้รับอันตรายหรือป่วยเจ็บเนื่องจากการปฏิบัติหน้าที่ราชการ',
      },
    ],
  },
};

export function getDefaultLeaveQuotasForEmployment(
  employmentType?: EmploymentType,
  serviceTenureYears?: number
): EmploymentLeaveQuotaDefaults {
  const tenure = Math.max(0, Number(serviceTenureYears) || 0);
  if (employmentType === 'ministry_staff') {
    return {
      annualQuota: 10,
      carryOverCap: 15,
      sickQuota: 45,
      personalQuota: tenure < 1 ? 5 : 15,
      trackLabel: 'พนักงานกระทรวงสาธารณสุข (พกส.) — สายสนับสนุน / ธุรการ',
      trackShortLabel: 'พกส.',
      annualEligibilityNote:
        'ลาพักผ่อน 10 วันทำการ/ปี สะสมรวมปีปัจจุบันไม่เกิน 15 วันทำการ (ปีแรกจ้างไม่ครบ 5 เดือนอาจยังไม่มีสิทธิ)',
      sickRuleNote:
        'ลาป่วยเท่าที่ป่วยจริง ได้รับค่าจ้างปีละไม่เกิน 45 วันทำการ (ลา 3 วันขึ้นไปแนบใบรับรองแพทย์ · เกิน 45 วันพิจารณาประกันสังคม)',
      personalRuleNote:
        tenure < 1
          ? 'ลากิจส่วนตัวไม่เกิน 15 วันทำการ/ปี (ปีแรกมีสิทธิรับค่าจ้างไม่เกิน 5 วันทำการ)'
          : 'ลากิจส่วนตัวไม่เกิน 15 วันทำการ/ปี',
      maternityRuleNote:
        'ลาคลอดบุตรรวม 90 วัน (รับค่าจ้างจากหน่วยงานตามประกาศ เช่น 45–50 วัน ร่วมกับเงินสงเคราะห์ประกันสังคม)',
      paternityRuleNote: 'ลาช่วยเหลือภริยาที่คลอดบุตร ติดต่อกันไม่เกิน 15 วันทำการ/ครั้ง',
      ordinationRuleNote:
        'ลาอุปสมบท/ฮัจญ์ไม่เกิน 120 วัน (1 ครั้งตลอดอายุการเป็นพนักงาน · ต้องทำงานต่อเนื่องไม่น้อยกว่า 4 ปี)',
      trainingRuleNote: 'ลาศึกษาต่อในประเทศไม่เกิน 2 ปี ตามเงื่อนไขอายุงานและสัญญาจ้าง',
      specialRuleNote: 'ลาตรวจเลือก/เตรียมพลตามหมายเรียกของทางราชการ',
    };
  }
  if (employmentType === 'government_employee') {
    return {
      annualQuota: 10,
      carryOverCap: 15,
      sickQuota: 60,
      personalQuota: 10,
      trackLabel: 'พนักงานราชการ',
      trackShortLabel: 'พนักงานราชการ',
      annualEligibilityNote: 'ลาพักผ่อน 10 วันทำการ/ปี สะสมรวมปีปัจจุบันไม่เกิน 15 วันทำการ',
      sickRuleNote: 'ลาป่วยได้รับค่าตอบแทนปีละไม่เกิน 60 วันทำการ (3 วันขึ้นไปแนบใบรับรองแพทย์)',
      personalRuleNote: 'ลากิจจำเป็นปีละไม่เกิน 10 วันทำการ',
      maternityRuleNote: 'ลาคลอดบุตร 90 วัน/ครั้ง (ได้รับค่าตอบแทนตามสิทธิ 45 วัน + ประกันสังคม)',
      paternityRuleNote: 'ลาช่วยเหลือภริยาที่คลอดบุตรไม่เกิน 15 วันทำการ',
      ordinationRuleNote: 'ลาอุปสมบท/ฮัจญ์ไม่เกิน 120 วัน (ตามระเบียบพนักงานราชการ)',
      trainingRuleNote: 'ลาฝึกอบรม/พัฒนาทักษะตามคำสั่งอนุมัติจากหน่วยงาน',
      specialRuleNote: 'ลาตรวจเลือก/เตรียมพลตามหมายเรียกของทางราชการ',
    };
  }
  return {
    annualQuota: 10,
    carryOverCap: tenure >= 10 ? 30 : 20,
    sickQuota: 60,
    personalQuota: tenure < 1 ? 15 : 45,
    trackLabel: 'ข้าราชการ',
    trackShortLabel: 'ข้าราชการ',
    annualEligibilityNote:
      tenure >= 10
        ? 'ลาพักผ่อน 10 วันทำการ/ปี สะสมรวมปีปัจจุบันสูงสุด 30 วันทำการ (รับราชการ ≥ 10 ปี)'
        : 'ลาพักผ่อน 10 วันทำการ/ปี สะสมรวมปีปัจจุบันไม่เกิน 20 วันทำการ (อายุราชการ < 6 เดือนไม่มีสิทธิ)',
    sickRuleNote:
      'ลาป่วยไม่เกิน 60 วันทำการ/ปี (ขยายได้อีก 60 วัน รวมสูงสุด 120 วัน · ตั้งแต่ 3 วันขึ้นไปต้องมีใบรับรองแพทย์)',
    personalRuleNote:
      tenure < 1
        ? 'ลากิจส่วนตัวปีแรกไม่เกิน 15 วันทำการ (ปีต่อไป 45 วัน/ปี · เลี้ยงดูบุตรต่อจากลาคลอดไม่เกิน 150 วันไม่รับเงินเดือน)'
        : 'ลากิจส่วนตัวไม่เกิน 45 วันทำการ/ปี (ลาเลี้ยงดูบุตรต่อจากลาคลอดได้ไม่เกิน 150 วันไม่รับเงินเดือน)',
    maternityRuleNote: 'ลาคลอดบุตร 90 วัน/ครั้ง (ได้รับเงินเดือน)',
    paternityRuleNote: 'ลาไปช่วยเหลือภริยาที่คลอดบุตรไม่เกิน 15 วันทำการ',
    ordinationRuleNote: 'ลาอุปสมบท/ประกอบพิธีฮัจญ์ไม่เกิน 120 วัน (ต้องรับราชการมาแล้วไม่น้อยกว่า 12 เดือน)',
    trainingRuleNote: 'ลาศึกษา ฝึกอบรม ดูงาน หรือวิจัยตามโครงการที่ได้รับอนุมัติ',
    specialRuleNote: 'ลาติดตามคู่สมรส ≤ 2 ปี (ขยายได้รวม ≤ 4 ปี) · ลาฟื้นฟูสมรรถภาพด้านอาชีพ ≤ 12 เดือน',
  };
}

export interface UserProfile {
  uid: string;
  username?: string;
  photoUrl?: string;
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
  photoUrl?: string;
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

export type BookingDeadlineCutoffBoundary = 'before_day' | 'end_of_day';
export type BookingDeadlineOverrideMode = 'custom' | 'open' | 'closed';

export interface BookingDeadlineOverride {
  month: string; // YYYY-MM (target leave month)
  mode: BookingDeadlineOverrideMode;
  deadlineDate: string; // YYYY-MM-DD (used when mode === 'custom')
  deadlineTime: string; // HH:mm (used when mode === 'custom')
  note: string;
}

export interface BookingDeadlinesConfig {
  enabled: boolean;
  defaultCutoffDay: number; // default 10 -> before 10th of previous month
  cutoffBoundary: BookingDeadlineCutoffBoundary; // 'before_day' | 'end_of_day'
  exemptLeaveTypes: LeaveType[];
  monthlyOverrides: BookingDeadlineOverride[];
  updatedAt?: Timestamp | null;
}

export const DEFAULT_BOOKING_DEADLINES: BookingDeadlinesConfig = {
  enabled: true,
  defaultCutoffDay: 10,
  cutoffBoundary: 'before_day',
  exemptLeaveTypes: ['sick', 'maternity'],
  monthlyOverrides: [],
};

export interface OrgOptionItem {
  id: string;
  label: string;
}

export interface DepartmentOrgOptionsConfig {
  departmentGroups: OrgOptionItem[];
  positions: string[];
  employmentTypes: OrgOptionItem[];
  updatedByName?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_ORG_OPTIONS_CONFIG: DepartmentOrgOptionsConfig = {
  departmentGroups: [
    { id: 'anesthesiologist', label: 'วิสัญญีแพทย์' },
    { id: 'nurse_anesthetist', label: 'พยาบาลวิสัญญี' },
    { id: 'support_staff', label: 'เจ้าหน้าที่สนับสนุนบริการ' },
  ],
  positions: [
    'นายแพทย์ชำนาญการพิเศษ (วิสัญญีแพทย์)',
    'นายแพทย์ชำนาญการ (วิสัญญีแพทย์)',
    'นายแพทย์ปฏิบัติการ (วิสัญญีแพทย์)',
    'พยาบาลวิชาชีพชำนาญการพิเศษ (วิสัญญี)',
    'พยาบาลวิชาชีพชำนาญการ (วิสัญญี)',
    'พยาบาลวิชาชีพปฏิบัติการ (วิสัญญี)',
    'พยาบาลวิสัญญีปฏิบัติการ',
    'ผู้ช่วยพยาบาล / พนักงานช่วยเหลือคนไข้',
    'เจ้าหน้าที่ธุรการ / สนับสนุนบริการ',
  ],
  employmentTypes: [
    { id: 'civil_servant', label: 'ข้าราชการ' },
    { id: 'government_employee', label: 'พนักงานราชการ' },
    { id: 'ministry_staff', label: 'พนักงานกระทรวงสาธารณสุข (พกส.)' },
  ],
  updatedByName: 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
};

export interface LoginRosterEntry {
  username: string;
  uid: string;
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
  hasPasswordAccount?: boolean;
  isActive: boolean;
  updatedAt?: Timestamp | null;
}

export type WelcomePopupMediaMode = 'none' | 'image' | 'video' | 'both';
export type WelcomePopupCtaTarget = 'close' | 'news' | 'gallery' | 'leave' | 'external';

export interface WelcomePopupConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  message: string;
  mediaMode: WelcomePopupMediaMode;
  imageUrl: string;
  videoUrl: string;
  ctaLabel: string;
  ctaTarget: WelcomePopupCtaTarget;
  ctaExternalUrl: string;
  allowDismissToday: boolean;
  updatedByName?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_WELCOME_POPUP_CONFIG: WelcomePopupConfig = {
  enabled: true,
  badgeText: 'ประกาศประชาสัมพันธ์ · กลุ่มงานวิสัญญีวิทยา',
  title: 'ยินดีต้อนรับสู่พอร์ทัลกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
  message:
    'ติดตามข่าวประชาสัมพันธ์ หนังสือเวียน มาตรฐานการบริบาลผู้ป่วยระยะผ่าตัด อัลบั้มกิจกรรม และเข้าใช้งานระบบจองวันลา-ตารางเวรออนไลน์ครบวงจรพร้อมแจ้งเตือนผ่าน LINE และอีเมล',
  mediaMode: 'image',
  imageUrl: '',
  videoUrl: '',
  ctaLabel: 'เข้าสู่หน้าเว็บไซต์หลัก',
  ctaTarget: 'close',
  ctaExternalUrl: '',
  allowDismissToday: true,
  updatedByName: 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
};

export type WebsiteStageIconKey = 'stethoscope' | 'shield' | 'activity' | 'heart';
export type WebsiteStaffCategory = 'physician' | 'nurse' | 'support';

export interface WebsiteHeroStat {
  label: string;
  value: string;
  sub: string;
  accent: boolean;
}

export interface WebsiteHeroConfig {
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  overlayTag: string;
  overlayCaption: string;
  stats: WebsiteHeroStat[];
}

export interface WebsiteBentoConfig {
  sectionEyebrow: string;
  sectionTitle: string;
  primaryTag: string;
  primaryTitle: string;
  primaryDescription: string;
  primaryCtaLabel: string;
  secondaryTag: string;
  secondaryTitle: string;
  secondaryDescription: string;
  secondaryCtaLabel: string;
}

export interface WebsiteStageItem {
  id: string;
  step: string;
  title: string;
  detail: string;
  highlight: string;
  iconKey: WebsiteStageIconKey;
}

export interface WebsiteServiceItem {
  number: string;
  title: string;
  englishTitle: string;
  description: string;
  availability: string;
}

export interface WebsiteOrgUnitItem {
  num: string;
  title: string;
  desc: string;
}

export interface WebsiteAboutConfig {
  eyebrow: string;
  title: string;
  summary: string;
  chiefImageUrl: string;
  chiefRoleLabel: string;
  chiefName: string;
  chiefPosition: string;
  chiefQuote: string;
  vision: string;
  missions: string[];
  unitsSectionTitle: string;
  unitsSectionSubtitle: string;
  units: WebsiteOrgUnitItem[];
}

export interface WebsitePublicStaffMember {
  id: string;
  name: string;
  position: string;
  unit: string;
  specialty: string;
  category: WebsiteStaffCategory;
  photoUrl?: string;
}

export interface WebsiteStaffShowcaseConfig {
  banner1ImageUrl: string;
  banner1Label: string;
  banner2ImageUrl: string;
  banner2Label: string;
  rosterTitle: string;
  rosterSubtitle: string;
  members: WebsitePublicStaffMember[];
}

export interface WebsiteLeavePolicyItem {
  type: string;
  civilServant: string;
  govEmployee: string;
  note: string;
}

export interface WebsiteContactConfig {
  addressTitle: string;
  addressDetail: string;
  phoneTitle: string;
  phoneDetail: string;
  infoTitle: string;
  infoDetail: string;
  infoBadge: string;
}

export interface WebsiteContentConfig {
  hero: WebsiteHeroConfig;
  bento: WebsiteBentoConfig;
  stagesSectionEyebrow: string;
  stagesSectionTitle: string;
  stages: WebsiteStageItem[];
  servicesSectionEyebrow: string;
  servicesSectionTitle: string;
  services: WebsiteServiceItem[];
  about: WebsiteAboutConfig;
  staffShowcase: WebsiteStaffShowcaseConfig;
  leavePoliciesTitle: string;
  leavePoliciesSubtitle: string;
  leavePolicies: WebsiteLeavePolicyItem[];
  contact: WebsiteContactConfig;
  hiddenDefaultAnnouncementIds: string[];
  hiddenDefaultAlbumIds: string[];
  updatedByName?: string;
  updatedAt?: Timestamp | null;
}

export interface LeaveDayDetail {
  date: string; // YYYY-MM-DD
  leaveType: LeaveType;
  reason: string;
  status?: DayApprovalStatus;
}

export interface LeaveCoverageDayType {
  date: string; // YYYY-MM-DD
  leaveType: LeaveType;
  status?: DayApprovalStatus;
}

export interface LeaveCoverageSlot {
  requestId: string;
  createdByUid: string;
  applicantName?: string;
  departmentGroup: DepartmentGroup;
  leaveType?: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayLeaveTypes?: LeaveCoverageDayType[];
  dayPortion?: DayPortion;
  status: LeaveStatus;
  createdAt?: Timestamp | null;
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
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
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

export interface MemberRegistrationApplication {
  registrationId: string;
  applicantUid: string;
  username: string;
  photoUrl?: string;
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
  employmentType: EmploymentType;
  serviceTenureYears: number;
  authMethod: MemberRegistrationAuthMethod;
  note: string;
  reviewStatus: MemberRegistrationStatus;
  reviewerNote: string;
  reviewedByUid: string;
  reviewedByName: string;
  authorizedReviewerUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const DEPARTMENT_GROUP_LABELS: Record<string, string> = {
  anesthesiologist: 'วิสัญญีแพทย์',
  nurse_anesthetist: 'พยาบาลวิสัญญี',
  support_staff: 'เจ้าหน้าที่สนับสนุนบริการ',
};

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  civil_servant: 'ข้าราชการ',
  government_employee: 'พนักงานราชการ',
  ministry_staff: 'พนักงานกระทรวงสาธารณสุข (พกส.)',
};

export function resolveDepartmentGroupLabel(
  code: string,
  orgOptions?: DepartmentOrgOptionsConfig
): string {
  const clean = (code || '').trim();
  if (!clean) return '-';
  const match = orgOptions?.departmentGroups?.find((g) => g.id === clean);
  if (match?.label) return match.label;
  return DEPARTMENT_GROUP_LABELS[clean] || clean;
}

export function resolveEmploymentTypeLabel(
  code: string,
  orgOptions?: DepartmentOrgOptionsConfig
): string {
  const clean = (code || '').trim();
  if (!clean) return '-';
  const match = orgOptions?.employmentTypes?.find((e) => e.id === clean);
  if (match?.label) return match.label;
  return EMPLOYMENT_TYPE_LABELS[clean] || clean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  staff: 'เจ้าหน้าที่',
  supervisor: 'หัวหน้างาน / หัวหน้าเวร',
  hr: 'ฝ่ายบุคคล (HR)',
  admin: 'ผู้ดูแลระบบ',
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  off_day: 'F = หยุด (ขอหยุดประจำเดือน)',
  annual: 'V = ลาพักผ่อน',
  personal: 'B = ลากิจส่วนตัว',
  single_morning: 'N = เวรเช้า (08.00–16.00 น.)',
  night_shift: 'ด / D = เวรดึก (00.00–08.00 น.)',
  sick: 'ป = ลาป่วย',
  maternity: 'ค = ลาคลอดบุตร',
  paternity: 'ช = ลาช่วยเหลือภริยาที่คลอดบุตร',
  training: 'อ = ลาไปศึกษา ฝึกอบรม ดูงาน',
  ordination: 'บ = ลาอุปสมบท / ประกอบพิธีฮัจญ์',
  military: 'ท = ลาตรวจเลือก / เตรียมพล',
  spouse_follow: 'ต = ลาติดตามคู่สมรส',
  rehab: 'ฟ = ลาไปฟื้นฟูสมรรถภาพด้านอาชีพ',
};

export const LEAVE_TYPE_SHORT_CODES: Record<
  LeaveType,
  {
    code: string;
    shortLabel: string;
    cellClass: string;
    badgeClass: string;
    isScheduleRequest: boolean;
  }
> = {
  off_day: {
    code: 'F',
    shortLabel: 'หยุด',
    cellClass: 'bg-emerald-100 text-emerald-950 font-bold',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    isScheduleRequest: true,
  },
  annual: {
    code: 'V',
    shortLabel: 'ลาพักผ่อน',
    cellClass: 'bg-violet-100 text-violet-950 font-bold',
    badgeClass: 'bg-violet-100 text-violet-900 border-violet-200',
    isScheduleRequest: false,
  },
  personal: {
    code: 'B',
    shortLabel: 'ลากิจ',
    cellClass: 'bg-amber-100 text-amber-950 font-bold',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    isScheduleRequest: false,
  },
  single_morning: {
    code: 'N',
    shortLabel: 'เวรเช้า 08.00-16.00',
    cellClass: 'bg-sky-100 text-sky-950 font-bold',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-200',
    isScheduleRequest: true,
  },
  night_shift: {
    code: 'D',
    shortLabel: 'เวรดึก 00.00-08.00',
    cellClass: 'bg-indigo-100 text-indigo-950 font-bold',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    isScheduleRequest: true,
  },
  sick: {
    code: 'ป',
    shortLabel: 'ลาป่วย',
    cellClass: 'bg-rose-100 text-rose-950 font-bold',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
    isScheduleRequest: false,
  },
  maternity: {
    code: 'ค',
    shortLabel: 'ลาคลอด',
    cellClass: 'bg-purple-100 text-purple-950 font-bold',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
    isScheduleRequest: false,
  },
  paternity: {
    code: 'ช',
    shortLabel: 'ช่วยภริยาคลอด',
    cellClass: 'bg-teal-100 text-teal-950 font-bold',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-200',
    isScheduleRequest: false,
  },
  training: {
    code: 'อ',
    shortLabel: 'อบรม/ศึกษา',
    cellClass: 'bg-cyan-100 text-cyan-950 font-bold',
    badgeClass: 'bg-cyan-100 text-cyan-900 border-cyan-200',
    isScheduleRequest: false,
  },
  ordination: {
    code: 'บ',
    shortLabel: 'อุปสมบท',
    cellClass: 'bg-orange-100 text-orange-950 font-bold',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-200',
    isScheduleRequest: false,
  },
  military: {
    code: 'ท',
    shortLabel: 'ตรวจเลือก/เตรียมพล',
    cellClass: 'bg-slate-200 text-slate-950 font-bold',
    badgeClass: 'bg-slate-100 text-slate-900 border-slate-300',
    isScheduleRequest: false,
  },
  spouse_follow: {
    code: 'ต',
    shortLabel: 'ติดตามคู่สมรส',
    cellClass: 'bg-fuchsia-100 text-fuchsia-950 font-bold',
    badgeClass: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-200',
    isScheduleRequest: false,
  },
  rehab: {
    code: 'ฟ',
    shortLabel: 'ฟื้นฟูอาชีพ',
    cellClass: 'bg-lime-100 text-lime-950 font-bold',
    badgeClass: 'bg-lime-100 text-lime-900 border-lime-200',
    isScheduleRequest: false,
  },
};

const THAI_MONTH_ABBR = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_MONTH_FULL = [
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

export function formatThaiMonthYear(yyyyMm: string, full = false): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return yyyyMm;
  const label = full ? THAI_MONTH_FULL[m - 1] : THAI_MONTH_ABBR[m - 1];
  return `${label} ${y + 543}`;
}

export function formatThaiShortDate(iso: string): string {
  if (!SCHEMA_LIMITS.DATE_PATTERN.test(iso)) return iso;
  const [yStr, mStr, dStr] = iso.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d || m < 1 || m > 12) return iso;
  return `${d} ${THAI_MONTH_ABBR[m - 1]} ${y + 543}`;
}

export function enumerateContiguousDates(startDate: string, endDate: string, maxDays = 90): string[] {
  if (!SCHEMA_LIMITS.DATE_PATTERN.test(startDate) || !SCHEMA_LIMITS.DATE_PATTERN.test(endDate)) {
    return [];
  }
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export function normalizeSelectedDates(dates: string[], maxDays = MAX_MULTI_BOOKING_DATES): string[] {
  const unique = new Set<string>();
  for (const raw of dates) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!SCHEMA_LIMITS.DATE_PATTERN.test(trimmed)) continue;
    const d = new Date(`${trimmed}T00:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    unique.add(trimmed);
  }
  return Array.from(unique).sort().slice(0, maxDays);
}

export function resolveRequestDates(
  item: { startDate: string; endDate: string; selectedDates?: string[] },
  maxDays = 90
): string[] {
  if (Array.isArray(item.selectedDates) && item.selectedDates.length > 0) {
    const normalized = normalizeSelectedDates(item.selectedDates, maxDays);
    if (normalized.length > 0) return normalized;
  }
  return enumerateContiguousDates(item.startDate, item.endDate, maxDays);
}

export function isNonConsecutiveDates(dates: string[]): boolean {
  if (dates.length <= 1) return false;
  const sorted = normalizeSelectedDates(dates, 365);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = new Date(`${sorted[i - 1]}T00:00:00`);
    const cur = new Date(`${sorted[i]}T00:00:00`);
    const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86400000);
    if (diffDays !== 1) return true;
  }
  return false;
}

export function formatRequestDateSummary(
  item: { startDate: string; endDate: string; selectedDates?: string[] },
  maxInline = 4
): string {
  const dates = resolveRequestDates(item);
  if (dates.length === 0) return item.startDate;
  if (dates.length === 1) return formatThaiShortDate(dates[0]);
  if (!isNonConsecutiveDates(dates)) {
    return `${formatThaiShortDate(dates[0])} – ${formatThaiShortDate(dates[dates.length - 1])}`;
  }
  if (dates.length <= maxInline) {
    return dates.map((d) => formatThaiShortDate(d)).join(', ');
  }
  const head = dates.slice(0, maxInline).map((d) => formatThaiShortDate(d)).join(', ');
  return `${head} (+อีก ${dates.length - maxInline} วัน)`;
}

export function resolveDayLeaveType(
  item: {
    leaveType?: LeaveType;
    dayDetails?: LeaveDayDetail[];
    dayLeaveTypes?: LeaveCoverageDayType[];
  },
  dateIso: string
): LeaveType {
  if (Array.isArray(item.dayDetails)) {
    const found = item.dayDetails.find((d) => d.date === dateIso);
    if (found && found.leaveType) return found.leaveType;
  }
  if (Array.isArray(item.dayLeaveTypes)) {
    const found = item.dayLeaveTypes.find((d) => d.date === dateIso);
    if (found && found.leaveType) return found.leaveType;
  }
  return item.leaveType || 'annual';
}

export function resolveDayReason(
  item: {
    reason: string;
    dayDetails?: LeaveDayDetail[];
  },
  dateIso: string
): string {
  if (Array.isArray(item.dayDetails)) {
    const found = item.dayDetails.find((d) => d.date === dateIso);
    if (found && typeof found.reason === 'string' && found.reason.trim().length > 0) {
      return found.reason.trim();
    }
  }
  return item.reason;
}

export function resolveDayStatus(
  item: {
    status?: LeaveStatus;
    dayDetails?: LeaveDayDetail[];
    dayLeaveTypes?: LeaveCoverageDayType[];
  },
  dateIso: string
): DayApprovalStatus {
  if (item.status === 'rejected' || item.status === 'cancelled') {
    return 'rejected';
  }
  if (Array.isArray(item.dayDetails)) {
    const found = item.dayDetails.find((d) => d.date === dateIso);
    if (found?.status === 'approved' || found?.status === 'rejected' || found?.status === 'pending') {
      return found.status;
    }
  }
  if (Array.isArray(item.dayLeaveTypes)) {
    const found = item.dayLeaveTypes.find((d) => d.date === dateIso);
    if (found?.status === 'approved' || found?.status === 'rejected' || found?.status === 'pending') {
      return found.status;
    }
  }
  if (item.status === 'approved') return 'approved';
  return 'pending';
}

export function resolveActiveRequestDates(
  item: {
    status?: LeaveStatus;
    startDate: string;
    endDate: string;
    selectedDates?: string[];
    dayDetails?: LeaveDayDetail[];
    dayLeaveTypes?: LeaveCoverageDayType[];
  },
  maxDays = 90
): string[] {
  if (item.status === 'rejected' || item.status === 'cancelled') {
    return [];
  }
  return resolveRequestDates(item, maxDays).filter((d) => resolveDayStatus(item, d) !== 'rejected');
}

export interface RequestDayDecisionSummary {
  totalCount: number;
  approvedCount: number;
  rejectedCount: number;
  approvedDates: string[];
  rejectedDates: string[];
  pendingDates: string[];
  isPartial: boolean;
}

export function getRequestDayDecisionSummary(item: {
  status?: LeaveStatus;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  dayLeaveTypes?: LeaveCoverageDayType[];
}): RequestDayDecisionSummary {
  const dates = resolveRequestDates(item, 90);
  const approvedDates: string[] = [];
  const rejectedDates: string[] = [];
  const pendingDates: string[] = [];
  for (const d of dates) {
    const st = resolveDayStatus(item, d);
    if (st === 'approved') approvedDates.push(d);
    else if (st === 'rejected') rejectedDates.push(d);
    else pendingDates.push(d);
  }
  return {
    totalCount: dates.length,
    approvedCount: approvedDates.length,
    rejectedCount: rejectedDates.length,
    approvedDates,
    rejectedDates,
    pendingDates,
    isPartial: item.status === 'approved' && approvedDates.length > 0 && rejectedDates.length > 0,
  };
}

export function resolveDayEntries(
  item: {
    leaveType: LeaveType;
    reason: string;
    status?: LeaveStatus;
    startDate: string;
    endDate: string;
    selectedDates?: string[];
    dayDetails?: LeaveDayDetail[];
    dayLeaveTypes?: LeaveCoverageDayType[];
  },
  maxDays = 90
): LeaveDayDetail[] {
  const dates = resolveRequestDates(item, maxDays);
  return dates.map((date) => ({
    date,
    leaveType: resolveDayLeaveType(item, date),
    reason: resolveDayReason(item, date),
    status: resolveDayStatus(item, date),
  }));
}

export function getRequestUniqueLeaveTypes(item: {
  leaveType?: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  dayLeaveTypes?: LeaveCoverageDayType[];
}): LeaveType[] {
  const dates = resolveRequestDates(item);
  const seen = new Set<LeaveType>();
  const ordered: LeaveType[] = [];
  if (dates.length === 0) {
    const fallback = item.leaveType || 'annual';
    return [fallback];
  }
  for (const d of dates) {
    const lt = resolveDayLeaveType(item, d);
    if (!seen.has(lt)) {
      seen.add(lt);
      ordered.push(lt);
    }
  }
  return ordered.length > 0 ? ordered : [item.leaveType || 'annual'];
}

export function hasMixedLeaveTypes(item: {
  leaveType?: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  dayLeaveTypes?: LeaveCoverageDayType[];
}): boolean {
  return getRequestUniqueLeaveTypes(item).length > 1;
}

export function hasMixedDayReasons(item: {
  reason: string;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
}): boolean {
  if (!Array.isArray(item.dayDetails) || item.dayDetails.length <= 1) return false;
  const reasons = new Set(item.dayDetails.map((d) => d.reason.trim()).filter(Boolean));
  return reasons.size > 1;
}

export function formatRequestLeaveTypeSummary(item: {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  selectedDates?: string[];
  dayDetails?: LeaveDayDetail[];
  dayLeaveTypes?: LeaveCoverageDayType[];
}): string {
  const types = getRequestUniqueLeaveTypes(item);
  if (types.length <= 1) {
    return LEAVE_TYPE_LABELS[types[0] || item.leaveType];
  }
  return types
    .map((lt) => `${LEAVE_TYPE_SHORT_CODES[lt].code} ${LEAVE_TYPE_SHORT_CODES[lt].shortLabel}`)
    .join(', ');
}

export interface MonthDeadlineEvaluation {
  targetMonth: string;
  allowed: boolean;
  isExempt: boolean;
  isOverride: boolean;
  cutoffDescription: string;
  reasonIfBlocked: string;
  cutoffDateIso: string | null;
  remainingDays: number | null;
}

export function getMonthDeadlineStatus(
  targetMonth: string,
  config: BookingDeadlinesConfig,
  nowDate: Date = new Date()
): MonthDeadlineEvaluation {
  const [yStr, mStr] = targetMonth.split('-');
  const targetYear = Number(yStr);
  const targetMon = Number(mStr);
  const targetLabel = formatThaiMonthYear(targetMonth, true);

  if (!targetYear || !targetMon || targetMon < 1 || targetMon > 12) {
    return {
      targetMonth,
      allowed: true,
      isExempt: false,
      isOverride: false,
      cutoffDescription: 'ไม่จำกัดเขตเวลา',
      reasonIfBlocked: '',
      cutoffDateIso: null,
      remainingDays: null,
    };
  }

  if (!config.enabled) {
    return {
      targetMonth,
      allowed: true,
      isExempt: false,
      isOverride: false,
      cutoffDescription: 'แอดมินเปิดให้ขอหยุด/ขอลาได้ตลอดเวลา (ไม่ได้เปิดใช้การล็อกวันหมดเขต)',
      reasonIfBlocked: '',
      cutoffDateIso: null,
      remainingDays: null,
    };
  }

  const override = config.monthlyOverrides.find((o) => o.month === targetMonth);
  if (override) {
    if (override.mode === 'open') {
      return {
        targetMonth,
        allowed: true,
        isExempt: false,
        isOverride: true,
        cutoffDescription: override.note
          ? `เปิดรับเป็นกรณีพิเศษ: ${override.note}`
          : `แอดมินเปิดรับคำขอเดือน ${targetLabel} เป็นกรณีพิเศษ`,
        reasonIfBlocked: '',
        cutoffDateIso: null,
        remainingDays: null,
      };
    }
    if (override.mode === 'closed') {
      const reason = override.note
        ? `ปิดรับคำขอเดือน ${targetLabel} แล้ว (${override.note})`
        : `แอดมินปิดรับคำขอหยุด/ขอลาสำหรับเดือน ${targetLabel} แล้ว`;
      return {
        targetMonth,
        allowed: false,
        isExempt: false,
        isOverride: true,
        cutoffDescription: reason,
        reasonIfBlocked: reason,
        cutoffDateIso: null,
        remainingDays: 0,
      };
    }
    if (override.mode === 'custom' && override.deadlineDate) {
      const hhmm = /^\d{2}:\d{2}$/.test(override.deadlineTime) ? override.deadlineTime : '23:59';
      const cutoffInstant = new Date(`${override.deadlineDate}T${hhmm}:59`);
      const [cy, cm, cd] = override.deadlineDate.split('-').map(Number);
      const thaiCutoffDate = `${cd} ${THAI_MONTH_ABBR[(cm || 1) - 1]} ${(cy || 0) + 543} เวลา ${hhmm} น.`;
      const allowed = nowDate.getTime() <= cutoffInstant.getTime();
      const diffMs = cutoffInstant.getTime() - nowDate.getTime();
      const remainingDays = Math.max(0, Math.ceil(diffMs / 86400000));
      const desc = `กำหนดปิดรับเดือน ${targetLabel}: ภายใน ${thaiCutoffDate}${override.note ? ` (${override.note})` : ''}`;
      return {
        targetMonth,
        allowed,
        isExempt: false,
        isOverride: true,
        cutoffDescription: desc,
        reasonIfBlocked: allowed ? '' : `หมดเขตส่งคำขอสำหรับเดือน ${targetLabel} แล้ว (${thaiCutoffDate})`,
        cutoffDateIso: override.deadlineDate,
        remainingDays,
      };
    }
  }

  // Default rule: before day X (default 10) of previous month for next month's leave
  const prevMonthDate = new Date(targetYear, targetMon - 2, 1);
  const prevYear = prevMonthDate.getFullYear();
  const prevMonIdx = prevMonthDate.getMonth(); // 0-11
  const prevMm = String(prevMonIdx + 1).padStart(2, '0');
  const cutoffDay = Math.max(1, Math.min(28, Number(config.defaultCutoffDay) || 10));
  const cutoffDd = String(cutoffDay).padStart(2, '0');
  const cutoffDateIso = `${prevYear}-${prevMm}-${cutoffDd}`;
  const prevMonthThai = `${THAI_MONTH_ABBR[prevMonIdx]} ${prevYear + 543}`;

  let cutoffInstant: Date;
  let cutoffDescription: string;
  if (config.cutoffBoundary === 'end_of_day') {
    cutoffInstant = new Date(`${cutoffDateIso}T23:59:59`);
    cutoffDescription = `เปิดรับเดือน ${targetLabel} ถึงวันที่ ${cutoffDay} ${prevMonthThai} เวลา 23:59 น.`;
  } else {
    // 'before_day': strictly before day 10 (closes at day 10 00:00:00, i.e., up to day 9 23:59:59)
    cutoffInstant = new Date(`${cutoffDateIso}T00:00:00`);
    const lastOpenDay = Math.max(1, cutoffDay - 1);
    cutoffDescription =
      cutoffDay > 1
        ? `เปิดรับเดือน ${targetLabel} ล่วงหน้าก่อนวันที่ ${cutoffDay} ${prevMonthThai} (ยื่นได้ถึงวันที่ ${lastOpenDay} ${prevMonthThai} 23:59 น.)`
        : `เปิดรับเดือน ${targetLabel} ก่อนวันที่ 1 ${prevMonthThai}`;
  }

  const allowed = nowDate.getTime() < cutoffInstant.getTime();
  const diffMs = cutoffInstant.getTime() - nowDate.getTime();
  const remainingDays = allowed ? Math.max(0, Math.ceil(diffMs / 86400000)) : 0;

  return {
    targetMonth,
    allowed,
    isExempt: false,
    isOverride: false,
    cutoffDescription,
    reasonIfBlocked: allowed
      ? ''
      : `หมดเขตขอลาหยุดล่วงหน้าสำหรับเดือน ${targetLabel} แล้ว (หมดเขตก่อนวันที่ ${cutoffDay} ${prevMonthThai})`,
    cutoffDateIso,
    remainingDays,
  };
}

export function evaluateBookingDeadline(
  targetDateIso: string,
  leaveType: LeaveType,
  config: BookingDeadlinesConfig,
  nowDate: Date = new Date()
): MonthDeadlineEvaluation {
  const targetMonth = targetDateIso.slice(0, 7);
  const baseEval = getMonthDeadlineStatus(targetMonth, config, nowDate);
  if (config.exemptLeaveTypes.includes(leaveType)) {
    return {
      ...baseEval,
      allowed: true,
      isExempt: true,
      reasonIfBlocked: '',
    };
  }
  return baseEval;
}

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

export const REGISTRATION_STATUS_LABELS: Record<MemberRegistrationStatus, string> = {
  pending_hr_review: 'รอฝ่ายบุคคลตรวจสอบสิทธิ์/วันลาสะสม',
  verified: 'ตรวจสอบข้อมูลสมาชิกแล้ว',
  rejected: 'ข้อมูลไม่ถูกต้อง / ต้องแก้ไข',
};
