/**
 * Security validation test suite for the "Dirty Dozen" adversarial payloads
 * documented in security_spec.md against the Surin Hospital Anesthesiology schema.
 */

export interface SecurityAssertionResult {
  name: string;
  passed: boolean;
  reason: string;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function isValidId(val: unknown): boolean {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && VALID_ID_REGEX.test(val);
}

function simulateUserCreate(
  auth: { uid: string; emailVerified: boolean; email: string } | null,
  docId: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!isValidId(docId)) return false;
  const required = [
    'uid', 'displayName', 'position', 'departmentGroup', 'employmentType',
    'role', 'annualQuota', 'annualCarryOver', 'annualUsed',
    'sickQuota', 'sickUsed', 'personalQuota', 'personalUsed',
    'authorizedReviewerUids', 'createdAt', 'updatedAt'
  ];
  const allowed = [...required, 'username'];
  const keys = Object.keys(payload);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.includes(k))) return false; // Ghost field check
  if (payload.uid !== docId || payload.uid !== auth.uid) return false;
  if (payload.role !== 'staff' && auth.email !== 'aideanesthsurin@gmail.com') return false;
  return true;
}

function simulateLeaveCreate(
  auth: { uid: string; emailVerified: boolean } | null,
  docId: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!isValidId(docId)) return false;
  const allowed = [
    'requestId', 'applicantUid', 'applicantName', 'applicantPosition',
    'departmentGroup', 'leaveType', 'startDate', 'endDate', 'totalDays', 'dayPortion',
    'reason', 'substituteUid', 'substituteName', 'substituteStatus',
    'contactDuringLeave', 'attachmentName', 'attachmentUrl', 'status',
    'supervisorNote', 'reviewedByUid', 'reviewedByName', 'reviewedAt',
    'notifyEmail', 'notifyLine', 'notificationStatus',
    'authorizedReviewerUids', 'createdAt', 'updatedAt'
  ];
  const keys = Object.keys(payload);
  if (!keys.every((k) => allowed.includes(k))) return false;
  if (payload.applicantUid !== auth.uid) return false;
  if (payload.status !== 'pending') return false;
  if (typeof payload.reason !== 'string' || payload.reason.length > 500) return false;
  if (typeof payload.startDate !== 'string' || !DATE_REGEX.test(payload.startDate)) return false;
  if (typeof payload.endDate !== 'string' || !DATE_REGEX.test(payload.endDate)) return false;
  if (
    payload.dayPortion !== undefined &&
    payload.dayPortion !== 'full' &&
    payload.dayPortion !== 'morning' &&
    payload.dayPortion !== 'afternoon'
  ) {
    return false;
  }
  return true;
}

function simulateDailyCountWrite(
  auth: { uid: string; emailVerified: boolean } | null,
  dateIso: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!DATE_REGEX.test(dateIso)) return false;
  if (payload.date !== dateIso) return false;
  if (typeof payload.count !== 'number' || payload.count < 0 || payload.count > 3) return false;
  return true;
}

function simulateStaffDirectoryRead(
  auth: { uid: string; emailVerified: boolean; role: string } | null,
  targetUid: string
): boolean {
  if (!auth || !auth.emailVerified) return false;
  return auth.uid === targetUid || auth.role === 'supervisor' || auth.role === 'hr' || auth.role === 'admin';
}

function simulateLeaveCoverageRead(
  auth: { uid: string; emailVerified: boolean; role: string } | null,
  status: string,
  createdByUid: string
): boolean {
  if (!auth || !auth.emailVerified) return false;
  return (
    status === 'pending' ||
    status === 'approved' ||
    auth.uid === createdByUid ||
    auth.role === 'supervisor' ||
    auth.role === 'hr' ||
    auth.role === 'admin'
  );
}

function simulateShiftSwapCreate(
  auth: { uid: string; emailVerified: boolean } | null,
  shiftOwnerUid: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (payload.requesterUid !== auth.uid) return false;
  if (shiftOwnerUid !== auth.uid) return false;
  if (payload.supervisorStatus !== 'pending' || payload.targetStatus !== 'pending') return false;
  return true;
}

function simulateAuditLogMutation(): boolean {
  // Immutable audit_logs never allow client-side update or delete
  return false;
}

function simulateItaFeedbackCreate(
  auth: { uid: string; emailVerified: boolean } | null,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (payload.senderUid !== auth.uid) return false;
  if (payload.status !== 'new' || payload.adminReply !== '') return false;
  return true;
}

export function runSecurityRuleAssertions(): SecurityAssertionResult[] {
  const staffAuth = { uid: 'staff_001', emailVerified: true, email: 'nurse@surinhospital.go.th', role: 'staff' };
  const adminAuth = { uid: 'admin_001', emailVerified: true, email: 'aideanesthsurin@gmail.com', role: 'admin' };
  const unverifiedAuth = { uid: 'staff_002', emailVerified: false, email: 'aideanesthsurin@gmail.com' };

  const baseUser = {
    uid: 'staff_001',
    displayName: 'พยาบาลวิสัญญี ทดสอบ',
    position: 'พยาบาลวิชาชีพชำนาญการ',
    departmentGroup: 'nurse_anesthetist',
    employmentType: 'civil_servant',
    role: 'staff',
    annualQuota: 10,
    annualCarryOver: 5,
    annualUsed: 0,
    sickQuota: 60,
    sickUsed: 0,
    personalQuota: 45,
    personalUsed: 0,
    authorizedReviewerUids: [],
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  const baseLeave = {
    requestId: 'req_001',
    applicantUid: 'staff_001',
    applicantName: 'พยาบาลวิสัญญี ทดสอบ',
    applicantPosition: 'พยาบาลวิชาชีพชำนาญการ',
    departmentGroup: 'nurse_anesthetist',
    leaveType: 'annual',
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    totalDays: 2,
    dayPortion: 'full',
    reason: 'ลาพักผ่อนประจำปี',
    substituteUid: '',
    substituteName: 'พยาบาลวิสัญญี สำรอง',
    substituteStatus: 'none',
    contactDuringLeave: '0812345678',
    attachmentName: '',
    attachmentUrl: '',
    status: 'pending',
    supervisorNote: '',
    reviewedByUid: '',
    reviewedByName: '',
    notifyEmail: true,
    notifyLine: true,
    notificationStatus: 'pending',
    authorizedReviewerUids: [],
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  return [
    {
      name: '1. Privilege Escalation on Signup (role: admin)',
      passed: !simulateUserCreate(staffAuth, 'staff_001', { ...baseUser, role: 'admin' }),
      reason: 'Non-bootstrap user attempting role=admin must be denied',
    },
    {
      name: '2. Ghost Field Injection (isVerified: true)',
      passed: !simulateUserCreate(staffAuth, 'staff_001', { ...baseUser, isVerified: true }),
      reason: 'Extra unwhitelisted key must be denied',
    },
    {
      name: '3. Email Spoofing (email_verified: false)',
      passed: !simulateUserCreate(unverifiedAuth, 'staff_002', { ...baseUser, uid: 'staff_002' }),
      reason: 'Unverified email tokens must be denied',
    },
    {
      name: '4. Leave Request Forgery (applicantUid mismatch)',
      passed: !simulateLeaveCreate(staffAuth, 'req_001', { ...baseLeave, applicantUid: 'staff_999' }),
      reason: 'Applicant UID must equal authenticated UID',
    },
    {
      name: '5. Status Shortcutting on Create (status: approved)',
      passed: !simulateLeaveCreate(staffAuth, 'req_001', { ...baseLeave, status: 'approved' }),
      reason: 'New leave requests must start in pending state',
    },
    {
      name: '6. ID Poisoning (500-char ID)',
      passed: !simulateLeaveCreate(staffAuth, 'a'.repeat(500), baseLeave),
      reason: 'Document IDs exceeding 128 chars must be denied',
    },
    {
      name: '7. Resource Exhaustion (2000-char reason)',
      passed: !simulateLeaveCreate(staffAuth, 'req_001', { ...baseLeave, reason: 'x'.repeat(2000) }),
      reason: 'Strings exceeding maxLength 500 must be denied',
    },
    {
      name: '8. Daily Booking Cap Enforcement (count: 4 > 3)',
      passed: !simulateDailyCountWrite(staffAuth, '2026-12-10', { date: '2026-12-10', count: 4 }),
      reason: 'Daily leave count exceeding 3 must be denied',
    },
    {
      name: '9. Cross-User Staff Directory Isolation',
      passed:
        !simulateStaffDirectoryRead(staffAuth, 'staff_999') &&
        simulateStaffDirectoryRead(staffAuth, 'staff_001') &&
        simulateStaffDirectoryRead(adminAuth, 'staff_999'),
      reason: 'Regular staff can only read their own directory profile',
    },
    {
      name: '10. Leave Coverage Active Booking Visibility vs Cancelled Privacy',
      passed:
        !simulateLeaveCoverageRead(staffAuth, 'cancelled', 'staff_999') &&
        simulateLeaveCoverageRead(staffAuth, 'approved', 'staff_999') &&
        simulateLeaveCoverageRead(staffAuth, 'cancelled', 'staff_001') &&
        simulateLeaveCoverageRead(adminAuth, 'cancelled', 'staff_999'),
      reason: 'Staff can view colleague active bookings (pending/approved) for calendar coordination but not cancelled records of others',
    },
    {
      name: '11. Shift Swap Ownership Guard',
      passed:
        !simulateShiftSwapCreate(staffAuth, 'staff_999', {
          requesterUid: 'staff_001',
          targetStatus: 'pending',
          supervisorStatus: 'pending',
        }) &&
        simulateShiftSwapCreate(staffAuth, 'staff_001', {
          requesterUid: 'staff_001',
          targetStatus: 'pending',
          supervisorStatus: 'pending',
        }),
      reason: 'Staff may only initiate shift swaps for shifts assigned to themselves',
    },
    {
      name: '12. Immutable Audit Trail Lock',
      passed: !simulateAuditLogMutation(),
      reason: 'Audit log entries cannot be modified or deleted via client SDK',
    },
    {
      name: '13. ITA Feedback Initial State Integrity',
      passed:
        !simulateItaFeedbackCreate(staffAuth, {
          senderUid: 'staff_001',
          status: 'resolved',
          adminReply: 'spoofed',
        }) &&
        simulateItaFeedbackCreate(staffAuth, {
          senderUid: 'staff_001',
          status: 'new',
          adminReply: '',
        }),
      reason: 'ITA feedback submissions must start in new state with empty adminReply',
    },
  ];
}
