import type { HolidayItem } from '../types/anesthesiology';

export const DEFAULT_THAI_HOLIDAYS: HolidayItem[] = [
  // 2026 (พ.ศ. 2569)
  { date: '2026-01-01', name: 'วันขึ้นปีใหม่' },
  { date: '2026-01-02', name: 'วันหยุดพิเศษเทศกาลปีใหม่' },
  { date: '2026-03-03', name: 'วันมาฆบูชา' },
  { date: '2026-04-06', name: 'วันพระบาทสมเด็จพระพุทธยอดฟ้าจุฬาโลกมหาราช และวันที่ระลึกมหาจักรีบรมราชวงศ์' },
  { date: '2026-04-13', name: 'วันสงกรานต์' },
  { date: '2026-04-14', name: 'วันสงกรานต์' },
  { date: '2026-04-15', name: 'วันสงกรานต์' },
  { date: '2026-05-04', name: 'วันฉัตรมงคล' },
  { date: '2026-05-11', name: 'วันพืชมงคล' },
  { date: '2026-05-31', name: 'วันวิสาขบูชา' },
  { date: '2026-06-01', name: 'วันหยุดชดเชยวันวิสาขบูชา' },
  { date: '2026-06-03', name: 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี' },
  { date: '2026-07-28', name: 'วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว' },
  { date: '2026-07-29', name: 'วันอาสาฬหบูชา' },
  { date: '2026-07-30', name: 'วันเข้าพรรษา' },
  { date: '2026-08-12', name: 'วันเฉลิมพระชนมพรรษาสมเด็จพระบรมราชชนนีพันปีหลวง และวันแม่แห่งชาติ' },
  { date: '2026-10-13', name: 'วันนวมินทรมหาราช' },
  { date: '2026-10-23', name: 'วันปิยมหาราช' },
  { date: '2026-12-05', name: 'วันคล้ายวันพระบรมราชสมภพ ร.9 วันชาติ และวันพ่อแห่งชาติ' },
  { date: '2026-12-07', name: 'วันหยุดชดเชยวันพ่อแห่งชาติ' },
  { date: '2026-12-10', name: 'วันรัฐธรรมนูญ' },
  { date: '2026-12-31', name: 'วันสิ้นปี' },
  // 2027 (พ.ศ. 2570)
  { date: '2027-01-01', name: 'วันขึ้นปีใหม่' },
  { date: '2027-02-21', name: 'วันมาฆบูชา' },
  { date: '2027-02-22', name: 'วันหยุดชดเชยวันมาฆบูชา' },
  { date: '2027-04-06', name: 'วันจักรี' },
  { date: '2027-04-13', name: 'วันสงกรานต์' },
  { date: '2027-04-14', name: 'วันสงกรานต์' },
  { date: '2027-04-15', name: 'วันสงกรานต์' },
  { date: '2027-05-04', name: 'วันฉัตรมงคล' },
  { date: '2027-05-20', name: 'วันวิสาขบูชา' },
  { date: '2027-06-03', name: 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี' },
  { date: '2027-07-19', name: 'วันอาสาฬหบูชา' },
  { date: '2027-07-20', name: 'วันเข้าพรรษา' },
  { date: '2027-07-28', name: 'วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว' },
  { date: '2027-08-12', name: 'วันแม่แห่งชาติ' },
  { date: '2027-10-13', name: 'วันนวมินทรมหาราช' },
  { date: '2027-10-23', name: 'วันปิยมหาราช' },
  { date: '2027-10-25', name: 'วันหยุดชดเชยวันปิยมหาราช' },
  { date: '2027-12-05', name: 'วันพ่อแห่งชาติ' },
  { date: '2027-12-06', name: 'วันหยุดชดเชยวันพ่อแห่งชาติ' },
  { date: '2027-12-10', name: 'วันรัฐธรรมนูญ' },
  { date: '2027-12-31', name: 'วันสิ้นปี' },
];

export interface WorkingDaysBreakdown {
  workingDays: number;
  calendarDays: number;
  weekendDays: number;
  matchedHolidays: HolidayItem[];
}

export function calculateWorkingDaysForDates(
  dates: string[],
  holidays: HolidayItem[],
  includeWeekendsAndHolidays = false
): WorkingDaysBreakdown {
  const validDates = Array.from(
    new Set(dates.filter((d) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)))
  ).sort();
  if (validDates.length === 0) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, matchedHolidays: [] };
  }

  const holidayMap = new Map<string, HolidayItem>();
  holidays.forEach((h) => holidayMap.set(h.date, h));

  let workingDays = 0;
  let calendarDays = 0;
  let weekendDays = 0;
  const matchedHolidays: HolidayItem[] = [];

  for (const iso of validDates) {
    const cur = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(cur.getTime())) continue;
    calendarDays += 1;
    const dayOfWeek = cur.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const holiday = holidayMap.get(iso);

    if (isWeekend) {
      weekendDays += 1;
    } else if (holiday) {
      matchedHolidays.push(holiday);
    }

    if (includeWeekendsAndHolidays || (!isWeekend && !holiday)) {
      workingDays += 1;
    }
  }

  return { workingDays, calendarDays, weekendDays, matchedHolidays };
}

export function calculateWorkingDaysWithHolidays(
  startDate: string,
  endDate: string,
  holidays: HolidayItem[],
  includeWeekendsAndHolidays = false
): WorkingDaysBreakdown {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(startDate) || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(endDate)) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, matchedHolidays: [] };
  }
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, matchedHolidays: [] };
  }

  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= end && dates.length < 180) {
    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
    cur.setDate(cur.getDate() + 1);
  }

  return calculateWorkingDaysForDates(dates, holidays, includeWeekendsAndHolidays);
}
