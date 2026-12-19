import {
  calculateMixedDaysForEntries,
  DEFAULT_THAI_HOLIDAYS,
} from '../data/thaiHolidays';
import {
  DAY_PORTION_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  MAX_MULTI_BOOKING_DATES,
  normalizeSelectedDates,
  resolveRequestDates,
  SCHEMA_LIMITS,
  type DayPortion,
  type HolidayItem,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type UserProfile,
} from '../types/anesthesiology';
import { parseCsvMatrix } from './staffCsv';

export interface LeaveCsvFieldSpec {
  key: keyof LeaveCsvRawInput;
  thHeader: string;
}

export interface LeaveCsvRawInput {
  applicantIdentifier: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  selectedDates: string;
  dayPortion: string;
  totalDays: string;
  reason: string;
  status: string;
  substituteName: string;
  contactDuringLeave: string;
  supervisorNote: string;
}

export type LeaveCsvRowStatus = 'ready' | 'duplicate_overlap' | 'blank_type' | 'error';

export interface ParsedLeaveCsvRow {
  rowNumber: number; // 1-based line number in CSV (header is row 1, data starts at row 2)
  applicantIdentifier: string;
  matchedUser: UserProfile | null;
  leaveType: LeaveType;
  rawLeaveTypeCode: string;
  startDate: string;
  endDate: string;
  selectedDates: string[];
  dayPortion: DayPortion;
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  substituteName: string;
  contactDuringLeave: string;
  supervisorNote: string;
  rowStatus: LeaveCsvRowStatus;
  overlapSource?: 'existing' | 'in_csv';
  messages: string[];
}

export interface ParsedLeaveCsvStaffSummary {
  name: string;
  matchedUser: UserProfile | null;
  rowCount: number;
}

export interface ParsedLeaveCsvResult {
  headersDetected: string[];
  hasRequiredColumns: boolean;
  rows: ParsedLeaveCsvRow[];
  staffSummaries: ParsedLeaveCsvStaffSummary[];
  unmatchedStaffNames: string[];
  summary: {
    total: number;
    ready: number;
    overlap: number;
    blankSkipped: number;
    errors: number;
  };
}

export const LEAVE_CSV_COLUMNS: LeaveCsvFieldSpec[] = [
  { key: 'applicantIdentifier', thHeader: 'ชื่อ-นามสกุล หรือ Username' },
  { key: 'leaveType', thHeader: 'ประเภทการลา' },
  { key: 'startDate', thHeader: 'วันที่เริ่มลา (YYYY-MM-DD)' },
  { key: 'endDate', thHeader: 'วันสิ้นสุดลา (YYYY-MM-DD)' },
  { key: 'selectedDates', thHeader: 'ระบุวันไม่ติดกัน (คั่นด้วย ;)' },
  { key: 'dayPortion', thHeader: 'ช่วงเวลา (เต็มวัน/ครึ่งเช้า/ครึ่งบ่าย)' },
  { key: 'totalDays', thHeader: 'จำนวนวันลา' },
  { key: 'reason', thHeader: 'เหตุผลการลา' },
  { key: 'status', thHeader: 'สถานะคำขอ' },
  { key: 'substituteName', thHeader: 'ผู้ปฏิบัติงานแทน' },
  { key: 'contactDuringLeave', thHeader: 'ติดต่อระหว่างลา' },
  { key: 'supervisorNote', thHeader: 'หมายเหตุผู้อนุมัติ' },
];

const HEADER_ALIASES: Record<keyof LeaveCsvRawInput, string[]> = {
  applicantIdentifier: [
    'ชื่อ-นามสกุล หรือ username',
    'ชื่อ-นามสกุลหรือusername',
    'ชื่อ-นามสกุล',
    'ชื่อนามสกุล',
    'ชื่อสกุล',
    'ชื่อ-สกุล',
    'ชื่อผู้ขอลา',
    'ผู้ขอลา',
    'บุคลากร',
    'username',
    'staff',
    'applicant',
    'applicantname',
    'displayname',
    'name',
  ],
  leaveType: [
    'ประเภทการลา',
    'ประเภทลา',
    'ประเภท',
    'ชนิดการลา',
    'รหัสการลา',
    'leavetype',
    'type',
  ],
  startDate: [
    'วันที่เริ่มลา (yyyy-mm-dd)',
    'วันที่เริ่มลา(yyyy-mm-dd)',
    'วันที่เริ่มลา',
    'วันเริ่มลา',
    'เริ่มวันที่',
    'วันที่ลา',
    'startdate',
    'start',
    'date',
  ],
  endDate: [
    'วันสิ้นสุดลา (yyyy-mm-dd)',
    'วันสิ้นสุดลา(yyyy-mm-dd)',
    'วันสิ้นสุดลา',
    'วันที่สิ้นสุดลา',
    'วันสิ้นสุด',
    'ถึงวันที่',
    'enddate',
    'end',
  ],
  selectedDates: [
    'ระบุวันไม่ติดกัน (คั่นด้วย ;)',
    'ระบุวันไม่ติดกัน(คั่นด้วย;)',
    'วันไม่ติดกัน',
    'วันที่เลือก',
    'รายการวันที่',
    'selecteddates',
    'dates',
  ],
  dayPortion: [
    'ช่วงเวลา (เต็มวัน/ครึ่งเช้า/ครึ่งบ่าย)',
    'ช่วงเวลา(เต็มวัน/ครึ่งเช้า/ครึ่งบ่าย)',
    'ช่วงเวลา',
    'ช่วงวัน',
    'dayportion',
    'portion',
  ],
  totalDays: [
    'จำนวนวันลา',
    'จำนวนวัน',
    'วันลา',
    'totaldays',
    'days',
  ],
  reason: ['เหตุผลการลา', 'เหตุผล', 'หมายเหตุการลา', 'รายละเอียด', 'reason'],
  status: ['สถานะคำขอ', 'สถานะ', 'status'],
  substituteName: ['ผู้ปฏิบัติงานแทน', 'ผู้รับมอบงานแทน', 'ผู้ทำหน้าที่แทน', 'substitute', 'substitutename'],
  contactDuringLeave: ['ติดต่อระหว่างลา', 'เบอร์ติดต่อระหว่างลา', 'เบอร์โทรระหว่างลา', 'contactduringleave', 'contact'],
  supervisorNote: ['หมายเหตุผู้อนุมัติ', 'ความเห็นหัวหน้างาน', 'หมายเหตุ', 'supervisornote', 'note'],
};

function normalizeHeaderToken(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function normalizeLookup(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function stripThaiTitlePrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^(น\.ส\.|นางสาว|นาง|นาย|พว\.|นพ\.|พญ\.|ทพ\.|ทพญ\.|ภก\.|ภญ\.|ดร\.|ผศ\.|รศ\.|ศ\.|คุณ)\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function detectAppSheetLeaveCsv(csvText: string): boolean {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return false;
  const headerTokens = new Set(matrix[0].map((h) => normalizeHeaderToken(h)));
  const hasAppSheetHeaders =
    headerTokens.has('date') && headerTokens.has('name') && headerTokens.has('type');
  if (!hasAppSheetHeaders) return false;
  const typeIdx = matrix[0].findIndex((h) => normalizeHeaderToken(h) === 'type');
  if (typeIdx === -1) return false;
  const codes = new Set(
    matrix
      .slice(1)
      .map((r) => (r[typeIdx] || '').trim().toUpperCase())
      .filter(Boolean)
  );
  return codes.has('D') || (codes.has('F') && codes.has('V'));
}

function csvCell(val: string | number): string {
  return `"${String(val).replace(/"/g, '""')}"`;
}

function triggerCsvDownload(filename: string, lines: string[]): void {
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportLeaveCsvTemplate(): void {
  const headers = LEAVE_CSV_COLUMNS.map((c) => csvCell(c.thHeader)).join(',');
  const sampleRows: Array<Array<string | number>> = [
    [
      'พว.ณิชาภา วงศ์สุรินทร์',
      'ลาพักผ่อน',
      '2026-06-08',
      '2026-06-10',
      '',
      'เต็มวัน',
      '',
      'พักผ่อนประจำปีกับครอบครัว',
      'อนุมัติแล้ว',
      'พว.ปาริชาติ ใจดี',
      '089-765-4321',
      'อนุมัติตามโควต้าประจำเดือน',
    ],
    [
      'นพ.กิตติพงศ์ วัฒนากุล',
      'F',
      '',
      '',
      '2026-06-12;2026-06-19',
      'เต็มวัน',
      2,
      'ขอหยุดประจำเดือนตามตารางเวร',
      'อนุมัติแล้ว',
      '',
      '081-234-5678',
      '',
    ],
    [
      'พว.ณิชาภา วงศ์สุรินทร์',
      'ลากิจ',
      '2026-06-22',
      '2026-06-22',
      '',
      'ครึ่งเช้า',
      0.5,
      'ติดต่อราชการส่วนบุคคล',
      'รออนุมัติ',
      '',
      '089-765-4321',
      '',
    ],
    [
      'นายสมชาย สุขใจ',
      'ลาป่วย',
      '2026-06-25',
      '2026-06-26',
      '',
      'เต็มวัน',
      2,
      'อาการไข้หวัด แนบใบรับรองแพทย์',
      'อนุมัติแล้ว',
      '',
      '086-111-2233',
      'ตรวจสอบเอกสารเรียบร้อย',
    ],
  ];

  const lines = [headers, ...sampleRows.map((row) => row.map(csvCell).join(','))];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`ตัวอย่างไฟล์นำเข้า_ข้อมูลการลา_วิสัญญี_รพสุรินทร์_${today}.csv`, lines);
}

export function exportCurrentLeavesCsv(requests: LeaveRequest[]): void {
  const headers = LEAVE_CSV_COLUMNS.map((c) => csvCell(c.thHeader)).join(',');
  const lines = [
    headers,
    ...requests.map((r) => {
      const dates = resolveRequestDates(r, MAX_MULTI_BOOKING_DATES);
      const isMultiNonContiguous =
        Array.isArray(r.selectedDates) && r.selectedDates.length > 1;
      return [
        r.applicantName,
        LEAVE_TYPE_LABELS[r.leaveType] || r.leaveType,
        r.startDate,
        r.endDate,
        isMultiNonContiguous ? dates.join(';') : '',
        DAY_PORTION_LABELS[r.dayPortion || 'full'] || 'เต็มวัน',
        r.totalDays,
        r.reason,
        LEAVE_STATUS_LABELS[r.status] || r.status,
        r.substituteName || '',
        r.contactDuringLeave || '',
        r.supervisorNote || '',
      ]
        .map(csvCell)
        .join(',');
    }),
  ];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`ข้อมูลการลา_วิสัญญี_รพสุรินทร์_${today}.csv`, lines);
}

function toNormalizedYear(rawYear: number): number {
  if (rawYear >= 2400) return rawYear - 543;
  if (rawYear < 100) {
    // Support 2-digit Buddhist Era years (e.g. 68, 69, 70 -> 2568..2570) vs CE (25..35)
    return rawYear >= 60 ? 1957 + rawYear : 2000 + rawYear;
  }
  return rawYear;
}

function buildValidatedIso(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseFlexibleDateIso(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // YYYY-MM-DD or YYYY/MM/DD (supports CE or BE 4-digit year)
  const ymd = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    const year = toNormalizedYear(Number(ymd[1]));
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    return buildValidatedIso(year, month, day);
  }

  // DD/MM/YYYY or DD-MM-YYYY (supports 2-digit or 4-digit CE/BE year)
  const dmy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = toNormalizedYear(Number(dmy[3]));
    return buildValidatedIso(year, month, day);
  }

  return null;
}

function resolveLeaveTypeValue(raw: string, treatFAsAnnual = false): LeaveType | null {
  const v = normalizeLookup(raw);
  if (!v) return null;

  // Match short code prefixes such as "V = ลาพักผ่อน" or bare codes
  const eqPrefix = v.split('=')[0]?.trim();
  const token = eqPrefix || v;

  if (token === 'f') {
    return treatFAsAnnual ? 'annual' : 'off_day';
  }
  if (token === 'off_day' || token === 'off' || v.includes('ขอหยุด') || v === 'หยุด' || v.includes('หยุดประจำเดือน')) {
    return 'off_day';
  }
  if (
    token === 'annual' ||
    token === 'v' ||
    v.includes('ลาพักผ่อน') ||
    v.includes('ลาพักร้อน') ||
    v.includes('พักผ่อน') ||
    v.includes('พักร้อน')
  ) {
    return 'annual';
  }
  if (token === 'personal' || token === 'b' || v.includes('ลากิจ') || v.includes('กิจส่วนตัว')) {
    return 'personal';
  }
  if (
    token === 'single_morning' ||
    token === 'n' ||
    v.includes('เวรเช้าเดียว') ||
    v.includes('เวรเช้า') ||
    v.includes('เช้าเดียว')
  ) {
    return 'single_morning';
  }
  if (
    token === 'night_shift' ||
    token === 'd' ||
    token === 'ด' ||
    v.includes('เวรเวลา') ||
    v.includes('00.00') ||
    v.includes('เวรดึก')
  ) {
    return 'night_shift';
  }
  if (token === 'sick' || token === 'ป' || v.includes('ลาป่วย') || v === 'ป่วย') {
    return 'sick';
  }
  if (token === 'training' || token === 'อ' || v.includes('อบรม') || v.includes('ศึกษา') || v.includes('ดูงาน')) {
    return 'training';
  }
  if (token === 'maternity' || token === 'ค' || v.includes('คลอดบุตร') || v.includes('ลาคลอด')) {
    return 'maternity';
  }
  if (
    token === 'paternity' ||
    token === 'ช' ||
    v.includes('ช่วยเหลือภริยา') ||
    v.includes('ช่วยภริยา') ||
    v.includes('ภริยาคลอด') ||
    v.includes('ภริยาที่คลอด')
  ) {
    return 'paternity';
  }
  if (token === 'ordination' || token === 'บ' || v.includes('อุปสมบท') || v.includes('ฮัจญ์') || v.includes('บวช')) {
    return 'ordination';
  }
  if (token === 'military' || token === 'ท' || v.includes('ตรวจเลือก') || v.includes('เตรียมพล') || v.includes('เกณฑ์ทหาร')) {
    return 'military';
  }
  if (token === 'spouse_follow' || token === 'ต' || v.includes('ติดตามคู่สมรส') || v.includes('คู่สมรส')) {
    return 'spouse_follow';
  }
  if (token === 'rehab' || token === 'ฟ' || v.includes('ฟื้นฟูสมรรถภาพ') || v.includes('ฟื้นฟูอาชีพ')) {
    return 'rehab';
  }
  return null;
}

function resolveDayPortionValue(raw: string): DayPortion | null {
  const v = normalizeLookup(raw);
  if (!v) return 'full';
  if (v === 'full' || v.includes('เต็มวัน') || v === '1') return 'full';
  if (v === 'morning' || v.includes('เช้า')) return 'morning';
  if (v === 'afternoon' || v.includes('บ่าย')) return 'afternoon';
  return null;
}

function resolveLeaveStatusValue(raw: string): LeaveStatus | null {
  const v = normalizeLookup(raw);
  if (!v) return 'approved';
  if (v === 'approved' || v === 'อนุมัติ' || v === 'อนุมัติแล้ว') return 'approved';
  if (v === 'pending' || v.includes('รอ')) return 'pending';
  if (v === 'rejected' || v.includes('ไม่อนุมัติ') || v.includes('ปฏิเสธ')) return 'rejected';
  if (v === 'cancelled' || v.includes('ยกเลิก')) return 'cancelled';
  return null;
}

function enumerateDateSpanInclusive(startIso: string, endIso: string, maxDays = 90): string[] {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const list: string[] = [];
  const cur = new Date(start);
  while (cur <= end && list.length < maxDays) {
    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');
    list.push(`${yyyy}-${mm}-${dd}`);
    cur.setDate(cur.getDate() + 1);
  }
  return list;
}

export function parseAndValidateLeaveCsv(params: {
  csvText: string;
  existingUsers: UserProfile[];
  existingRequests: LeaveRequest[];
  customHolidays?: HolidayItem[];
  treatFAsAnnual?: boolean;
}): ParsedLeaveCsvResult {
  const matrix = parseCsvMatrix(params.csvText);
  if (matrix.length === 0) {
    return {
      headersDetected: [],
      hasRequiredColumns: false,
      rows: [],
      staffSummaries: [],
      unmatchedStaffNames: [],
      summary: { total: 0, ready: 0, overlap: 0, blankSkipped: 0, errors: 0 },
    };
  }

  const rawHeaders = matrix[0];
  const colIndexByField = new Map<keyof LeaveCsvRawInput, number>();

  rawHeaders.forEach((headerCell, idx) => {
    const token = normalizeHeaderToken(headerCell);
    if (!token) return;
    for (const field of Object.keys(HEADER_ALIASES) as Array<keyof LeaveCsvRawInput>) {
      if (colIndexByField.has(field)) continue;
      if (HEADER_ALIASES[field].some((alias) => normalizeHeaderToken(alias) === token)) {
        colIndexByField.set(field, idx);
        break;
      }
    }
  });

  const hasRequiredColumns =
    colIndexByField.has('applicantIdentifier') &&
    colIndexByField.has('leaveType') &&
    (colIndexByField.has('startDate') || colIndexByField.has('selectedDates'));

  const userByUsername = new Map<string, UserProfile>();
  const userByName = new Map<string, UserProfile>();
  const usersByStrippedName = new Map<string, UserProfile[]>();
  const userByUid = new Map<string, UserProfile>();

  params.existingUsers.forEach((u) => {
    userByUid.set(u.uid, u);
    if (u.username) {
      userByUsername.set(u.username.trim().toLowerCase(), u);
    }
    if (u.displayName) {
      userByName.set(normalizeLookup(u.displayName), u);
      const stripped = stripThaiTitlePrefix(u.displayName);
      if (stripped) {
        const list = usersByStrippedName.get(stripped) || [];
        list.push(u);
        usersByStrippedName.set(stripped, list);
      }
    }
  });

  // Map active existing leave dates per applicant UID to spot duplicates/overlaps
  const activeDatesByUid = new Map<string, Set<string>>();
  params.existingRequests
    .filter((r) => r.status === 'pending' || r.status === 'approved')
    .forEach((r) => {
      const set = activeDatesByUid.get(r.applicantUid) || new Set<string>();
      resolveRequestDates(r, 90).forEach((d) => set.add(d));
      activeDatesByUid.set(r.applicantUid, set);
    });

  const seenDatesInCsvByUid = new Map<string, Set<string>>();
  const holidays = [...DEFAULT_THAI_HOLIDAYS, ...(params.customHolidays || [])];

  const dataRows = matrix.slice(1).slice(0, 300);
  const parsedRows: ParsedLeaveCsvRow[] = [];
  const staffSummaryMap = new Map<string, ParsedLeaveCsvStaffSummary>();

  dataRows.forEach((cells, offset) => {
    const rowNumber = offset + 2;
    const getCell = (key: keyof LeaveCsvRawInput): string => {
      const idx = colIndexByField.get(key);
      if (idx === undefined) return '';
      return (cells[idx] ?? '').trim();
    };

    const messages: string[] = [];
    const applicantIdentifier = getCell('applicantIdentifier').slice(0, SCHEMA_LIMITS.NAME_MAX);
    const cleanedIdent = applicantIdentifier.replace(/^@/, '');
    const strippedIdent = stripThaiTitlePrefix(applicantIdentifier);
    const strippedCandidates = strippedIdent ? usersByStrippedName.get(strippedIdent) || [] : [];
    const matchedUser =
      (cleanedIdent && userByUsername.get(cleanedIdent.toLowerCase())) ||
      (cleanedIdent && userByUid.get(cleanedIdent)) ||
      (applicantIdentifier && userByName.get(normalizeLookup(applicantIdentifier))) ||
      (strippedCandidates.length === 1 ? strippedCandidates[0] : null) ||
      null;

    if (applicantIdentifier) {
      const key = normalizeLookup(applicantIdentifier);
      const existingSummary = staffSummaryMap.get(key);
      if (existingSummary) {
        existingSummary.rowCount += 1;
        if (!existingSummary.matchedUser && matchedUser) {
          existingSummary.matchedUser = matchedUser;
        }
      } else {
        staffSummaryMap.set(key, {
          name: applicantIdentifier,
          matchedUser,
          rowCount: 1,
        });
      }
    }

    if (!applicantIdentifier) {
      messages.push('กรุณาระบุชื่อ-นามสกุล หรือ Username ผู้ขอลา');
    } else if (!matchedUser) {
      messages.push(`ไม่พบบุคลากร "${applicantIdentifier}" ในระบบ (กรุณากดเพิ่มบุคลากรอัตโนมัติ หรือนำเข้าบุคลากรก่อน)`);
    }

    const rawLeaveType = getCell('leaveType');
    const isBlankLeaveType = !rawLeaveType;
    const parsedLeaveType = resolveLeaveTypeValue(rawLeaveType, Boolean(params.treatFAsAnnual));
    if (isBlankLeaveType) {
      messages.push('ไม่ได้ระบุรหัสประเภทการลา (ว่าง) — ระบบข้ามรายการนี้');
    } else if (!parsedLeaveType) {
      messages.push(
        `ไม่รู้จักประเภทการลา "${rawLeaveType}" (ใช้ V/F=ลาพักร้อน, B=ลากิจ, N=เวรเช้า, D/ด=เวรดึก, ป=ลาป่วย, อ, ค, บ)`
      );
    }
    const finalLeaveType: LeaveType = parsedLeaveType || 'annual';

    const rawPortion = getCell('dayPortion');
    const parsedPortion = resolveDayPortionValue(rawPortion);
    if (rawPortion && !parsedPortion) {
      messages.push(`ไม่รู้จักช่วงเวลา "${rawPortion}" (ใช้ เต็มวัน / ครึ่งเช้า / ครึ่งบ่าย)`);
    }
    const finalPortion: DayPortion = parsedPortion || 'full';

    const rawStatus = getCell('status');
    const parsedStatus = resolveLeaveStatusValue(rawStatus);
    if (rawStatus && !parsedStatus) {
      messages.push(`ไม่รู้จักสถานะ "${rawStatus}" (ใช้ อนุมัติแล้ว / รออนุมัติ / ไม่อนุมัติ / ยกเลิก)`);
    }
    const finalStatus: LeaveStatus = parsedStatus || 'approved';

    // Date resolution: explicit selectedDates OR contiguous startDate..endDate
    const rawSelectedDates = getCell('selectedDates');
    const rawStart = getCell('startDate');
    const rawEnd = getCell('endDate');

    let resolvedDates: string[] = [];
    let effectiveStart = '';
    let effectiveEnd = '';

    if (rawSelectedDates) {
      const tokens = rawSelectedDates
        .split(/[;,|]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const invalidTokens: string[] = [];
      const converted: string[] = [];
      tokens.forEach((t) => {
        const iso = parseFlexibleDateIso(t);
        if (iso) converted.push(iso);
        else invalidTokens.push(t);
      });
      if (invalidTokens.length > 0) {
        messages.push(`รูปแบบวันที่ไม่ถูกต้องในช่องระบุวันไม่ติดกัน: ${invalidTokens.join(', ')}`);
      }
      resolvedDates = normalizeSelectedDates(converted, MAX_MULTI_BOOKING_DATES);
      if (resolvedDates.length === 0 && invalidTokens.length === 0) {
        messages.push('กรุณาระบุวันที่ลาที่ถูกต้อง');
      }
      if (resolvedDates.length > 0) {
        effectiveStart = resolvedDates[0];
        effectiveEnd = resolvedDates[resolvedDates.length - 1];
      }
    } else {
      const startIso = parseFlexibleDateIso(rawStart);
      const endIso = rawEnd ? parseFlexibleDateIso(rawEnd) : startIso;

      if (!rawStart) {
        messages.push('กรุณาระบุวันที่เริ่มลา (เช่น 2026-06-08 หรือ 08/06/2569)');
      } else if (!startIso) {
        messages.push(`รูปแบบวันที่เริ่มลา "${rawStart}" ไม่ถูกต้อง`);
      }

      if (rawEnd && !endIso) {
        messages.push(`รูปแบบวันสิ้นสุดลา "${rawEnd}" ไม่ถูกต้อง`);
      }

      if (startIso && endIso) {
        if (endIso < startIso) {
          messages.push(`วันสิ้นสุดลา (${endIso}) ต้องไม่น้อยกว่าวันที่เริ่มลา (${startIso})`);
        } else {
          resolvedDates = enumerateDateSpanInclusive(startIso, endIso, MAX_MULTI_BOOKING_DATES);
          effectiveStart = startIso;
          effectiveEnd = endIso;
        }
      }
    }

    const effectivePortion: DayPortion =
      resolvedDates.length === 1 && (finalPortion === 'morning' || finalPortion === 'afternoon')
        ? finalPortion
        : 'full';

    // Total days calculation or override
    const rawTotalDays = getCell('totalDays');
    let totalDays = 0;
    if (rawTotalDays) {
      const num = Number(rawTotalDays.replace(/,/g, ''));
      if (!Number.isFinite(num) || num <= 0 || num > 180) {
        messages.push(`จำนวนวันลา "${rawTotalDays}" ต้องเป็นตัวเลขมากกว่า 0 และไม่เกิน 180`);
      } else {
        totalDays = Math.round(num * 2) / 2;
      }
    } else if (resolvedDates.length > 0) {
      const calc = calculateMixedDaysForEntries(
        resolvedDates.map((date) => ({ date, leaveType: finalLeaveType })),
        holidays,
        false,
        effectivePortion
      );
      totalDays =
        calc.workingDays > 0
          ? calc.workingDays
          : effectivePortion === 'full'
            ? resolvedDates.length
            : 0.5;
    }

    const rawReason = getCell('reason').slice(0, SCHEMA_LIMITS.REASON_MAX);
    const reason =
      rawReason ||
      (rawLeaveType
        ? `นำเข้าข้อมูลจาก CSV (รหัสเดิม: ${rawLeaveType})`
        : 'นำเข้าข้อมูลวันลาจากไฟล์ CSV');
    const substituteName = getCell('substituteName').slice(0, SCHEMA_LIMITS.NAME_MAX);
    const contactDuringLeave = getCell('contactDuringLeave').slice(
      0,
      SCHEMA_LIMITS.CONTACT_LEAVE_MAX
    );
    const supervisorNote = getCell('supervisorNote').slice(0, SCHEMA_LIMITS.NOTE_MAX);

    let overlapSource: 'existing' | 'in_csv' | undefined;
    if (
      !isBlankLeaveType &&
      matchedUser &&
      resolvedDates.length > 0 &&
      (finalStatus === 'pending' || finalStatus === 'approved')
    ) {
      const existingSet = activeDatesByUid.get(matchedUser.uid);
      const csvSet = seenDatesInCsvByUid.get(matchedUser.uid) || new Set<string>();

      const overlappedExisting = existingSet
        ? resolvedDates.filter((d) => existingSet.has(d))
        : [];
      const overlappedCsv = resolvedDates.filter((d) => csvSet.has(d));

      if (overlappedExisting.length > 0) {
        overlapSource = 'existing';
        messages.push(
          `มีวันลาในระบบตรงกัน (${overlappedExisting.slice(0, 3).join(', ')}${overlappedExisting.length > 3 ? '...' : ''})`
        );
      } else if (overlappedCsv.length > 0) {
        overlapSource = 'in_csv';
        messages.push(
          `วันที่ตรงกับแถวก่อนหน้าในไฟล์ CSV (${overlappedCsv.slice(0, 3).join(', ')})`
        );
      }

      resolvedDates.forEach((d) => csvSet.add(d));
      seenDatesInCsvByUid.set(matchedUser.uid, csvSet);
    }

    let rowStatus: LeaveCsvRowStatus = 'ready';
    if (isBlankLeaveType && hasRequiredColumns && matchedUser && resolvedDates.length > 0) {
      rowStatus = 'blank_type';
    } else if (!hasRequiredColumns || messages.some((m) => !overlapSource || m !== messages[messages.length - 1])) {
      // Any hard validation error overrides overlap notice
      if (!hasRequiredColumns || (messages.length > 0 && !overlapSource) || messages.length > 1) {
        rowStatus = 'error';
      } else if (overlapSource) {
        rowStatus = 'duplicate_overlap';
      }
    } else if (overlapSource) {
      rowStatus = 'duplicate_overlap';
    } else {
      messages.push(`พร้อมนำเข้า (${totalDays} วัน)`);
    }

    parsedRows.push({
      rowNumber,
      applicantIdentifier,
      matchedUser,
      leaveType: finalLeaveType,
      rawLeaveTypeCode: rawLeaveType,
      startDate: effectiveStart,
      endDate: effectiveEnd,
      selectedDates: resolvedDates,
      dayPortion: effectivePortion,
      totalDays: totalDays || 1,
      reason,
      status: finalStatus,
      substituteName,
      contactDuringLeave,
      supervisorNote,
      rowStatus,
      overlapSource,
      messages,
    });
  });

  const staffSummaries = Array.from(staffSummaryMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'th')
  );
  const unmatchedStaffNames = staffSummaries
    .filter((s) => !s.matchedUser)
    .map((s) => s.name);

  return {
    headersDetected: rawHeaders,
    hasRequiredColumns,
    rows: parsedRows,
    staffSummaries,
    unmatchedStaffNames,
    summary: {
      total: parsedRows.length,
      ready: parsedRows.filter((r) => r.rowStatus === 'ready').length,
      overlap: parsedRows.filter((r) => r.rowStatus === 'duplicate_overlap').length,
      blankSkipped: parsedRows.filter((r) => r.rowStatus === 'blank_type').length,
      errors: parsedRows.filter((r) => r.rowStatus === 'error').length,
    },
  };
}

export function exportLeaveCsvImportReport(
  results: Array<{
    rowNumber: number;
    applicantName: string;
    leaveSummary: string;
    outcome: 'created' | 'skipped' | 'failed';
    detail: string;
  }>
): void {
  const headers = ['แถวที่', 'ชื่อผู้ขอลา', 'ข้อมูลการลา', 'ผลลัพธ์', 'รายละเอียด']
    .map(csvCell)
    .join(',');
  const outcomeTh: Record<string, string> = {
    created: 'นำเข้าสำเร็จ',
    skipped: 'ข้ามรายการ',
    failed: 'ไม่สำเร็จ',
  };
  const lines = [
    headers,
    ...results.map((r) =>
      [r.rowNumber, r.applicantName, r.leaveSummary, outcomeTh[r.outcome] || r.outcome, r.detail]
        .map(csvCell)
        .join(',')
    ),
  ];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`ผลการนำเข้าข้อมูลการลา_CSV_${today}.csv`, lines);
}
