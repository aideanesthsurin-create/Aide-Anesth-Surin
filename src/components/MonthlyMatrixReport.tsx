import { useMemo, useState } from 'react';
import { CalendarDays, Download, Printer, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { DEFAULT_THAI_HOLIDAYS } from '../data/thaiHolidays';
import {
  DAY_PORTION_LABELS,
  DEPARTMENT_GROUP_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  type DepartmentGroup,
  type HolidayItem,
  type LeaveRequest,
  type LeaveType,
  type UserProfile,
} from '../types/anesthesiology';

interface MonthlyMatrixReportProps {
  allUsers: UserProfile[];
  allRequests: LeaveRequest[];
  customHolidays: HolidayItem[];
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

const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const LEAVE_SHORT_CODES: Record<
  LeaveType,
  { code: string; cellClass: string; label: string }
> = {
  annual: {
    code: 'พ',
    cellClass: 'bg-violet-100 text-violet-950 font-bold',
    label: 'พ = ลาพักผ่อน',
  },
  sick: {
    code: 'ป',
    cellClass: 'bg-rose-100 text-rose-950 font-bold',
    label: 'ป = ลาป่วย',
  },
  personal: {
    code: 'ก',
    cellClass: 'bg-amber-100 text-amber-950 font-bold',
    label: 'ก = ลากิจ',
  },
  maternity: {
    code: 'ค',
    cellClass: 'bg-purple-100 text-purple-950 font-bold',
    label: 'ค = ลาคลอด',
  },
  training: {
    code: 'อ',
    cellClass: 'bg-sky-100 text-sky-950 font-bold',
    label: 'อ = อบรม/ศึกษา',
  },
  ordination: {
    code: 'บ',
    cellClass: 'bg-orange-100 text-orange-950 font-bold',
    label: 'บ = อุปสมบท',
  },
};

export function MonthlyMatrixReport({
  allUsers,
  allRequests,
  customHolidays,
}: MonthlyMatrixReportProps) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth()); // 0..11
  const [groupFilter, setGroupFilter] = useState<'all' | DepartmentGroup>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [includePending, setIncludePending] = useState<boolean>(true);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    DEFAULT_THAI_HOLIDAYS.forEach((h) => map.set(h.date, h.name));
    customHolidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [customHolidays]);

  const monthDays = useMemo(() => {
    const daysCount = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const mm = String(selectedMonth + 1).padStart(2, '0');
    return Array.from({ length: daysCount }, (_, i) => {
      const day = i + 1;
      const dd = String(day).padStart(2, '0');
      const iso = `${selectedYear}-${mm}-${dd}`;
      const dObj = new Date(selectedYear, selectedMonth, day);
      const weekdayIdx = dObj.getDay();
      const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;
      const holidayName = holidayMap.get(iso);
      return {
        day,
        iso,
        weekdayLabel: THAI_WEEKDAYS[weekdayIdx],
        isWeekend,
        holidayName,
      };
    });
  }, [selectedYear, selectedMonth, holidayMap]);

  const filteredStaff = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allUsers
      .filter((u) => {
        if (groupFilter !== 'all' && u.departmentGroup !== groupFilter) return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.position.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
  }, [allUsers, groupFilter, searchTerm]);

  const staffRows = useMemo(() => {
    const validStatuses = includePending ? ['approved', 'pending'] : ['approved'];

    return filteredStaff.map((staff) => {
      const userLeaves = allRequests.filter(
        (r) => r.applicantUid === staff.uid && validStatuses.includes(r.status)
      );

      const typeCountsMonth: Record<LeaveType, number> = {
        annual: 0,
        sick: 0,
        personal: 0,
        maternity: 0,
        training: 0,
        ordination: 0,
      };

      const dayCells = monthDays.map((md) => {
        const matched = userLeaves.find(
          (lv) => lv.startDate <= md.iso && lv.endDate >= md.iso
        );
        if (matched) {
          const isHalf =
            matched.startDate === matched.endDate &&
            (matched.dayPortion === 'morning' ||
              matched.dayPortion === 'afternoon' ||
              matched.totalDays === 0.5);
          typeCountsMonth[matched.leaveType] += isHalf ? 0.5 : 1;
        }
        return matched || null;
      });

      const monthTotal = Object.values(typeCountsMonth).reduce((s, n) => s + n, 0);

      const annualAllowed = (staff.annualQuota || 0) + (staff.annualCarryOver || 0);
      const remAnnual = Math.max(0, annualAllowed - (staff.annualUsed || 0));
      const remSick = Math.max(0, (staff.sickQuota || 0) - (staff.sickUsed || 0));
      const remPersonal = Math.max(0, (staff.personalQuota || 0) - (staff.personalUsed || 0));
      const totalUsedAllTypes =
        (staff.annualUsed || 0) + (staff.sickUsed || 0) + (staff.personalUsed || 0);
      const totalRemainingAllTypes = remAnnual + remSick + remPersonal;

      return {
        staff,
        dayCells,
        typeCountsMonth,
        monthTotal,
        totalUsedAllTypes,
        remAnnual,
        remSick,
        remPersonal,
        totalRemainingAllTypes,
      };
    });
  }, [filteredStaff, allRequests, monthDays, includePending]);

  const dailyTotals = useMemo(() => {
    return monthDays.map((_, idx) =>
      staffRows.reduce((acc, row) => (row.dayCells[idx] ? acc + 1 : acc), 0)
    );
  }, [monthDays, staffRows]);

  function handleExportExcelCsv() {
    const monthTitle = `${THAI_MONTHS[selectedMonth]}_${selectedYear + 543}`;
    const headers = [
      'ลำดับ',
      'ชื่อ-นามสกุล',
      'ตำแหน่ง',
      'สายงาน',
      ...monthDays.map((d) => `${d.day}`),
      'พักผ่อน (เดือนนี้)',
      'ป่วย (เดือนนี้)',
      'กิจ (เดือนนี้)',
      'คลอด (เดือนนี้)',
      'อบรม/ศึกษา (เดือนนี้)',
      'อุปสมบท (เดือนนี้)',
      'รวมวันลาเดือนนี้',
      'ลาพักผ่อนใช้ไปทั้งปี',
      'ลาป่วยใช้ไปทั้งปี',
      'ลากิจใช้ไปทั้งปี',
      'รวมวันลาใช้ไปทั้งหมด',
      'พักผ่อนคงเหลือ',
      'ลาป่วยคงเหลือ',
      'ลากิจคงเหลือ',
      'รวมวันลาคงเหลือทั้งหมด',
    ];

    const rows = staffRows.map((row, idx) => [
      idx + 1,
      row.staff.displayName,
      row.staff.position,
      DEPARTMENT_GROUP_LABELS[row.staff.departmentGroup],
      ...row.dayCells.map((lv) => {
        if (!lv) return '';
        const isHalf =
          lv.startDate === lv.endDate &&
          (lv.dayPortion === 'morning' || lv.dayPortion === 'afternoon' || lv.totalDays === 0.5);
        return `${LEAVE_SHORT_CODES[lv.leaveType].code}${isHalf ? '(0.5)' : ''}${lv.status === 'pending' ? '(รอ)' : ''}`;
      }),
      row.typeCountsMonth.annual,
      row.typeCountsMonth.sick,
      row.typeCountsMonth.personal,
      row.typeCountsMonth.maternity,
      row.typeCountsMonth.training,
      row.typeCountsMonth.ordination,
      row.monthTotal,
      row.staff.annualUsed || 0,
      row.staff.sickUsed || 0,
      row.staff.personalUsed || 0,
      row.totalUsedAllTypes,
      row.remAnnual,
      row.remSick,
      row.remPersonal,
      row.totalRemainingAllTypes,
    ]);

    const footerRow = [
      '',
      'รวมจำนวนผู้ลาในแต่ละวัน (คน)',
      '',
      '',
      ...dailyTotals,
      staffRows.reduce((s, r) => s + r.typeCountsMonth.annual, 0),
      staffRows.reduce((s, r) => s + r.typeCountsMonth.sick, 0),
      staffRows.reduce((s, r) => s + r.typeCountsMonth.personal, 0),
      staffRows.reduce((s, r) => s + r.typeCountsMonth.maternity, 0),
      staffRows.reduce((s, r) => s + r.typeCountsMonth.training, 0),
      staffRows.reduce((s, r) => s + r.typeCountsMonth.ordination, 0),
      staffRows.reduce((s, r) => s + r.monthTotal, 0),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ];

    const csvLines = [headers, ...rows, footerRow]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `รายงานตารางวันลาประจำเดือน_${monthTitle}_วิสัญญี_รพสุรินทร์.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 print-sheet">
      {/* Screen Header & Action Buttons */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-violet-900" />
            รายงานตารางวันลารายเดือนแบบเมทริกซ์ ({THAI_MONTHS[selectedMonth]} พ.ศ. {selectedYear + 543})
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            แสดงรายชื่อเจ้าหน้าที่ทางซ้าย เรียงวันที่ 1–{monthDays.length} จากซ้ายไปขวา พร้อมสรุปยอดลาแยกประเภทและยอดคงเหลือ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleExportExcelCsv}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            ส่งออกรายงาน Excel (.csv)
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ / บันทึก PDF (A4 แนวนอน)
          </motion.button>
        </div>
      </div>

      {/* Filters Row (Hidden on Print) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center no-print">
        <div className="lg:col-span-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
            aria-label="เลือกเดือน"
          >
            {THAI_MONTHS.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-mono-nums"
            aria-label="เลือกปี พ.ศ."
          >
            {[2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                พ.ศ. {y + 543} ({y})
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-3">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'all' | DepartmentGroup)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
            aria-label="กรองตามสายงาน"
          >
            <option value="all">ทุกสายงาน ({allUsers.length} คน)</option>
            <option value="anesthesiologist">วิสัญญีแพทย์</option>
            <option value="nurse_anesthetist">พยาบาลวิสัญญี</option>
            <option value="support_staff">เจ้าหน้าที่สนับสนุนบริการ</option>
          </select>
        </div>
        <div className="lg:col-span-3 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อเจ้าหน้าที่..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="w-4 h-4 accent-violet-900"
            />
            รวมรายการรอพิจารณา
          </label>
        </div>
      </div>

      {/* Print-Only Official Header */}
      <div className="print-only text-center space-y-1 pb-2 border-b border-slate-400">
        <p className="text-sm font-bold text-slate-900">
          กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · รายงานสรุปวันลาประจำเดือน {THAI_MONTHS[selectedMonth]} พ.ศ.{' '}
          {selectedYear + 543}
        </p>
        <p className="text-[10px] text-slate-600">
          สายงาน: {groupFilter === 'all' ? 'ทั้งหมด' : DEPARTMENT_GROUP_LABELS[groupFilter]} ·
          เกณฑ์จำกัดวันลาสูงสุด 3 คน/วัน · พิมพ์จากระบบสารสนเทศทรัพยากรบุคคลคลาวด์
        </p>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
        <span className="font-semibold text-slate-800">รหัสประเภทการลา:</span>
        {(Object.keys(LEAVE_SHORT_CODES) as LeaveType[]).map((lt) => (
          <span key={lt} className="inline-flex items-center gap-1.5">
            <span
              className={`inline-block w-5 text-center rounded ${LEAVE_SHORT_CODES[lt].cellClass}`}
            >
              {LEAVE_SHORT_CODES[lt].code}
            </span>
            <span>{LEAVE_TYPE_LABELS[lt]}</span>
          </span>
        ))}
        <span className="text-slate-500">· สัญลักษณ์ ½ = ลาครึ่งวัน (0.5 วัน)</span>
      </div>

      {/* Monthly Horizontal Matrix Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl print-matrix-wrap">
        <table className="w-full border-collapse text-[11px] text-slate-800 print-matrix-table">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-slate-700">
              <th className="sticky left-0 z-20 bg-slate-100 border-r border-slate-300 px-2 py-2 text-center w-8">
                #
              </th>
              <th className="sticky left-8 z-20 bg-slate-100 border-r border-slate-300 px-3 py-2 text-left min-w-[170px]">
                ชื่อ-นามสกุล / ตำแหน่ง
              </th>
              {monthDays.map((md) => (
                <th
                  key={md.iso}
                  title={md.holidayName || md.iso}
                  className={`border-r border-slate-200 px-1 py-1.5 text-center min-w-[26px] font-mono-nums ${
                    md.holidayName
                      ? 'bg-rose-50 text-rose-800'
                      : md.isWeekend
                      ? 'bg-slate-200/70 text-slate-600'
                      : ''
                  }`}
                >
                  <div className="leading-tight font-bold">{md.day}</div>
                  <div className="text-[9px] font-normal opacity-80">{md.weekdayLabel}</div>
                </th>
              ))}
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-violet-50/70" title="ลาพักผ่อนเดือนนี้">
                พ
              </th>
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-rose-50/70" title="ลาป่วยเดือนนี้">
                ป
              </th>
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-amber-50/70" title="ลากิจเดือนนี้">
                ก
              </th>
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-purple-50/70" title="ลาคลอดเดือนนี้">
                ค
              </th>
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-sky-50/70" title="อบรมเดือนนี้">
                อ
              </th>
              <th className="border-r border-slate-200 px-1.5 py-2 text-center bg-orange-50/70" title="อุปสมบทเดือนนี้">
                บ
              </th>
              <th className="border-r border-slate-300 px-2 py-2 text-center font-bold bg-slate-100 whitespace-nowrap">
                รวมเดือนนี้
              </th>
              <th className="border-r border-slate-200 px-2 py-2 text-center font-semibold bg-slate-100 whitespace-nowrap">
                ใช้ไปทั้งปี
              </th>
              <th className="border-r border-slate-200 px-2 py-2 text-center bg-emerald-50/60 whitespace-nowrap">
                พักผ่อนเหลือ
              </th>
              <th className="border-r border-slate-200 px-2 py-2 text-center bg-emerald-50/60 whitespace-nowrap">
                ป่วยเหลือ
              </th>
              <th className="border-r border-slate-200 px-2 py-2 text-center bg-emerald-50/60 whitespace-nowrap">
                กิจเหลือ
              </th>
              <th className="px-2 py-2 text-center font-bold bg-emerald-100/70 text-emerald-950 whitespace-nowrap">
                คงเหลือรวม
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {staffRows.length === 0 ? (
              <tr>
                <td
                  colSpan={monthDays.length + 14}
                  className="py-10 text-center text-xs text-slate-500"
                >
                  ไม่พบข้อมูลบุคลากรตามเงื่อนไขที่เลือก
                </td>
              </tr>
            ) : (
              staffRows.map((row, idx) => (
                <tr key={row.staff.uid} className="hover:bg-slate-50/80">
                  <td className="sticky left-0 z-10 bg-white border-r border-slate-200 px-2 py-2 text-center font-mono-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="sticky left-8 z-10 bg-white border-r border-slate-300 px-3 py-2 text-left">
                    <p className="font-semibold text-slate-900 truncate max-w-[165px]">
                      {row.staff.displayName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate max-w-[165px]">
                      {row.staff.position}
                    </p>
                  </td>
                  {monthDays.map((md, dayIdx) => {
                    const lv = row.dayCells[dayIdx];
                    const codeInfo = lv ? LEAVE_SHORT_CODES[lv.leaveType] : null;
                    const isHalf =
                      lv &&
                      lv.startDate === lv.endDate &&
                      (lv.dayPortion === 'morning' ||
                        lv.dayPortion === 'afternoon' ||
                        lv.totalDays === 0.5);
                    return (
                      <td
                        key={md.iso}
                        title={
                          lv
                            ? `${row.staff.displayName}: ${LEAVE_TYPE_LABELS[lv.leaveType]}${
                                lv.dayPortion && lv.dayPortion !== 'full'
                                  ? ` (${DAY_PORTION_LABELS[lv.dayPortion]})`
                                  : ''
                              } (${LEAVE_STATUS_LABELS[lv.status]}) - ${lv.reason}`
                            : md.holidayName || md.iso
                        }
                        className={`border-r border-slate-200 p-0.5 text-center font-mono-nums ${
                          md.holidayName
                            ? 'bg-rose-50/40'
                            : md.isWeekend
                            ? 'bg-slate-100/60'
                            : ''
                        }`}
                      >
                        {codeInfo && lv && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] px-0.5 h-5 rounded text-[10px] ${
                              codeInfo.cellClass
                            } ${lv.status === 'pending' ? 'opacity-70 ring-1 ring-dashed ring-slate-500' : ''}`}
                          >
                            {codeInfo.code}
                            {isHalf ? '½' : ''}
                          </span>
                        )}
                      </td>
                    );
                  })}

                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.annual || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.sick || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.personal || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.maternity || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.training || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-1.5 py-2 text-center font-mono-nums">
                    {row.typeCountsMonth.ordination || '-'}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-2 text-center font-mono-nums font-bold text-slate-900 bg-slate-50">
                    {row.monthTotal}
                  </td>
                  <td className="border-r border-slate-200 px-2 py-2 text-center font-mono-nums text-slate-700">
                    {row.totalUsedAllTypes}
                  </td>
                  <td className="border-r border-slate-200 px-2 py-2 text-center font-mono-nums font-semibold text-violet-900">
                    {row.remAnnual}
                  </td>
                  <td className="border-r border-slate-200 px-2 py-2 text-center font-mono-nums text-slate-700">
                    {row.remSick}
                  </td>
                  <td className="border-r border-slate-200 px-2 py-2 text-center font-mono-nums text-slate-700">
                    {row.remPersonal}
                  </td>
                  <td className="px-2 py-2 text-center font-mono-nums font-bold text-emerald-900 bg-emerald-50/50">
                    {row.totalRemainingAllTypes}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
              <td
                colSpan={2}
                className="sticky left-0 z-10 bg-slate-100 border-r border-slate-300 px-3 py-2 text-right"
              >
                รวมจำนวนผู้ลาต่อวัน (สูงสุด 3 คน/วัน)
              </td>
              {dailyTotals.map((total, idx) => (
                <td
                  key={monthDays[idx].iso}
                  className={`border-r border-slate-200 px-1 py-2 text-center font-mono-nums ${
                    total >= 3 ? 'bg-red-100 text-red-800' : total > 0 ? 'text-violet-900' : 'text-slate-400'
                  }`}
                >
                  {total}
                </td>
              ))}
              <td colSpan={6} className="border-r border-slate-200 px-2 py-2 text-center text-[10px] text-slate-500">
                รวมทั้งหมด
              </td>
              <td className="border-r border-slate-300 px-2 py-2 text-center font-mono-nums">
                {staffRows.reduce((s, r) => s + r.monthTotal, 0)}
              </td>
              <td colSpan={5} className="px-2 py-2 text-center text-[10px] text-slate-500">
                หน่วย: วัน
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Print-Only Signature Footer */}
      <div className="print-only pt-8 grid grid-cols-2 gap-12 text-xs text-slate-800">
        <div className="text-center space-y-6">
          <p>ลงชื่อ ............................................................ ผู้จัดทำรายงาน (ฝ่ายบุคคล)</p>
          <p>(............................................................)</p>
        </div>
        <div className="text-center space-y-6">
          <p>ลงชื่อ ............................................................ หัวหน้ากลุ่มงานวิสัญญีวิทยา</p>
          <p>(............................................................)</p>
        </div>
      </div>
    </section>
  );
}
