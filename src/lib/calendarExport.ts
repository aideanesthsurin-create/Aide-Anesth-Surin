import {
  formatRequestDateSummary,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  resolveDayEntries,
  SHIFT_TYPE_LABELS,
  type LeaveDayDetail,
  type LeaveRequest,
  type LeaveType,
  type ShiftAssignment,
  type ShiftType,
} from '../types/anesthesiology';

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function addDaysIso(isoDate: string, daysToAdd: number): string {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setDate(dt.getDate() + daysToAdd);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function getShiftDateTimeSpan(dateIso: string, shiftType: ShiftType): {
  dtStart: string;
  dtEnd: string;
} {
  const base = toCompactDate(dateIso);
  if (shiftType === 'morning') {
    return { dtStart: `${base}T080000`, dtEnd: `${base}T160000` };
  }
  if (shiftType === 'afternoon') {
    return { dtStart: `${base}T160000`, dtEnd: `${base}T235900` };
  }
  if (shiftType === 'night') {
    const next = toCompactDate(addDaysIso(dateIso, 1));
    return { dtStart: `${base}T000000`, dtEnd: `${base}T080000` || `${next}T080000` };
  }
  const next = toCompactDate(addDaysIso(dateIso, 1));
  return { dtStart: `${base}T080000`, dtEnd: `${next}T080000` };
}

function formatUtcStamp(): string {
  return new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function groupConsecutiveDayRuns(
  entries: LeaveDayDetail[]
): Array<{ start: string; end: string; leaveType: LeaveType; reason: string }> {
  if (entries.length === 0) return [];
  const runs: Array<{ start: string; end: string; leaveType: LeaveType; reason: string }> = [];
  let runStart = entries[0].date;
  let prevDate = entries[0].date;
  let prevType = entries[0].leaveType;
  let prevReason = entries[0].reason;

  for (let i = 1; i < entries.length; i += 1) {
    const cur = entries[i];
    const expectedNext = addDaysIso(prevDate, 1);
    if (cur.date === expectedNext && cur.leaveType === prevType && cur.reason === prevReason) {
      prevDate = cur.date;
    } else {
      runs.push({ start: runStart, end: prevDate, leaveType: prevType, reason: prevReason });
      runStart = cur.date;
      prevDate = cur.date;
      prevType = cur.leaveType;
      prevReason = cur.reason;
    }
  }
  runs.push({ start: runStart, end: prevDate, leaveType: prevType, reason: prevReason });
  return runs;
}

function buildLeaveEventLines(req: LeaveRequest, dtStamp: string): string[] {
  const entries = resolveDayEntries(req, 90);
  const runs =
    entries.length > 0
      ? groupConsecutiveDayRuns(entries)
      : [{ start: req.startDate, end: req.endDate, leaveType: req.leaveType, reason: req.reason }];

  const lines: string[] = [];
  runs.forEach((run, idx) => {
    const startCompact = toCompactDate(run.start);
    const exclusiveEndCompact = toCompactDate(addDaysIso(run.end, 1));
    const uidSuffix = runs.length > 1 ? `-${idx + 1}` : '';
    const summary = `${LEAVE_TYPE_LABELS[run.leaveType]} (${LEAVE_STATUS_LABELS[req.status]}) - ${req.applicantName}`;
    const description = [
      `ผู้ขอลา: ${req.applicantName} (${req.applicantPosition})`,
      `ประเภท: ${LEAVE_TYPE_LABELS[run.leaveType]} (รวมทั้งคำขอ ${req.totalDays} วัน)`,
      `วันที่ในคำขอ: ${formatRequestDateSummary(req, 10)}`,
      `เหตุผล: ${run.reason}`,
      req.substituteName ? `ผู้ปฏิบัติงานแทน: ${req.substituteName}` : '',
      `เลขที่อ้างอิง: ${req.requestId}`,
    ]
      .filter(Boolean)
      .join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:leave-${req.requestId}${uidSuffix}@anesth-surin.hospital`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${startCompact}`,
      `DTEND;VALUE=DATE:${exclusiveEndCompact}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText('กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์')}`,
      'END:VEVENT'
    );
  });
  return lines;
}

function buildShiftEventLines(shift: ShiftAssignment, dtStamp: string): string[] {
  const { dtStart, dtEnd } = getShiftDateTimeSpan(shift.date, shift.shiftType);
  const summary = `${SHIFT_TYPE_LABELS[shift.shiftType]} (${shift.location}) - ${shift.staffName}`;
  const description = [
    `ผู้ปฏิบัติงาน: ${shift.staffName}`,
    `เวร: ${SHIFT_TYPE_LABELS[shift.shiftType]}`,
    `จุดปฏิบัติงาน: ${shift.location}`,
    `รหัสตารางเวร: ${shift.shiftId}`,
  ].join('\n');

  return [
    'BEGIN:VEVENT',
    `UID:shift-${shift.shiftId}@anesth-surin.hospital`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(`${shift.location} · กลุ่มงานวิสัญญีวิทยา รพ.สุรินทร์`)}`,
    'END:VEVENT',
  ];
}

function triggerIcsDownload(filename: string, events: string[]): void {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Anesthesiology Surin Hospital//Leave and Shift Portal//TH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSingleLeaveIcs(req: LeaveRequest): void {
  const stamp = formatUtcStamp();
  const events = buildLeaveEventLines(req, stamp);
  triggerIcsDownload(`leave_${req.startDate}_${req.requestId.slice(-6)}.ics`, events);
}

export function downloadSingleShiftIcs(shift: ShiftAssignment): void {
  const stamp = formatUtcStamp();
  const events = buildShiftEventLines(shift, stamp);
  triggerIcsDownload(`shift_${shift.date}_${shift.shiftType}.ics`, events);
}

export function downloadPersonalScheduleIcs(
  requests: LeaveRequest[],
  shifts: ShiftAssignment[],
  staffName: string
): number {
  const stamp = formatUtcStamp();
  const activeLeaves = requests.filter(
    (r) => r.status === 'approved' || r.status === 'pending'
  );
  const events: string[] = [];
  activeLeaves.forEach((req) => {
    events.push(...buildLeaveEventLines(req, stamp));
  });
  shifts.forEach((s) => {
    events.push(...buildShiftEventLines(s, stamp));
  });
  if (events.length === 0) return 0;

  const safeSlug = staffName.trim().replace(/\s+/g, '_').slice(0, 24) || 'staff';
  const today = new Date().toISOString().slice(0, 10);
  triggerIcsDownload(`anesth_schedule_${safeSlug}_${today}.ics`, events);
  return activeLeaves.length + shifts.length;
}
