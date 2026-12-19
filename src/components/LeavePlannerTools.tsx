import { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarHeart,
  ChevronRight,
  Compass,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { computeQuotaUsageByType, DEFAULT_THAI_HOLIDAYS } from '../data/thaiHolidays';
import {
  DAILY_LEAVE_HARD_CAP,
  LEAVE_TYPE_LABELS,
  resolveRequestDates,
  type HolidayItem,
  type LeaveRequest,
  type LeaveType,
  type UserProfile,
} from '../types/anesthesiology';

interface LeavePlannerToolsProps {
  profile: UserProfile;
  myRequests: LeaveRequest[];
  customHolidays: HolidayItem[];
  dailyCountMap: Map<string, number>;
  onApplyDates: (startIso: string, endIso: string, note: string) => void;
}

interface BridgeSuggestion {
  id: string;
  bridgeStart: string;
  bridgeEnd: string;
  leaveDaysNeeded: number;
  totalBreakDays: number;
  breakRangeLabel: string;
  holidayName: string;
  isFull: boolean;
  peakBooked: number;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const THAI_SHORT_MONTHS = [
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

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatShortThaiDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${THAI_SHORT_MONTHS[d.getMonth()]}`;
}

export function LeavePlannerTools({
  profile,
  myRequests,
  customHolidays,
  dailyCountMap,
  onApplyDates,
}: LeavePlannerToolsProps) {
  const [activeTool, setActiveTool] = useState<'analytics' | 'planner'>('analytics');
  const currentYear = new Date().getFullYear();
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const personalStats = useMemo(() => {
    const approved = myRequests.filter((r) => r.status === 'approved');
    const pending = myRequests.filter((r) => r.status === 'pending');
    const decidedCount = myRequests.filter(
      (r) => r.status === 'approved' || r.status === 'rejected'
    ).length;
    const approvalRate =
      decidedCount > 0 ? Math.round((approved.length / decidedCount) * 100) : 100;

    const monthlyDays = Array.from({ length: 12 }, () => 0);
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
    approved.forEach((req) => {
      const usage = computeQuotaUsageByType(req, allHolidays);
      (Object.entries(usage) as Array<[LeaveType, number]>).forEach(([lt, days]) => {
        byType[lt] = (byType[lt] || 0) + (days || 0);
      });
      const dates = resolveRequestDates(req, 90);
      const totalSelected = Math.max(1, dates.length);
      const yearPrefix = `${currentYear}-`;
      const monthCounts = new Map<number, number>();
      dates.forEach((iso) => {
        if (!iso.startsWith(yearPrefix)) return;
        const m = Number(iso.slice(5, 7)) - 1;
        if (m >= 0 && m <= 11) {
          monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
        }
      });
      monthCounts.forEach((cnt, m) => {
        monthlyDays[m] += Math.round(((req.totalDays * cnt) / totalSelected) * 10) / 10;
      });
    });

    const totalApprovedDaysYtd = monthlyDays.reduce((s, n) => s + n, 0);
    const maxMonthDays = Math.max(1, ...monthlyDays);
    const totalAnnualAllowance = (profile.annualQuota || 0) + (profile.annualCarryOver || 0);
    const remAnnual = Math.max(0, totalAnnualAllowance - (profile.annualUsed || 0));

    return {
      approvedCount: approved.length,
      pendingCount: pending.length,
      approvalRate,
      monthlyDays,
      maxMonthDays,
      totalApprovedDaysYtd,
      byType,
      remAnnual,
      totalAnnualAllowance,
    };
  }, [myRequests, currentYear, profile, customHolidays]);

  const bridgeSuggestions = useMemo(() => {
    const holidayMap = new Map<string, string>();
    [...DEFAULT_THAI_HOLIDAYS, ...customHolidays].forEach((h) =>
      holidayMap.set(h.date, h.name)
    );

    const isOffDay = (d: Date) => {
      const dow = d.getDay();
      return dow === 0 || dow === 6 || holidayMap.has(toIsoDate(d));
    };

    const suggestions: BridgeSuggestion[] = [];
    const seenDates = new Set<string>();
    const startScan = new Date();
    startScan.setHours(0, 0, 0, 0);

    for (let offset = 1; offset <= 150 && suggestions.length < 6; offset += 1) {
      const target = new Date(startScan);
      target.setDate(startScan.getDate() + offset);
      const iso = toIsoDate(target);
      const hName = holidayMap.get(iso);
      if (!hName) continue;

      const dow = target.getDay();
      // Pattern 1: Holiday on Tuesday (2) -> take Monday off -> 4-day weekend (Sat-Tue)
      if (dow === 2) {
        const mon = new Date(target);
        mon.setDate(target.getDate() - 1);
        const monIso = toIsoDate(mon);
        if (!isOffDay(mon) && !seenDates.has(monIso)) {
          seenDates.add(monIso);
          const sat = new Date(target);
          sat.setDate(target.getDate() - 3);
          const count = dailyCountMap.get(monIso) || 0;
          suggestions.push({
            id: `bridge-${monIso}`,
            bridgeStart: monIso,
            bridgeEnd: monIso,
            leaveDaysNeeded: 1,
            totalBreakDays: 4,
            breakRangeLabel: `${formatShortThaiDate(toIsoDate(sat))} – ${formatShortThaiDate(iso)}`,
            holidayName: hName,
            isFull: count >= DAILY_LEAVE_HARD_CAP,
            peakBooked: count,
          });
        }
      }

      // Pattern 2: Holiday on Thursday (4) -> take Friday off -> 4-day weekend (Thu-Sun)
      if (dow === 4) {
        const fri = new Date(target);
        fri.setDate(target.getDate() + 1);
        const friIso = toIsoDate(fri);
        if (!isOffDay(fri) && !seenDates.has(friIso)) {
          seenDates.add(friIso);
          const sun = new Date(target);
          sun.setDate(target.getDate() + 3);
          const count = dailyCountMap.get(friIso) || 0;
          suggestions.push({
            id: `bridge-${friIso}`,
            bridgeStart: friIso,
            bridgeEnd: friIso,
            leaveDaysNeeded: 1,
            totalBreakDays: 4,
            breakRangeLabel: `${formatShortThaiDate(iso)} – ${formatShortThaiDate(toIsoDate(sun))}`,
            holidayName: hName,
            isFull: count >= DAILY_LEAVE_HARD_CAP,
            peakBooked: count,
          });
        }
      }

      // Pattern 3: Holiday on Wednesday (3) -> take Mon-Tue OR Thu-Fri (2 days) -> 5-day break
      if (dow === 3) {
        const thu = new Date(target);
        thu.setDate(target.getDate() + 1);
        const fri = new Date(target);
        fri.setDate(target.getDate() + 2);
        const thuIso = toIsoDate(thu);
        const friIso = toIsoDate(fri);
        if (!isOffDay(thu) && !isOffDay(fri) && !seenDates.has(thuIso)) {
          seenDates.add(thuIso);
          const sun = new Date(target);
          sun.setDate(target.getDate() + 4);
          const peak = Math.max(dailyCountMap.get(thuIso) || 0, dailyCountMap.get(friIso) || 0);
          suggestions.push({
            id: `bridge-${thuIso}`,
            bridgeStart: thuIso,
            bridgeEnd: friIso,
            leaveDaysNeeded: 2,
            totalBreakDays: 5,
            breakRangeLabel: `${formatShortThaiDate(iso)} – ${formatShortThaiDate(toIsoDate(sun))}`,
            holidayName: hName,
            isFull: peak >= DAILY_LEAVE_HARD_CAP,
            peakBooked: peak,
          });
        }
      }
    }

    return suggestions;
  }, [customHolidays, dailyCountMap]);

  return (
    <section className="surface-soft rounded-3xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-violet-900 mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            ผู้ช่วยวิเคราะห์และวางแผนวันลาส่วนบุคคล
          </p>
          <h2 className="text-xl font-bold text-slate-900">
            สถิติวันลาของคุณ & ตัวช่วยวางแผนวันหยุดยาว
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
          {(
            [
              { id: 'analytics', label: 'แดชบอร์ดสถิติส่วนตัว', icon: BarChart3 },
              { id: 'planner', label: `วางแผนหยุดยาว (${bridgeSuggestions.length})`, icon: Compass },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`relative inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-slate-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="personalPlannerTab"
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="absolute inset-0 bg-white rounded-lg shadow-xs"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTool === 'analytics' ? (
          <motion.div
            key="analytics"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* Monthly Personal Usage Animated Chart */}
            <div className="lg:col-span-7 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    สถิติการลาของคุณรายเดือน (พ.ศ. {currentYear + 543})
                  </h3>
                  <p className="text-xs text-slate-500">
                    แสดงเฉพาะคำขอที่ได้รับอนุมัติแล้วของคุณเท่านั้น
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500 block">อนุมัติแล้วปีนี้</span>
                  <span className="text-lg font-bold text-violet-900 font-mono-nums">
                    <AnimatedNumber value={personalStats.totalApprovedDaysYtd} decimals={1} /> วัน
                  </span>
                </div>
              </div>

              <div className="h-36 flex items-end gap-1.5 sm:gap-2 pt-4 pb-1">
                {personalStats.monthlyDays.map((days, idx) => {
                  const pct = Math.max(6, Math.round((days / personalStats.maxMonthDays) * 100));
                  const isHovered = hoveredMonthIdx === idx;
                  return (
                    <div
                      key={THAI_SHORT_MONTHS[idx]}
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group relative"
                    >
                      {isHovered && days > 0 && (
                        <div className="absolute -top-5 bg-slate-900 text-white text-[10px] font-mono-nums px-1.5 py-0.5 rounded whitespace-nowrap z-10">
                          {days} วัน
                        </div>
                      )}
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.45, delay: idx * 0.025, ease: EASE_OUT }}
                        style={{ height: `${days > 0 ? pct : 6}%`, originY: 1 }}
                        className={`w-full rounded-t-md transition-colors ${
                          days > 0
                            ? isHovered
                              ? 'bg-violet-600'
                              : 'bg-violet-900/85'
                            : 'bg-slate-200/80'
                        }`}
                      />
                      <span className="text-[10px] text-slate-500 font-medium">
                        {THAI_SHORT_MONTHS[idx]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Summary & Breakdown */}
            <div className="lg:col-span-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">อัตราการอนุมัติ</p>
                  <p className="text-2xl font-bold text-violet-900 font-mono-nums mt-0.5">
                    <AnimatedNumber value={personalStats.approvalRate} />%
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    อนุมัติ {personalStats.approvedCount} คำขอ
                  </p>
                </div>
                <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">พักผ่อนเหลือวางแผน</p>
                  <p className="text-2xl font-bold text-slate-900 font-mono-nums mt-0.5">
                    <AnimatedNumber value={personalStats.remAnnual} /> วัน
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    จากสิทธิ {personalStats.totalAnnualAllowance} วัน
                  </p>
                </div>
              </div>

              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-800">สัดส่วนการลาที่อนุมัติแล้วแยกตามประเภท</p>
                {(['off_day', 'annual', 'personal', 'single_morning', 'night_shift', 'sick'] as const).map((lt) => {
                  const val = personalStats.byType[lt];
                  const total = Math.max(
                    1,
                    Object.values(personalStats.byType).reduce((s, n) => s + n, 0)
                  );
                  const widthPct = Math.round((val / total) * 100);
                  return (
                    <div key={lt} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">{LEAVE_TYPE_LABELS[lt]}</span>
                        <span className="font-mono-nums font-semibold text-slate-900">
                          {val} วัน
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(val > 0 ? 0.04 : 0, widthPct / 100) }}
                          transition={{ duration: 0.5, ease: EASE_OUT }}
                          style={{ originX: 0 }}
                          className="h-full bg-violet-800 rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="planner"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="space-y-4"
          >
            <p className="text-xs text-slate-600">
              ระบบวิเคราะห์วันหยุดราชการไทยและวันหยุดพิเศษล่วงหน้า 150 วัน พร้อมตรวจสอบโควต้าว่าง 3 คน/วันแบบเรียลไทม์ เพื่อช่วยคุณวางแผนวันพักผ่อนได้อย่างคุ้มค่าที่สุด
            </p>

            {bridgeSuggestions.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                ไม่พบช่วงวันหยุดนักขัตฤกษ์เชื่อมวันหยุดสุดสัปดาห์ใน 150 วันข้างหน้า
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {bridgeSuggestions.map((item, idx) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.04, ease: EASE_OUT }}
                    whileHover={{ y: -2 }}
                    className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-violet-900">
                          <CalendarHeart className="w-3.5 h-3.5" />
                          หยุดยาว {item.totalBreakDays} วันต่อเนื่อง
                        </span>
                        <span
                          className={`font-mono-nums font-semibold ${
                            item.isFull ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {item.isFull
                            ? 'เต็ม 3/3'
                            : `จองแล้ว ${item.peakBooked}/${DAILY_LEAVE_HARD_CAP}`}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">{item.breakRangeLabel}</p>
                      <p className="text-xs text-slate-600">
                        เชื่อมกับ: {item.holidayName} · ใช้วันลาพักผ่อน{' '}
                        <strong className="font-mono-nums text-slate-900">
                          {item.leaveDaysNeeded} วัน
                        </strong>{' '}
                        ({item.bridgeStart === item.bridgeEnd
                          ? formatShortThaiDate(item.bridgeStart)
                          : `${formatShortThaiDate(item.bridgeStart)}–${formatShortThaiDate(item.bridgeEnd)}`})
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={item.isFull}
                      onClick={() =>
                        onApplyDates(
                          item.bridgeStart,
                          item.bridgeEnd,
                          `ลาพักผ่อนประจำปี (เชื่อม${item.holidayName})`
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-2 bg-white border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-900 hover:text-white hover:border-violet-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      {item.isFull ? 'วันดังกล่าวจองเต็ม 3 คนแล้ว' : 'เลือกช่วงวันนี้อัตโนมัติ'}
                      {!item.isFull && <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
