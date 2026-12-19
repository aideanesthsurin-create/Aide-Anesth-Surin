import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  Calendar,
  TrendingUp,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { computeQuotaUsageByType, DEFAULT_THAI_HOLIDAYS } from '../data/thaiHolidays';
import {
  DAILY_LEAVE_HARD_CAP,
  DEFAULT_ORG_OPTIONS_CONFIG,
  LEAVE_TYPE_LABELS,
  resolveActiveRequestDates,
  resolveDepartmentGroupLabel,
  type DailyLeaveCount,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type HolidayItem,
  type LeaveRequest,
  type LeaveType,
  type StaffingGuardrailConfig,
  type UserProfile,
} from '../types/anesthesiology';

interface ExecutiveAnalyticsTabProps {
  allUsers: UserProfile[];
  allRequests: LeaveRequest[];
  dailyLeaveCounts: DailyLeaveCount[];
  customHolidays: HolidayItem[];
  staffingRules: StaffingGuardrailConfig;
  orgOptions?: DepartmentOrgOptionsConfig;
  onInspectDate?: (dateIso: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const THAI_MONTHS_SHORT = [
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

export function ExecutiveAnalyticsTab({
  allUsers,
  allRequests,
  dailyLeaveCounts,
  customHolidays,
  orgOptions = DEFAULT_ORG_OPTIONS_CONFIG,
  onInspectDate,
}: ExecutiveAnalyticsTabProps) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    [...DEFAULT_THAI_HOLIDAYS, ...customHolidays].forEach((h) => map.set(h.date, h.name));
    return map;
  }, [customHolidays]);

  const dailyCountMap = useMemo(() => {
    const map = new Map<string, number>();
    dailyLeaveCounts.forEach((d) => map.set(d.date, d.count));
    return map;
  }, [dailyLeaveCounts]);

  const metrics = useMemo(() => {
    const yearPrefix = `${selectedYear}-`;
    const yearReqs = allRequests.filter((r) =>
      resolveActiveRequestDates(r, 90).some((d) => d.startsWith(yearPrefix))
    );
    const approved = yearReqs.filter((r) => r.status === 'approved');
    const pending = yearReqs.filter((r) => r.status === 'pending');
    const rejected = yearReqs.filter((r) => r.status === 'rejected');

    const totalApprovedDays = approved.reduce((s, r) => s + (r.totalDays || 0), 0);
    const decidedTotal = approved.length + rejected.length;
    const approvalRate = decidedTotal > 0 ? Math.round((approved.length / decidedTotal) * 100) : 100;

    const avgAnnualUsed =
      allUsers.length > 0
        ? allUsers.reduce((s, u) => s + (u.annualUsed || 0), 0) / allUsers.length
        : 0;

    const fullDaysCount = dailyLeaveCounts.filter(
      (d) => d.date.startsWith(yearPrefix) && d.count >= DAILY_LEAVE_HARD_CAP
    ).length;

    const monthlyApprovedDays = Array.from({ length: 12 }, () => 0);
    const monthlyPendingDays = Array.from({ length: 12 }, () => 0);
    const monthlyRequestCount = Array.from({ length: 12 }, () => 0);

    yearReqs.forEach((req) => {
      if (req.status !== 'approved' && req.status !== 'pending') return;
      const dates = resolveActiveRequestDates(req, 90);
      const totalSelected = Math.max(1, dates.length);
      const monthCounts = new Map<number, number>();
      dates.forEach((iso) => {
        if (!iso.startsWith(yearPrefix)) return;
        const m = Number(iso.slice(5, 7)) - 1;
        if (m >= 0 && m <= 11) {
          monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
        }
      });
      monthCounts.forEach((cnt, m) => {
        const share = Math.round((((req.totalDays || 0) * cnt) / totalSelected) * 10) / 10;
        if (req.status === 'approved') {
          monthlyApprovedDays[m] += share;
          monthlyRequestCount[m] += 1;
        } else {
          monthlyPendingDays[m] += share;
          monthlyRequestCount[m] += 1;
        }
      });
    });

    const maxMonthly = Math.max(
      1,
      ...monthlyApprovedDays.map((a, i) => a + monthlyPendingDays[i])
    );

    const byType: Record<LeaveType, number> = {
      off_day: 0,
      annual: 0,
      personal: 0,
      single_morning: 0,
      night_shift: 0,
      sick: 0,
      maternity: 0,
      paternity: 0,
      training: 0,
      ordination: 0,
      military: 0,
      spouse_follow: 0,
      rehab: 0,
    };
    const allHolidays = [...DEFAULT_THAI_HOLIDAYS, ...customHolidays];
    approved.forEach((r) => {
      const usage = computeQuotaUsageByType(r, allHolidays);
      (Object.entries(usage) as Array<[LeaveType, number]>).forEach(([lt, days]) => {
        byType[lt] = (byType[lt] || 0) + (days || 0);
      });
    });
    const maxTypeDays = Math.max(1, ...Object.values(byType));

    const configuredGroupIds = (orgOptions?.departmentGroups || DEFAULT_ORG_OPTIONS_CONFIG.departmentGroups).map(
      (g) => g.id as DepartmentGroup
    );
    const extraGroupIds = Array.from(
      new Set(allUsers.map((u) => u.departmentGroup).filter((g) => g && !configuredGroupIds.includes(g)))
    );
    const allGroupIds = [...configuredGroupIds, ...extraGroupIds];

    const byUnit = allGroupIds.map((grp) => {
      const staffInUnit = allUsers.filter((u) => u.departmentGroup === grp);
      const totalAllowance = staffInUnit.reduce(
        (s, u) => s + (u.annualQuota || 0) + (u.annualCarryOver || 0),
        0
      );
      const totalUsed = staffInUnit.reduce((s, u) => s + (u.annualUsed || 0), 0);
      const pct = totalAllowance > 0 ? Math.min(100, Math.round((totalUsed / totalAllowance) * 100)) : 0;
      return {
        group: grp,
        label: resolveDepartmentGroupLabel(grp, orgOptions),
        headcount: staffInUnit.length,
        totalUsed,
        totalAllowance,
        pct,
      };
    });

    return {
      totalApprovedDays,
      approvalRate,
      avgAnnualUsed,
      fullDaysCount,
      pendingCount: pending.length,
      monthlyApprovedDays,
      monthlyPendingDays,
      monthlyRequestCount,
      maxMonthly,
      byType,
      maxTypeDays,
      byUnit,
    };
  }, [allRequests, allUsers, customHolidays, dailyLeaveCounts, orgOptions, selectedYear]);

  // Next 30 days capacity heatmap
  const next30Days = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const iso = `${yyyy}-${mm}-${dd}`;
      const count = dailyCountMap.get(iso) || 0;
      const dow = d.getDay();
      return {
        iso,
        day: d.getDate(),
        monthShort: THAI_MONTHS_SHORT[d.getMonth()],
        isWeekend: dow === 0 || dow === 6,
        holidayName: holidayMap.get(iso),
        count,
      };
    });
  }, [dailyCountMap, holidayMap]);

  // Smooth SVG polyline coordinates for 12-month approved trend
  const svgPoints = useMemo(() => {
    const w = 600;
    const h = 120;
    const padX = 20;
    const stepX = (w - padX * 2) / 11;
    const points = metrics.monthlyApprovedDays.map((val, idx) => {
      const x = padX + idx * stepX;
      const y = h - 14 - (val / metrics.maxMonthly) * (h - 28);
      return { x, y, val };
    });
    const linePath = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${points[11].x.toFixed(1)} ${h - 10} L ${points[0].x.toFixed(1)} ${h - 10} Z`;
    return { points, linePath, areaPath, w, h };
  }, [metrics]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className="space-y-6"
    >
      {/* Top Year Selector & Live KPI Strip */}
      <div className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-violet-900 mb-1 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              แดชบอร์ดวิเคราะห์แนวโน้มกำลังคนและสถิติการลากลุ่มงาน
            </p>
            <h2 className="text-xl font-bold text-slate-900">
              ภาพรวมเชิงวิเคราะห์ประจำปี พ.ศ. {selectedYear + 543}
            </h2>
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="min-h-[40px] px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-white font-mono-nums self-start sm:self-auto"
          >
            {[2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                ปี พ.ศ. {y + 543} ({y})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
            <p className="text-xs text-slate-500">วันลาอนุมัติรวมทั้งปี</p>
            <p className="text-2xl sm:text-3xl font-bold text-violet-900 mt-1">
              <AnimatedNumber value={metrics.totalApprovedDays} decimals={1} />
              <span className="text-xs font-normal text-slate-600 ml-1.5">วัน</span>
            </p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
            <p className="text-xs text-slate-500">อัตราการอนุมัติคำขอ</p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              <AnimatedNumber value={metrics.approvalRate} />
              <span className="text-xs font-normal text-slate-600 ml-1">%</span>
            </p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
            <p className="text-xs text-slate-500">ใช้พักผ่อนเฉลี่ย / คน</p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              <AnimatedNumber value={metrics.avgAnnualUsed} decimals={1} />
              <span className="text-xs font-normal text-slate-600 ml-1.5">วัน</span>
            </p>
          </div>
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
            <p className="text-xs text-slate-500">วันที่จองครบ 3/3 คน</p>
            <p className="text-2xl sm:text-3xl font-bold text-amber-800 mt-1">
              <AnimatedNumber value={metrics.fullDaysCount} />
              <span className="text-xs font-normal text-slate-600 ml-1.5">วัน</span>
            </p>
          </div>
        </div>
      </div>

      {/* 12-Month Trend Graph + Unit Quota Utilization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 surface-soft rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-violet-900" />
                แนวโน้มวันลารายเดือนตลอดปี (พ.ศ. {selectedYear + 543})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เปรียบเทียบวันลาอนุมัติแล้วและคำขอรออนุมัติ (ชี้ที่แท่งเพื่อดูรายละเอียด)
              </p>
            </div>
            {hoveredMonth !== null && (
              <div className="text-right text-xs font-mono-nums">
                <span className="font-bold text-violet-900">
                  {THAI_MONTHS_SHORT[hoveredMonth]}: อนุมัติ {metrics.monthlyApprovedDays[hoveredMonth]} วัน
                </span>
                {metrics.monthlyPendingDays[hoveredMonth] > 0 && (
                  <span className="block text-amber-700">
                    รอพิจารณา {metrics.monthlyPendingDays[hoveredMonth]} วัน
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Animated SVG Smooth Line & Area Overlay */}
          <div className="bg-slate-50/70 border border-slate-200/70 rounded-2xl p-4 space-y-3">
            <svg viewBox={`0 0 ${svgPoints.w} ${svgPoints.h}`} className="w-full h-28 overflow-visible">
              <defs>
                <linearGradient id="deptLeaveAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <motion.path
                d={svgPoints.areaPath}
                fill="url(#deptLeaveAreaGrad)"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6 }}
              />
              <motion.path
                d={svgPoints.linePath}
                fill="none"
                stroke="#5b21b6"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.85, ease: EASE_OUT }}
              />
              {svgPoints.points.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredMonth === idx ? 5 : 3}
                  fill={hoveredMonth === idx ? '#7c3aed' : '#4c1d95'}
                />
              ))}
            </svg>

            <div className="h-24 flex items-end gap-1.5 sm:gap-2">
              {THAI_MONTHS_SHORT.map((mLabel, idx) => {
                const appVal = metrics.monthlyApprovedDays[idx];
                const pendVal = metrics.monthlyPendingDays[idx];
                const total = appVal + pendVal;
                const heightPct = total > 0 ? Math.max(8, Math.round((total / metrics.maxMonthly) * 100)) : 5;
                return (
                  <div
                    key={mLabel}
                    onMouseEnter={() => setHoveredMonth(idx)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1 cursor-pointer"
                  >
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.4, delay: idx * 0.02, ease: EASE_OUT }}
                      style={{ height: `${heightPct}%`, originY: 1 }}
                      className={`w-full rounded-t-md transition-colors ${
                        total === 0
                          ? 'bg-slate-200/70'
                          : hoveredMonth === idx
                          ? 'bg-violet-600'
                          : pendVal > 0 && appVal === 0
                          ? 'bg-amber-500/80'
                          : 'bg-violet-900/85'
                      }`}
                    />
                    <span className="text-[10px] text-slate-500 font-medium">{mLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Unit Quota Utilization & Leave Type Breakdown */}
        <section className="lg:col-span-5 space-y-6">
          <div className="surface-soft rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-900" />
              อัตราการใช้วันลาพักผ่อนแยกตามสายงาน
            </h3>
            <div className="space-y-3.5">
              {metrics.byUnit.map((u) => (
                <div key={u.group} className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {u.label} ({u.headcount} คน)
                    </span>
                    <span className="font-mono-nums text-slate-600">
                      ใช้ไป {u.totalUsed} / {u.totalAllowance} วัน ({u.pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.max(u.totalUsed > 0 ? 0.03 : 0, u.pct / 100) }}
                      transition={{ duration: 0.55, ease: EASE_OUT }}
                      style={{ originX: 0 }}
                      className="h-full bg-violet-800 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-soft rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-violet-900" />
              สัดส่วนประเภทการลาที่อนุมัติแล้ว
            </h3>
            <div className="space-y-2.5 text-xs">
              {(Object.keys(metrics.byType) as LeaveType[])
                .filter(
                  (lt) =>
                    metrics.byType[lt] > 0 ||
                    !['paternity', 'military', 'spouse_follow', 'rehab'].includes(lt)
                )
                .map((lt) => {
                  const days = metrics.byType[lt];
                const ratio = days > 0 ? Math.max(0.04, days / metrics.maxTypeDays) : 0;
                return (
                  <div key={lt} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">{LEAVE_TYPE_LABELS[lt]}</span>
                      <span className="font-mono-nums font-semibold text-slate-900">
                        {days} วัน
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: ratio }}
                        transition={{ duration: 0.45, ease: EASE_OUT }}
                        style={{ originX: 0 }}
                        className="h-full bg-slate-800 rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* 30-Day Daily Booking Capacity Heatmap */}
      <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-violet-900" />
              แผนภูมิความหนาแน่นการจองวันลาล่วงหน้า 30 วัน (จำกัดสูงสุด {DAILY_LEAVE_HARD_CAP} คน/วัน)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              คลิกวันที่ต้องการเพื่อดูรายชื่อผู้ลาและผู้ปฏิบัติงานแทนในหน้าปฏิทินทีม
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span>0/3 ว่าง</span>
            <span aria-hidden="true">·</span>
            <span className="text-violet-900 font-semibold">1/3 ปกติ</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 font-semibold">2/3 ใกล้เต็ม</span>
            <span aria-hidden="true">·</span>
            <span className="text-red-700 font-semibold">3/3 เต็มปิดรับจอง</span>
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-2.5">
          {next30Days.map((cell, idx) => (
            <motion.button
              key={cell.iso}
              type="button"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.22, delay: idx * 0.012, ease: EASE_OUT }}
              whileHover={{ y: -2 }}
              onClick={() => onInspectDate?.(cell.iso)}
              title={`${cell.iso}: ${cell.count}/${DAILY_LEAVE_HARD_CAP} คน${cell.holidayName ? ` (${cell.holidayName})` : ''}`}
              className={`rounded-xl border p-2 text-center transition-colors cursor-pointer ${
                cell.count >= DAILY_LEAVE_HARD_CAP
                  ? 'bg-red-50 border-red-300 text-red-900'
                  : cell.count === 2
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : cell.count === 1
                  ? 'bg-violet-50/80 border-violet-200 text-violet-950'
                  : cell.holidayName
                  ? 'bg-rose-50/50 border-rose-200 text-rose-800'
                  : cell.isWeekend
                  ? 'bg-slate-100/80 border-slate-200 text-slate-500'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-violet-700'
              }`}
            >
              <span className="block text-[10px] opacity-75">{cell.monthShort}</span>
              <span className="block text-sm font-bold font-mono-nums leading-tight">
                {cell.day}
              </span>
              <span className="block text-[10px] font-mono-nums font-semibold mt-0.5">
                {cell.count}/{DAILY_LEAVE_HARD_CAP}
              </span>
            </motion.button>
          ))}
        </div>
      </section>
    </motion.div>
  );
}
