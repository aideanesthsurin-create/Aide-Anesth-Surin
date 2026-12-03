import { Printer, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  DAY_PORTION_LABELS,
  DEPARTMENT_GROUP_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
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
      : 0;

  const adjustedPrior =
    request.status === 'approved' ? Math.max(0, usedBefore - request.totalDays) : usedBefore;
  const totalWithThis = adjustedPrior + request.totalDays;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 sm:p-10 my-4 print-sheet shadow-xl"
      >
        {/* Top Action Bar (Hidden when printing) */}
        <div className="flex items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200 no-print">
          <div>
            <p className="text-xs font-medium text-violet-900">เอกสารราชการอิเล็กทรอนิกส์</p>
            <h2 className="text-base font-bold text-slate-900">ตัวอย่างก่อนพิมพ์แบบฟอร์มใบลา</h2>
          </div>
          <div className="flex items-center gap-2">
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
          <div className="text-center space-y-1">
            <p className="text-base font-bold">{formTitle}</p>
            <p className="text-xs text-slate-600">
              กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · เลขที่คำขอ {request.requestId}
            </p>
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
            {applicantProfile ? EMPLOYMENT_TYPE_LABELS[applicantProfile.employmentType] : 'บุคลากรโรงพยาบาลสุรินทร์'}
            ) มีความประสงค์ขออนุญาต <strong>{LEAVE_TYPE_LABELS[request.leaveType]}</strong>{' '}
            เนื่องจาก {request.reason}
          </p>

          <p className="indent-8">
            ตั้งแต่วันที่ <strong>{formatThaiDate(request.startDate)}</strong> ถึงวันที่{' '}
            <strong>{formatThaiDate(request.endDate)}</strong> มีกำหนด{' '}
            <strong className="font-mono-nums">{request.totalDays}</strong> วันทำการ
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
            <p className="text-xs font-bold mb-2">สถิติการลาในปีงบประมาณนี้ ({LEAVE_TYPE_LABELS[request.leaveType]})</p>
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
                  <td className="border border-slate-400 py-2 px-3 font-mono-nums">{adjustedPrior}</td>
                  <td className="border border-slate-400 py-2 px-3 font-mono-nums">{request.totalDays}</td>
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
        </div>
      </motion.div>
    </div>
  );
}
