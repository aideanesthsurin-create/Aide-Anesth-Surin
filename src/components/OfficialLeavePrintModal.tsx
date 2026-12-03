import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CalendarPlus, Printer, QrCode, X } from 'lucide-react';
import { motion } from 'motion/react';
import { downloadSingleLeaveIcs } from '../lib/calendarExport';
import {
  DAY_PORTION_LABELS,
  DEPARTMENT_GROUP_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  isNonConsecutiveDates,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  resolveRequestDates,
  type LeaveRequest,
  type UserProfile,
} from '../types/anesthesiology';

interface OfficialLeavePrintModalProps {
  request: LeaveRequest;
  applicantProfile?: UserProfile | null;
  onClose: () => void;
}

function formatThaiDate(iso: string): string {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const months = [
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
  return `${d} ${months[(m || 1) - 1]} พ.ศ. ${y + 543}`;
}

export function OfficialLeavePrintModal({
  request,
  applicantProfile,
  onClose,
}: OfficialLeavePrintModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const isVacation = request.leaveType === 'annual';
  const formTitle = isVacation
    ? 'แบบใบลาพักผ่อนประจำปี'
    : 'แบบใบลาป่วย ลากิจส่วนตัว ลาคลอดบุตร และลาอื่น ๆ';

  const usedBefore =
    request.leaveType === 'annual'
      ? applicantProfile?.annualUsed ?? 0
      : request.leaveType === 'sick'
      ? applicantProfile?.sickUsed ?? 0
      : request.leaveType === 'personal'
      ? applicantProfile?.personalUsed ?? 0
      : request.leaveType === 'training'
      ? applicantProfile?.trainingUsed ?? 0
      : request.leaveType === 'maternity'
      ? applicantProfile?.maternityUsed ?? 0
      : request.leaveType === 'ordination'
      ? applicantProfile?.ordinationUsed ?? 0
      : 0;

  const adjustedPrior =
    request.status === 'approved' ? Math.max(0, usedBefore - request.totalDays) : usedBefore;
  const totalWithThis = adjustedPrior + request.totalDays;
  const docRefCode = `REF-${request.requestId.slice(-8).toUpperCase()}`;

  const resolvedDates = resolveRequestDates(request, 90);
  const nonConsecutive = isNonConsecutiveDates(resolvedDates);

  useEffect(() => {
    let active = true;
    const dateToken = nonConsecutive
      ? resolvedDates.join(',')
      : `${request.startDate}..${request.endDate}`;
    const verificationPayload = [
      `SURIN-ANESTH-DOC:${request.requestId}`,
      `STAFF:${request.applicantName}`,
      `TYPE:${LEAVE_TYPE_LABELS[request.leaveType]}`,
      `DATE:${dateToken} (${request.totalDays}d)`,
      `STATUS:${LEAVE_STATUS_LABELS[request.status]}`,
      request.reviewedByName ? `APPROVER:${request.reviewedByName}` : '',
      `ORIGIN:${window.location.origin}`,
    ]
      .filter(Boolean)
      .join('\n');

    QRCode.toDataURL(verificationPayload, {
      width: 144,
      margin: 1,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [request]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 sm:p-10 my-4 print-sheet shadow-xl"
      >
        {/* Top Action Bar (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200 no-print">
          <div>
            <p className="text-xs font-medium text-violet-900">เอกสารราชการอิเล็กทรอนิกส์</p>
            <h2 className="text-base font-bold text-slate-900">ตัวอย่างก่อนพิมพ์แบบฟอร์มใบลา</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadSingleLeaveIcs(request)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 border border-violet-200 bg-violet-50 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-100 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              เพิ่มลงปฏิทิน (.ics)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              พิมพ์ / บันทึก PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Authentic Thai Government Leave Sheet */}
        <div className="text-slate-900 space-y-5 text-sm leading-relaxed">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 text-center sm:text-left space-y-1">
              <p className="text-base font-bold">{formTitle}</p>
              <p className="text-xs text-slate-600">
                กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · เลขที่คำขอ{' '}
                <span className="font-mono">{request.requestId}</span>
              </p>
            </div>
            {qrDataUrl && (
              <div className="hidden sm:flex flex-col items-center border border-slate-200 rounded-lg p-1.5 bg-white shrink-0">
                <img
                  src={qrDataUrl}
                  alt="QR Code ตรวจสอบเอกสารใบลา"
                  className="w-16 h-16"
                />
                <span className="text-[9px] font-mono text-slate-600 mt-0.5">{docRefCode}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end text-xs text-slate-700">
            <div className="text-right space-y-0.5">
              <p>เขียนที่ กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์</p>
              <p>วันที่ยื่นคำขอ: {formatThaiDate(request.startDate)}</p>
            </div>
          </div>

          <div className="space-y-2">
            <p>
              <strong>เรื่อง</strong> ขออนุญาต{LEAVE_TYPE_LABELS[request.leaveType]}
            </p>
            <p>
              <strong>เรียน</strong> ผู้อำนวยการโรงพยาบาลสุรินทร์ (ผ่านหัวหน้ากลุ่มงานวิสัญญีวิทยา)
            </p>
          </div>

          <p className="indent-8">
            ข้าพเจ้า <strong>{request.applicantName}</strong> ตำแหน่ง{' '}
            <strong>{request.applicantPosition}</strong> สังกัด{' '}
            {DEPARTMENT_GROUP_LABELS[request.departmentGroup]} (
            {applicantProfile
              ? EMPLOYMENT_TYPE_LABELS[applicantProfile.employmentType]
              : 'บุคลากรโรงพยาบาลสุรินทร์'}
            ) มีความประสงค์ขออนุญาต <strong>{LEAVE_TYPE_LABELS[request.leaveType]}</strong>{' '}
            เนื่องจาก {request.reason}
          </p>

          <p className="indent-8">
            {nonConsecutive ? (
              <>
                ในวันที่เลือกไว้แบบไม่ติดกัน ได้แก่{' '}
                <strong>{resolvedDates.map((d) => formatThaiDate(d)).join(', ')}</strong> มีกำหนด{' '}
                <strong className="font-mono-nums">{request.totalDays}</strong> วัน
              </>
            ) : (
              <>
                ตั้งแต่วันที่ <strong>{formatThaiDate(request.startDate)}</strong> ถึงวันที่{' '}
                <strong>{formatThaiDate(request.endDate)}</strong> มีกำหนด{' '}
                <strong className="font-mono-nums">{request.totalDays}</strong> วันทำการ
              </>
            )}
            {request.dayPortion && request.dayPortion !== 'full' && (
              <> ({DAY_PORTION_LABELS[request.dayPortion]})</>
            )}
            {request.substituteName && (
              <>
                {' '}
                โดยมี <strong>{request.substituteName}</strong> เป็นผู้ปฏิบัติงานแทนระหว่างลา
              </>
            )}
            {request.contactDuringLeave && (
              <>
                {' '}
                ในระหว่างลาสามารถติดต่อได้ที่ <strong>{request.contactDuringLeave}</strong>
              </>
            )}
          </p>

          {/* Leave Statistics Table */}
          <div className="pt-2">
            <p className="text-xs font-bold mb-2">
              สถิติการลาในปีงบประมาณนี้ ({LEAVE_TYPE_LABELS[request.leaveType]})
            </p>
            <table className="w-full border-collapse border border-slate-400 text-xs text-center">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 py-2 px-3">ประเภทการลา</th>
                  <th className="border border-slate-400 py-2 px-3">ลามาแล้ว (วัน)</th>
                  <th className="border border-slate-400 py-2 px-3">ลาครั้งนี้ (วัน)</th>
                  <th className="border border-slate-400 py-2 px-3">รวมเป็น (วัน)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 text-left">
                    {LEAVE_TYPE_LABELS[request.leaveType]}
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono-nums">
                    {adjustedPrior}
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono-nums">
                    {request.totalDays}
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono-nums font-bold">
                    {totalWithThis}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Signatures Block */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-slate-200">
            <div className="border border-slate-300 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-bold">ความเห็นผู้บังคับบัญชา / หัวหน้ากลุ่มงาน</p>
              <p className="min-h-[36px] text-slate-700">
                {request.supervisorNote || 'เห็นควรพิจารณาอนุญาตตามระเบียบราชการ'}
              </p>
              <div className="pt-4 text-center space-y-1">
                <p>ลงชื่อ .......................................................</p>
                <p>({request.reviewedByName || 'หัวหน้ากลุ่มงานวิสัญญีวิทยา'})</p>
              </div>
            </div>

            <div className="border border-slate-300 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-bold">คำสั่ง / ผลการพิจารณาในระบบอิเล็กทรอนิกส์</p>
              <p className="font-semibold text-violet-900">
                สถานะ: {LEAVE_STATUS_LABELS[request.status]}
              </p>
              <div className="pt-4 text-center space-y-1">
                <p>ลงชื่อ .......................................................</p>
                <p>({request.reviewedByName || 'ผู้อำนวยการ / ผู้รับมอบอำนาจ'})</p>
              </div>
            </div>
          </div>

          {/* Document Verification Footer Strip */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-violet-900 shrink-0" />
              <span>
                รหัสตรวจสอบความถูกต้องอิเล็กทรอนิกส์: <strong className="font-mono text-slate-900">{docRefCode}</strong> · ออกโดยระบบสารสนเทศกลุ่มงานวิสัญญีวิทยา รพ.สุรินทร์
              </span>
            </div>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="QR Verification Mobile"
                className="w-12 h-12 sm:hidden border border-slate-200 rounded"
              />
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
