import {
  DEPARTMENT_GROUP_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  getDefaultLeaveQuotasForEmployment,
  resolveDepartmentGroupLabel,
  resolveEmploymentTypeLabel,
  ROLE_LABELS,
  SCHEMA_LIMITS,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type UserPrivateContact,
  type UserProfile,
  type UserRole,
} from '../types/anesthesiology';

export interface StaffCsvFieldSpec {
  key: keyof ParsedStaffCsvInput;
  thHeader: string;
}

export interface ParsedStaffCsvInput {
  displayName: string;
  position: string;
  departmentGroup: DepartmentGroup;
  employmentType: EmploymentType;
  role: UserRole;
  username: string;
  password: string;
  serviceTenureYears: number;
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
}

export type StaffCsvRowStatus = 'ready_create' | 'existing_match' | 'error';

export interface ParsedStaffCsvRow {
  rowNumber: number; // 1-based line number in CSV (header is row 1, data starts at row 2)
  data: ParsedStaffCsvInput;
  providedFields: {
    position: boolean;
    departmentGroup: boolean;
    employmentType: boolean;
    role: boolean;
    serviceTenureYears: boolean;
    annualQuota: boolean;
    annualCarryOver: boolean;
    annualUsed: boolean;
    sickQuota: boolean;
    sickUsed: boolean;
    personalQuota: boolean;
    personalUsed: boolean;
    email: boolean;
    phone: boolean;
    lineUserId: boolean;
  };
  matchedUser: UserProfile | null;
  status: StaffCsvRowStatus;
  messages: string[];
}

export interface ParsedStaffCsvResult {
  headersDetected: string[];
  hasRequiredNameColumn: boolean;
  rows: ParsedStaffCsvRow[];
  summary: {
    total: number;
    readyCreate: number;
    existingMatch: number;
    errors: number;
  };
}

export const STAFF_CSV_COLUMNS: StaffCsvFieldSpec[] = [
  { key: 'displayName', thHeader: 'ชื่อ-นามสกุล' },
  { key: 'position', thHeader: 'ตำแหน่ง' },
  { key: 'departmentGroup', thHeader: 'สายงาน' },
  { key: 'employmentType', thHeader: 'ประเภทบุคลากร' },
  { key: 'role', thHeader: 'บทบาท' },
  { key: 'username', thHeader: 'ชื่อผู้ใช้งาน(Username)' },
  { key: 'password', thHeader: 'รหัสผ่านเริ่มต้น' },
  { key: 'serviceTenureYears', thHeader: 'อายุราชการ(ปี)' },
  { key: 'annualQuota', thHeader: 'สิทธิพักผ่อนปีนี้' },
  { key: 'annualCarryOver', thHeader: 'พักผ่อนสะสม' },
  { key: 'annualUsed', thHeader: 'พักผ่อนใช้ไป' },
  { key: 'sickQuota', thHeader: 'สิทธิลาป่วย' },
  { key: 'sickUsed', thHeader: 'ลาป่วยใช้ไป' },
  { key: 'personalQuota', thHeader: 'สิทธิลากิจ' },
  { key: 'personalUsed', thHeader: 'ลากิจใช้ไป' },
  { key: 'email', thHeader: 'อีเมล' },
  { key: 'phone', thHeader: 'เบอร์โทรศัพท์' },
  { key: 'lineUserId', thHeader: 'LINE_User_ID' },
];

const HEADER_ALIASES: Record<keyof ParsedStaffCsvInput, string[]> = {
  displayName: [
    'ชื่อ-นามสกุล',
    'ชื่อนามสกุล',
    'ชื่อสกุล',
    'ชื่อ-สกุล',
    'ชื่อ',
    'บุคลากร',
    'displayname',
    'fullname',
    'name',
    'staffname',
  ],
  position: ['ตำแหน่ง', 'position', 'title', 'jobtitle'],
  departmentGroup: [
    'สายงาน',
    'กลุ่มงาน',
    'กลุ่มงาน/สายงาน',
    'departmentgroup',
    'department',
    'group',
  ],
  employmentType: [
    'ประเภทบุคลากร',
    'ประเภทการจ้าง',
    'ประเภท',
    'employmenttype',
    'employment',
  ],
  role: ['บทบาท', 'สิทธิ์', 'สิทธิ', 'สิทธิการใช้งาน', 'role', 'rbac'],
  username: [
    'ชื่อผู้ใช้งาน(username)',
    'ชื่อผู้ใช้งาน',
    'ชื่อผู้ใช้',
    'username',
    'user',
    'userid',
    'login',
  ],
  password: [
    'รหัสผ่านเริ่มต้น',
    'รหัสผ่าน',
    'password',
    'pass',
    'initialpassword',
  ],
  serviceTenureYears: [
    'อายุราชการ(ปี)',
    'อายุราชการ',
    'อายุงาน',
    'servicetenureyears',
    'tenure',
    'years',
  ],
  annualQuota: [
    'สิทธิพักผ่อนปีนี้',
    'สิทธิลาพักผ่อนประจำปี',
    'สิทธิลาพักผ่อน',
    'วันลาพักผ่อนประจำปี',
    'annualquota',
  ],
  annualCarryOver: [
    'พักผ่อนสะสม',
    'ลาพักผ่อนสะสม',
    'สะสมยกมา',
    'annualcarryover',
    'carryover',
  ],
  annualUsed: ['พักผ่อนใช้ไป', 'ใช้ไป(พักผ่อน)', 'annualused'],
  sickQuota: ['สิทธิลาป่วย', 'sickquota'],
  sickUsed: ['ลาป่วยใช้ไป', 'ใช้ไป(ลาป่วย)', 'sickused'],
  personalQuota: ['สิทธิลากิจ', 'personalquota'],
  personalUsed: ['ลากิจใช้ไป', 'ใช้ไป(ลากิจ)', 'personalused'],
  email: ['อีเมล', 'email', 'mail'],
  phone: ['เบอร์โทรศัพท์', 'เบอร์โทร', 'โทรศัพท์', 'phone', 'tel', 'mobile'],
  lineUserId: ['line_user_id', 'lineuserid', 'lineid', 'line'],
};

function normalizeHeaderToken(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function normalizeTextLookup(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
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

export function exportStaffCsvTemplate(): void {
  const headers = STAFF_CSV_COLUMNS.map((c) => csvCell(c.thHeader)).join(',');
  const sampleRows: Array<Array<string | number>> = [
    [
      'นพ.กิตติพงศ์ วัฒนากุล',
      'นายแพทย์ชำนาญการพิเศษ (วิสัญญีแพทย์)',
      'วิสัญญีแพทย์',
      'ข้าราชการ',
      'หัวหน้างาน',
      'kittipong.w',
      'Surin@1234',
      14,
      10,
      20,
      0,
      60,
      0,
      45,
      0,
      'kittipong@surinhospital.go.th',
      '081-234-5678',
      '',
    ],
    [
      'พว.ณิชาภา วงศ์สุรินทร์',
      'พยาบาลวิชาชีพชำนาญการ (วิสัญญี)',
      'พยาบาลวิสัญญี',
      'ข้าราชการ',
      'เจ้าหน้าที่',
      'nichapa.w',
      'Surin@1234',
      8,
      10,
      12,
      2,
      60,
      1,
      45,
      0,
      'nichapa@surinhospital.go.th',
      '089-765-4321',
      '',
    ],
    [
      'นายสมชาย สุขใจ',
      'พนักงานช่วยเหลือคนไข้ (ห้องผ่าตัด)',
      'เจ้าหน้าที่สนับสนุนบริการ',
      'พนักงานกระทรวงสาธารณสุข (พกส.)',
      'เจ้าหน้าที่',
      '',
      '',
      3,
      10,
      5,
      0,
      45,
      0,
      15,
      0,
      '',
      '086-111-2233',
      '',
    ],
  ];

  const lines = [headers, ...sampleRows.map((row) => row.map(csvCell).join(','))];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`ตัวอย่างไฟล์นำเข้า_รายชื่อสมาชิก_วิสัญญี_รพสุรินทร์_${today}.csv`, lines);
}

export function exportCurrentStaffCsv(
  users: UserProfile[],
  contactsByUid?: Record<string, UserPrivateContact | undefined>,
  orgOptions?: DepartmentOrgOptionsConfig
): void {
  const headers = STAFF_CSV_COLUMNS.map((c) => csvCell(c.thHeader)).join(',');
  const lines = [
    headers,
    ...users.map((u) => {
      const contact = contactsByUid?.[u.uid];
      return [
        u.displayName,
        u.position,
        resolveDepartmentGroupLabel(u.departmentGroup, orgOptions),
        resolveEmploymentTypeLabel(u.employmentType, orgOptions),
        ROLE_LABELS[u.role] || u.role,
        u.username || '',
        '',
        u.serviceTenureYears ?? 0,
        u.annualQuota ?? 10,
        u.annualCarryOver ?? 0,
        u.annualUsed ?? 0,
        u.sickQuota ?? 60,
        u.sickUsed ?? 0,
        u.personalQuota ?? 45,
        u.personalUsed ?? 0,
        contact?.email || '',
        contact?.phone || '',
        contact?.lineUserId || '',
      ]
        .map(csvCell)
        .join(',');
    }),
  ];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`รายชื่อสมาชิก_วิสัญญี_รพสุรินทร์_${today}.csv`, lines);
}

export async function decodeCsvFileBuffer(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  const utf8Text = utf8Decoder.decode(buffer);
  if (!utf8Text.includes('\uFFFD')) {
    return utf8Text;
  }
  try {
    const tisDecoder = new TextDecoder('windows-874', { fatal: false });
    return tisDecoder.decode(buffer);
  } catch {
    return utf8Text;
  }
}

function detectDelimiter(text: string): ',' | ';' | '\t' {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] || '';
  let inQuotes = false;
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semis += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (tabs > commas && tabs >= semis) return '\t';
  if (semis > commas) return ';';
  return ',';
}

export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function resolveDepartmentGroup(
  raw: string,
  orgOptions?: DepartmentOrgOptionsConfig
): DepartmentGroup | null {
  const v = normalizeTextLookup(raw);
  if (!v) return null;
  if (orgOptions?.departmentGroups?.length) {
    const exactMatch = orgOptions.departmentGroups.find(
      (g) => normalizeTextLookup(g.id) === v || normalizeTextLookup(g.label) === v
    );
    if (exactMatch) return exactMatch.id;
  }
  if (
    v === 'anesthesiologist' ||
    v.includes('วิสัญญีแพทย์') ||
    v === 'แพทย์' ||
    v === 'doctor'
  ) {
    return 'anesthesiologist';
  }
  if (
    v === 'nurse_anesthetist' ||
    v.includes('พยาบาลวิสัญญี') ||
    v.includes('พยาบาล') ||
    v === 'nurse'
  ) {
    return 'nurse_anesthetist';
  }
  if (
    v === 'support_staff' ||
    v.includes('สนับสนุน') ||
    v.includes('ช่วยเหลือ') ||
    v.includes('support')
  ) {
    return 'support_staff';
  }
  return null;
}

function resolveEmploymentType(
  raw: string,
  orgOptions?: DepartmentOrgOptionsConfig
): EmploymentType | null {
  const v = normalizeTextLookup(raw);
  if (!v) return null;
  if (orgOptions?.employmentTypes?.length) {
    const exactMatch = orgOptions.employmentTypes.find(
      (e) => normalizeTextLookup(e.id) === v || normalizeTextLookup(e.label) === v
    );
    if (exactMatch) return exactMatch.id;
  }
  if (v === 'civil_servant' || v.includes('ข้าราชการ')) {
    return 'civil_servant';
  }
  if (v === 'government_employee' || v.includes('พนักงานราชการ')) {
    return 'government_employee';
  }
  if (
    v === 'ministry_staff' ||
    v.includes('พนักงานกระทรวง') ||
    v.includes('พกส')
  ) {
    return 'ministry_staff';
  }
  return null;
}

function resolveRole(raw: string): UserRole | null {
  const v = normalizeTextLookup(raw);
  if (!v) return null;
  if (v === 'staff' || v === 'เจ้าหน้าที่') return 'staff';
  if (v === 'supervisor' || v.includes('หัวหน้า')) return 'supervisor';
  if (v === 'hr' || v.includes('ฝ่ายบุคคล') || v.includes('บุคคล')) return 'hr';
  if (v === 'admin' || v.includes('ผู้ดูแล') || v.includes('แอดมิน')) return 'admin';
  return null;
}

function parseBoundedNumber(
  raw: string,
  fallback: number,
  min: number,
  max: number
): { value: number; valid: boolean; provided: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: fallback, valid: true, provided: false };
  }
  const num = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(num)) {
    return { value: fallback, valid: false, provided: true };
  }
  const rounded = Math.round(num * 10) / 10;
  return {
    value: Math.max(min, Math.min(max, rounded)),
    valid: true,
    provided: true,
  };
}

export function parseAndValidateStaffCsv(params: {
  csvText: string;
  existingUsers: UserProfile[];
  actorCanAssignAdmin: boolean;
  orgOptions?: DepartmentOrgOptionsConfig;
}): ParsedStaffCsvResult {
  const matrix = parseCsvMatrix(params.csvText);
  if (matrix.length === 0) {
    return {
      headersDetected: [],
      hasRequiredNameColumn: false,
      rows: [],
      summary: { total: 0, readyCreate: 0, existingMatch: 0, errors: 0 },
    };
  }

  const rawHeaders = matrix[0];
  const colIndexByField = new Map<keyof ParsedStaffCsvInput, number>();

  rawHeaders.forEach((headerCell, idx) => {
    const token = normalizeHeaderToken(headerCell);
    if (!token) return;
    for (const field of Object.keys(HEADER_ALIASES) as Array<keyof ParsedStaffCsvInput>) {
      if (colIndexByField.has(field)) continue;
      if (HEADER_ALIASES[field].some((alias) => normalizeHeaderToken(alias) === token)) {
        colIndexByField.set(field, idx);
        break;
      }
    }
  });

  const hasRequiredNameColumn = colIndexByField.has('displayName');
  const existingByUsername = new Map<string, UserProfile>();
  const existingByName = new Map<string, UserProfile>();
  params.existingUsers.forEach((u) => {
    if (u.username) {
      existingByUsername.set(u.username.trim().toLowerCase(), u);
    }
    if (u.displayName) {
      existingByName.set(normalizeTextLookup(u.displayName), u);
    }
  });

  const seenUsernamesInCsv = new Set<string>();
  const dataRows = matrix.slice(1).slice(0, 200);
  const parsedRows: ParsedStaffCsvRow[] = [];

  dataRows.forEach((cells, offset) => {
    const rowNumber = offset + 2;
    const getCell = (key: keyof ParsedStaffCsvInput): string => {
      const idx = colIndexByField.get(key);
      if (idx === undefined) return '';
      return (cells[idx] ?? '').trim();
    };

    const messages: string[] = [];
    const displayName = getCell('displayName').slice(0, SCHEMA_LIMITS.NAME_MAX);
    const rawPosition = getCell('position').slice(0, SCHEMA_LIMITS.POSITION_MAX);
    const rawDept = getCell('departmentGroup');
    const rawEmp = getCell('employmentType');
    const rawRole = getCell('role');
    const rawUsername = getCell('username').toLowerCase().replace(/^@/, '');
    const password = getCell('password');

    const deptParsed = rawDept ? resolveDepartmentGroup(rawDept, params.orgOptions) : null;
    if (rawDept && !deptParsed) {
      const deptChoices = (
        params.orgOptions?.departmentGroups?.map((g) => g.label) ||
        Object.values(DEPARTMENT_GROUP_LABELS)
      ).join(' / ');
      messages.push(`ไม่รู้จักสายงาน "${rawDept}" (ใช้ ${deptChoices})`);
    }

    const empParsed = rawEmp ? resolveEmploymentType(rawEmp, params.orgOptions) : null;
    if (rawEmp && !empParsed) {
      const empChoices = (
        params.orgOptions?.employmentTypes?.map((e) => e.label) ||
        Object.values(EMPLOYMENT_TYPE_LABELS)
      ).join(' / ');
      messages.push(`ไม่รู้จักประเภทบุคลากร "${rawEmp}" (ใช้ ${empChoices})`);
    }

    const roleParsed = rawRole ? resolveRole(rawRole) : null;
    if (rawRole && !roleParsed) {
      messages.push(`ไม่รู้จักบทบาท "${rawRole}" (ใช้ เจ้าหน้าที่ / หัวหน้างาน / ฝ่ายบุคคล / ผู้ดูแลระบบ)`);
    }

    const finalRole: UserRole = roleParsed || 'staff';
    if (finalRole === 'admin' && !params.actorCanAssignAdmin) {
      messages.push('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถกำหนดบทบาท admin ใน CSV ได้');
    }

    const matchedUser =
      (rawUsername && existingByUsername.get(rawUsername)) ||
      (displayName && existingByName.get(normalizeTextLookup(displayName))) ||
      null;

    const resolvedEmpType: EmploymentType = empParsed || matchedUser?.employmentType || 'civil_servant';
    const tenure = parseBoundedNumber(getCell('serviceTenureYears'), 1, 0, 50);
    const empQuotaDefaults = getDefaultLeaveQuotasForEmployment(resolvedEmpType, tenure.value);

    const annualQuota = parseBoundedNumber(getCell('annualQuota'), empQuotaDefaults.annualQuota, 0, 60);
    const annualCarryOver = parseBoundedNumber(getCell('annualCarryOver'), 0, 0, 60);
    const annualUsed = parseBoundedNumber(getCell('annualUsed'), 0, 0, 120);
    const sickQuota = parseBoundedNumber(getCell('sickQuota'), empQuotaDefaults.sickQuota, 0, 120);
    const sickUsed = parseBoundedNumber(getCell('sickUsed'), 0, 0, 120);
    const personalQuota = parseBoundedNumber(
      getCell('personalQuota'),
      empQuotaDefaults.personalQuota,
      0,
      60
    );
    const personalUsed = parseBoundedNumber(getCell('personalUsed'), 0, 0, 60);

    if (
      !tenure.valid ||
      !annualQuota.valid ||
      !annualCarryOver.valid ||
      !annualUsed.valid ||
      !sickQuota.valid ||
      !sickUsed.valid ||
      !personalQuota.valid ||
      !personalUsed.valid
    ) {
      messages.push('พบค่าจำนวนวันลาหรืออายุราชการที่ไม่ใช่ตัวเลข');
    }

    const email = getCell('email').slice(0, SCHEMA_LIMITS.EMAIL_MAX);
    const phone = getCell('phone').slice(0, SCHEMA_LIMITS.PHONE_MAX);
    const lineUserId = getCell('lineUserId').slice(0, SCHEMA_LIMITS.LINE_ID_MAX);

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      messages.push(`รูปแบบอีเมล "${email}" ไม่ถูกต้อง`);
    }

    if (!displayName) {
      messages.push('กรุณาระบุชื่อ-นามสกุล');
    }

    if (rawUsername) {
      if (
        rawUsername.length < SCHEMA_LIMITS.USERNAME_MIN ||
        rawUsername.length > SCHEMA_LIMITS.USERNAME_MAX ||
        !SCHEMA_LIMITS.USERNAME_PATTERN.test(rawUsername)
      ) {
        messages.push(
          `Username "${rawUsername}" ต้องยาว ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร (a-z, 0-9, ., _, -)`
        );
      } else if (seenUsernamesInCsv.has(rawUsername)) {
        messages.push(`Username "${rawUsername}" ซ้ำกันภายในไฟล์ CSV`);
      }
      seenUsernamesInCsv.add(rawUsername);

      if (!matchedUser && password.length < 6) {
        messages.push('ระบุ Username แล้วต้องกำหนดรหัสผ่านเริ่มต้นอย่างน้อย 6 ตัวอักษร');
      }
    } else if (password && !matchedUser) {
      messages.push('ระบุรหัสผ่านแล้วต้องกำหนด Username ด้วย (หรือเว้นว่างทั้งคู่)');
    }

    let status: StaffCsvRowStatus = 'ready_create';
    if (!hasRequiredNameColumn || messages.length > 0) {
      status = 'error';
    } else if (matchedUser) {
      status = 'existing_match';
      messages.push(`พบข้อมูลเดิมในระบบ (${matchedUser.displayName})`);
    } else {
      messages.push(
        rawUsername
          ? 'พร้อมสร้างบัญชีและสิทธิ์เข้าสู่ระบบ'
          : 'พร้อมสร้างทะเบียนบุคลากร'
      );
    }

    parsedRows.push({
      rowNumber,
      data: {
        displayName,
        position: rawPosition || matchedUser?.position || 'เจ้าหน้าที่วิสัญญี',
        departmentGroup: deptParsed || matchedUser?.departmentGroup || 'nurse_anesthetist',
        employmentType: empParsed || matchedUser?.employmentType || 'civil_servant',
        role: finalRole,
        username: rawUsername,
        password,
        serviceTenureYears: Math.round(tenure.value),
        annualQuota: annualQuota.value,
        annualCarryOver: annualCarryOver.value,
        annualUsed: annualUsed.value,
        sickQuota: sickQuota.value,
        sickUsed: sickUsed.value,
        personalQuota: personalQuota.value,
        personalUsed: personalUsed.value,
        email,
        phone,
        lineUserId,
      },
      providedFields: {
        position: Boolean(rawPosition),
        departmentGroup: Boolean(deptParsed),
        employmentType: Boolean(empParsed),
        role: Boolean(roleParsed),
        serviceTenureYears: tenure.provided,
        annualQuota: annualQuota.provided,
        annualCarryOver: annualCarryOver.provided,
        annualUsed: annualUsed.provided,
        sickQuota: sickQuota.provided,
        sickUsed: sickUsed.provided,
        personalQuota: personalQuota.provided,
        personalUsed: personalUsed.provided,
        email: Boolean(email),
        phone: Boolean(phone),
        lineUserId: Boolean(lineUserId),
      },
      matchedUser,
      status,
      messages,
    });
  });

  return {
    headersDetected: rawHeaders,
    hasRequiredNameColumn,
    rows: parsedRows,
    summary: {
      total: parsedRows.length,
      readyCreate: parsedRows.filter((r) => r.status === 'ready_create').length,
      existingMatch: parsedRows.filter((r) => r.status === 'existing_match').length,
      errors: parsedRows.filter((r) => r.status === 'error').length,
    },
  };
}

export function exportStaffCsvImportReport(
  results: Array<{
    rowNumber: number;
    displayName: string;
    username: string;
    outcome: 'created' | 'updated' | 'skipped' | 'failed';
    detail: string;
  }>
): void {
  const headers = ['แถวที่', 'ชื่อ-นามสกุล', 'Username', 'ผลลัพธ์', 'รายละเอียด']
    .map(csvCell)
    .join(',');
  const outcomeTh: Record<string, string> = {
    created: 'สร้างใหม่สำเร็จ',
    updated: 'อัปเดตสำเร็จ',
    skipped: 'ข้ามรายการ',
    failed: 'ไม่สำเร็จ',
  };
  const lines = [
    headers,
    ...results.map((r) =>
      [r.rowNumber, r.displayName, r.username || '-', outcomeTh[r.outcome] || r.outcome, r.detail]
        .map(csvCell)
        .join(',')
    ),
  ];
  const today = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`ผลการนำเข้าสมาชิก_CSV_${today}.csv`, lines);
}
