import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  detectAppSheetLeaveCsv,
  exportCurrentLeavesCsv,
  exportLeaveCsvImportReport,
  exportLeaveCsvTemplate,
  parseAndValidateLeaveCsv,
} from '../lib/leaveCsv';
import {
  adminCreateStaffMember,
  generateUniqueStaffUsername,
  importLeaveRequestsFromCsv,
  normalizeUsername,
  type CsvLeaveImportRowResult,
} from '../lib/leaveService';
import { decodeCsvFileBuffer } from '../lib/staffCsv';
import {
  DAY_PORTION_LABELS,
  formatRequestDateSummary,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_SHORT_CODES,
  type HolidayItem,
  type LeaveRequest,
  type UserProfile,
} from '../types/anesthesiology';

const ATTACHED_LEAVES_CSV_URL = '/assets/aistudio/__________________-_Leaves_fc8ab192.csv';

interface LeaveCsvImportModalProps {
  open: boolean;
  onClose: () => void;
  actorUser: UserProfile;
  existingUsers: UserProfile[];
  existingRequests: LeaveRequest[];
  customHolidays?: HolidayItem[];
  onImportCompleted: (summaryText: string) => void;
}

const MODAL_EASE = [0.16, 1, 0.3, 1] as const;

export function LeaveCsvImportModal({
  open,
  onClose,
  actorUser,
  existingUsers,
  existingRequests,
  customHolidays = [],
  onImportCompleted,
}: LeaveCsvImportModalProps) {
  const [selectedFileName, setSelectedFileName] = useState('');
  const [rawCsvText, setRawCsvText] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [treatFAsAnnual, setTreatFAsAnnual] = useState<boolean>(false);
  const [overlapStrategy, setOverlapStrategy] = useState<'skip' | 'import_anyway'>('skip');
  const [deductQuotaBalances, setDeductQuotaBalances] = useState<boolean>(true);
  const [allowExceedDailyCap, setAllowExceedDailyCap] = useState<boolean>(false);
  const [rowFilter, setRowFilter] = useState<'all' | 'actionable' | 'errors'>('all');

  const [loadingPreset, setLoadingPreset] = useState(false);
  const [creatingMissingStaff, setCreatingMissingStaff] = useState(false);
  const [autoAssignCredentials, setAutoAssignCredentials] = useState(true);
  const [defaultStaffPassword, setDefaultStaffPassword] = useState('Surin@1234');
  const [staffProvisionNotice, setStaffProvisionNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    lastLabel: string;
  } | null>(null);
  const [importReport, setImportReport] = useState<{
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    results: CsvLeaveImportRowResult[];
  } | null>(null);

  const parsedResult = useMemo(() => {
    if (!rawCsvText) return null;
    return parseAndValidateLeaveCsv({
      csvText: rawCsvText,
      existingUsers,
      existingRequests,
      customHolidays,
      treatFAsAnnual,
    });
  }, [rawCsvText, existingUsers, existingRequests, customHolidays, treatFAsAnnual]);

  const actionableCount = useMemo(() => {
    if (!parsedResult) return 0;
    return parsedResult.rows.filter(
      (r) =>
        r.rowStatus === 'ready' ||
        (r.rowStatus === 'duplicate_overlap' && overlapStrategy === 'import_anyway')
    ).length;
  }, [parsedResult, overlapStrategy]);

  const filteredRows = useMemo(() => {
    if (!parsedResult) return [];
    if (rowFilter === 'errors') {
      return parsedResult.rows.filter((r) => r.rowStatus === 'error');
    }
    if (rowFilter === 'actionable') {
      return parsedResult.rows.filter(
        (r) =>
          r.rowStatus === 'ready' ||
          (r.rowStatus === 'duplicate_overlap' && overlapStrategy === 'import_anyway')
      );
    }
    return parsedResult.rows;
  }, [parsedResult, rowFilter, overlapStrategy]);

  function resetState() {
    setSelectedFileName('');
    setRawCsvText('');
    setParseError(null);
    setTreatFAsAnnual(false);
    setOverlapStrategy('skip');
    setAllowExceedDailyCap(false);
    setRowFilter('all');
    setStaffProvisionNotice(null);
    setProgress(null);
    setImportReport(null);
  }

  function handleCloseModal() {
    if (importing || creatingMissingStaff) return;
    resetState();
    onClose();
  }

  function loadCsvContent(fileName: string, text: string, forceHospitalPreset = false) {
    setParseError(null);
    setImportReport(null);
    setStaffProvisionNotice(null);

    const isHospitalFormat = forceHospitalPreset || detectAppSheetLeaveCsv(text);
    const parsed = parseAndValidateLeaveCsv({
      csvText: text,
      existingUsers,
      existingRequests,
      customHolidays,
      treatFAsAnnual: isHospitalFormat,
    });

    if (parsed.rows.length === 0) {
      setParseError(
        'ไม่พบข้อมูลวันลาในไฟล์ CSV กรุณาดาวน์โหลดไฟล์ตัวอย่าง CSV ข้อมูลการลา แล้วกรอกข้อมูลตั้งแต่แถวที่ 2 เป็นต้นไป'
      );
      setRawCsvText('');
      return;
    }

    if (!parsed.hasRequiredColumns) {
      setParseError(
        'ไม่พบคอลัมน์บังคับ (ชื่อ-นามสกุล หรือ Username / ประเภทการลา / วันที่เริ่มลา) กรุณาใช้หัวตารางตามไฟล์ตัวอย่าง CSV'
      );
    }

    setSelectedFileName(fileName);
    setRawCsvText(text);
    setTreatFAsAnnual(isHospitalFormat);
    if (isHospitalFormat) {
      setOverlapStrategy('import_anyway');
      setAllowExceedDailyCap(true);
    }
    setRowFilter('all');
  }

  async function processFile(file: File) {
    setParseError(null);
    setImportReport(null);
    if (
      !/\.csv$/i.test(file.name) &&
      file.type &&
      !file.type.includes('csv') &&
      !file.type.includes('text')
    ) {
      setParseError('กรุณาเลือกไฟล์นามสกุล .csv เท่านั้น');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setParseError('ขนาดไฟล์ CSV ต้องไม่เกิน 2 MB');
      return;
    }

    try {
      const text = await decodeCsvFileBuffer(file);
      loadCsvContent(file.name, text, false);
    } catch {
      setParseError('ไม่สามารถอ่านไฟล์ CSV ได้ กรุณาตรวจสอบรูปแบบไฟล์อีกครั้ง');
      setRawCsvText('');
    }
  }

  async function handleLoadAttachedCsv() {
    setLoadingPreset(true);
    setParseError(null);
    try {
      const res = await fetch(ATTACHED_LEAVES_CSV_URL);
      if (!res.ok) {
        throw new Error('ไม่สามารถโหลดไฟล์ CSV ที่แนบได้');
      }
      const buffer = await res.arrayBuffer();
      const text = new TextDecoder('utf-8').decode(buffer);
      loadCsvContent('__________________-_Leaves_fc8ab192.csv (ไฟล์ที่แนบ)', text, true);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'ไม่สามารถเปิดไฟล์ CSV ที่แนบได้ กรุณาอัปโหลดไฟล์ด้วยตนเอง'
      );
    } finally {
      setLoadingPreset(false);
    }
  }

  async function handleProvisionMissingStaff() {
    if (!parsedResult || parsedResult.unmatchedStaffNames.length === 0 || creatingMissingStaff) {
      return;
    }
    if (autoAssignCredentials && defaultStaffPassword.length < 6) {
      setParseError('รหัสผ่านเริ่มต้นสำหรับสมาชิกใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }

    setCreatingMissingStaff(true);
    setParseError(null);
    setStaffProvisionNotice(null);

    let created = 0;
    const accumulatedUsers = [...existingUsers];
    const takenUsernames = new Set<string>(
      accumulatedUsers
        .map((u) => (u.username ? normalizeUsername(u.username) : ''))
        .filter(Boolean)
    );
    const createdCredentials: string[] = [];
    const failures: string[] = [];

    try {
      for (const fullName of parsedResult.unmatchedStaffNames) {
        try {
          const generatedUsername = autoAssignCredentials
            ? generateUniqueStaffUsername(fullName, takenUsernames, accumulatedUsers.length + 1)
            : '';
          const newUid = await adminCreateStaffMember({
            allUsers: accumulatedUsers,
            ...(generatedUsername
              ? { username: generatedUsername, password: defaultStaffPassword }
              : {}),
            displayName: fullName,
            position: 'พยาบาลวิสัญญี',
            departmentGroup: 'nurse_anesthetist',
            employmentType: 'civil_servant',
            role: 'staff',
            annualQuota: 10,
            annualCarryOver: 0,
            annualUsed: 0,
            sickQuota: 60,
            sickUsed: 0,
            personalQuota: 45,
            personalUsed: 0,
            email: '',
            phone: '',
            lineUserId: '',
          });
          accumulatedUsers.push({
            uid: newUid,
            ...(generatedUsername ? { username: generatedUsername } : {}),
            displayName: fullName,
            position: 'พยาบาลวิสัญญี',
            departmentGroup: 'nurse_anesthetist',
            employmentType: 'civil_servant',
            role: 'staff',
            annualQuota: 10,
            annualCarryOver: 0,
            annualUsed: 0,
            sickQuota: 60,
            sickUsed: 0,
            personalQuota: 45,
            personalUsed: 0,
            authorizedReviewerUids: [actorUser.uid],
          });
          if (generatedUsername) {
            createdCredentials.push(`${fullName} (@${generatedUsername})`);
          }
          created += 1;
        } catch (err) {
          failures.push(`${fullName}: ${err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชีได้'}`);
        }
      }

      if (created > 0) {
        setStaffProvisionNotice(
          `เพิ่มรายชื่อบุคลากรใหม่เข้าสู่ระบบเรียบร้อยแล้ว ${created} ราย${
            createdCredentials.length > 0
              ? ` (ตั้ง Username พร้อมเข้าสู่ระบบดรอปดาวน์ด้วยรหัสผ่าน "${defaultStaffPassword}": ${createdCredentials.slice(0, 5).join(', ')}${createdCredentials.length > 5 ? ` และอีก ${createdCredentials.length - 5} ราย` : ''})`
              : ''
          }${failures.length > 0 ? ` · ไม่สำเร็จ ${failures.length} ราย` : ' — สามารถกดยืนยันนำเข้าวันลาได้ทันที'}`
        );
      }
      if (failures.length > 0 && created === 0) {
        setParseError(
          `ไม่สามารถเพิ่มบุคลากรอัตโนมัติได้: ${failures[0]} (กรุณาตรวจสอบว่าบัญชีของท่านมีสิทธิ์ HR หรือ Admin)`
        );
      }
    } finally {
      setCreatingMissingStaff(false);
    }
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processFile(file);
  }

  async function handleDropFile(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    if (importing) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  }

  async function handleExecuteImport() {
    if (!parsedResult || parsedResult.rows.length === 0 || importing) return;
    setImporting(true);
    setImportReport(null);
    setProgress({ current: 0, total: parsedResult.rows.length, lastLabel: '' });

    try {
      const report = await importLeaveRequestsFromCsv({
        rows: parsedResult.rows,
        actorUser,
        overlapStrategy,
        allowExceedDailyCap,
        deductQuotaBalances,
        customHolidays,
        onProgress: (p) => setProgress(p),
      });
      setImportReport(report);

      const summaryParts: string[] = [];
      if (report.createdCount > 0) summaryParts.push(`นำเข้าสำเร็จ ${report.createdCount} รายการ`);
      if (report.skippedCount > 0) summaryParts.push(`ข้ามรายการ ${report.skippedCount} รายการ`);
      if (report.failedCount > 0) summaryParts.push(`ไม่สำเร็จ ${report.failedCount} รายการ`);

      onImportCompleted(
        `นำเข้าข้อมูลการลาจาก CSV (${selectedFileName}) เสร็จสิ้น: ${summaryParts.join(' · ') || 'ไม่มีรายการเปลี่ยนแปลง'}`
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างนำเข้าไฟล์ CSV');
    } finally {
      setImporting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: MODAL_EASE }}
            className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-900 text-white flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                    นำเข้าและส่งออกข้อมูลวันลาด้วยไฟล์ CSV
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    รองรับรหัส F/V (ลาพักร้อน), B (ลากิจ), N (เวรเช้า 08.00-16.00), D/ด (เวรดึก 00.00-08.00) และไฟล์จาก Excel/AppSheet
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing || creatingMissingStaff}
                onClick={handleCloseModal}
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่างนำเข้าวันลา CSV"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Quick Loader for Attached Hospital Leave CSV */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 border border-violet-200 rounded-xl bg-gradient-to-r from-violet-50/90 to-amber-50/50">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-violet-950">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>นำเข้าไฟล์ข้อมูลการลาที่แนบ (13 รายชื่อ · 104 แถว)</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    ตั้งค่ารหัสให้อัตโนมัติ: <strong>F / V = ลาพักร้อน</strong> · <strong>B = ลากิจ</strong> ·{' '}
                    <strong>N = เวรเช้า 08.00-16.00</strong> · <strong>D = เวรดึก 00.00-08.00</strong> (ข้ามแถวที่ไม่ได้ระบุรหัสให้อัตโนมัติ)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingPreset || importing}
                  onClick={handleLoadAttachedCsv}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-amber-200" />
                  {loadingPreset ? 'กำลังโหลดข้อมูล...' : 'โหลดไฟล์รายละเอียดการลาที่แนบ'}
                </button>
              </div>

              {/* Step 1: Download Sample & Current Leaves */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 border border-slate-200 rounded-xl bg-slate-50/60">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">
                    1. ดาวน์โหลดไฟล์ตัวอย่าง CSV ข้อมูลการลา
                  </p>
                  <p className="text-xs text-slate-600">
                    ประกอบด้วยคอลัมน์มาตรฐานครบถ้วน (ชื่อหรือ Username, ประเภทการลา, วันที่เริ่ม–สิ้นสุด, วันไม่ติดกัน, ช่วงเวลา, สถานะ และหมายเหตุ)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={exportLeaveCsvTemplate}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl hover:bg-violet-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    ดาวน์โหลดตัวอย่าง CSV ข้อมูลการลา
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCurrentLeavesCsv(existingRequests)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-violet-700" />
                    ส่งออกข้อมูลวันลาปัจจุบัน ({existingRequests.length})
                  </button>
                </div>
              </div>

              {/* Step 2: Upload CSV */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">
                    2. หรืออัปโหลดไฟล์ CSV ข้อมูลการลาจากเครื่อง (สูงสุด 300 รายการต่อครั้ง)
                  </p>
                  {selectedFileName && !importing && (
                    <button
                      type="button"
                      onClick={resetState}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      ล้างไฟล์ที่เลือก
                    </button>
                  )}
                </div>

                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropFile}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-dashed border-violet-300 rounded-xl bg-violet-50/35 hover:bg-violet-50/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-white border border-violet-200 flex items-center justify-center text-violet-800 shrink-0">
                      <Upload className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {selectedFileName
                          ? `ไฟล์ที่เลือก: ${selectedFileName}`
                          : 'คลิกเลือกไฟล์ .csv หรือลากไฟล์ข้อมูลการลามาวางที่นี่'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        รองรับรหัส V/F (พักร้อน), B (ลากิจ), N (เวรเช้า 08.00-16.00), D/ด (เวรดึก 00.00-08.00), ป (ลาป่วย), อ, ค, บ
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 bg-white border border-violet-200 text-violet-900 text-xs font-semibold rounded-lg shrink-0 whitespace-nowrap">
                    เลือกไฟล์ CSV
                  </span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    disabled={importing}
                    onChange={handleFileInputChange}
                    className="sr-only"
                  />
                </label>

                {parseError && (
                  <div className="flex items-start gap-2 p-3 border border-red-200 bg-red-50 rounded-xl text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{parseError}</span>
                  </div>
                )}

                {staffProvisionNotice && (
                  <div className="flex items-start gap-2 p-3 border border-emerald-200 bg-emerald-50 rounded-xl text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                    <span>{staffProvisionNotice}</span>
                  </div>
                )}
              </div>

              {/* Staff Match Status Panel */}
              {parsedResult && parsedResult.staffSummaries.length > 0 && (
                <div className="p-4 border border-slate-200 rounded-xl bg-white space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Users className="w-4 h-4 text-violet-800 shrink-0" />
                      <span>
                        รายชื่อบุคลากรในไฟล์ ({parsedResult.staffSummaries.length} คน · จับคู่แล้ว{' '}
                        {parsedResult.staffSummaries.length - parsedResult.unmatchedStaffNames.length} คน)
                      </span>
                    </div>
                    {parsedResult.unmatchedStaffNames.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={creatingMissingStaff || importing}
                            checked={autoAssignCredentials}
                            onChange={(e) => setAutoAssignCredentials(e.target.checked)}
                            className="w-3.5 h-3.5 accent-violet-900"
                          />
                          <span>ออก Username + รหัสผ่านเริ่มต้น:</span>
                        </label>
                        {autoAssignCredentials && (
                          <input
                            type="text"
                            disabled={creatingMissingStaff || importing}
                            value={defaultStaffPassword}
                            onChange={(e) => setDefaultStaffPassword(e.target.value)}
                            placeholder="รหัสผ่าน (6+ ตัว)"
                            className="w-28 px-2 py-1 text-xs border border-slate-300 rounded-lg font-mono bg-white"
                          />
                        )}
                        <button
                          type="button"
                          disabled={creatingMissingStaff || importing}
                          onClick={handleProvisionMissingStaff}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-xl hover:bg-amber-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-4 h-4" />
                          {creatingMissingStaff
                            ? 'กำลังเพิ่มรายชื่อเข้าสู่ระบบ...'
                            : `เพิ่มบุคลากรที่ยังไม่มีในระบบให้อัตโนมัติ (${parsedResult.unmatchedStaffNames.length} คน)`}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {parsedResult.staffSummaries.map((s) => (
                      <div
                        key={s.name}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                          s.matchedUser
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}
                      >
                        {s.matchedUser ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                        <span>{s.name}</span>
                        <span className="font-mono-nums opacity-75">({s.rowCount})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 3: Options & Preview */}
              {parsedResult && parsedResult.rows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono-nums">
                      <span>
                        ทั้งหมด <strong className="text-slate-900">{parsedResult.summary.total}</strong> รายการ
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700">
                        พร้อมนำเข้า <strong>{parsedResult.summary.ready}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700">
                        วันที่ตรงกัน/หลายรหัสในวันเดียว <strong>{parsedResult.summary.overlap}</strong>
                      </span>
                      {parsedResult.summary.blankSkipped > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            ข้าม (ไม่ระบุรหัส) <strong>{parsedResult.summary.blankSkipped}</strong>
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={parsedResult.summary.errors > 0 ? 'text-red-700' : 'text-slate-500'}>
                        พบข้อผิดพลาด <strong>{parsedResult.summary.errors}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                      {(
                        [
                          { id: 'all', label: 'ทั้งหมด' },
                          { id: 'actionable', label: 'พร้อมนำเข้า' },
                          { id: 'errors', label: `มีปัญหา (${parsedResult.summary.errors})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setRowFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            rowFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Import Behavior Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-slate-200 bg-slate-50/70 rounded-xl text-xs">
                    <div className="flex flex-col gap-2">
                      <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={importing}
                          checked={treatFAsAnnual}
                          onChange={(e) => setTreatFAsAnnual(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        <span>
                          ตีความรหัส <strong>F = ลาพักร้อน (V)</strong> (หากไม่เลือกจะถือเป็น F = ขอหยุดประจำเดือน)
                        </span>
                      </label>
                      <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={importing}
                          checked={deductQuotaBalances}
                          onChange={(e) => setDeductQuotaBalances(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        <span>
                          ตัดยอดวันลาที่ใช้ไปแล้วของบุคลากรอัตโนมัติ (เฉพาะรายการสถานะอนุมัติแล้ว)
                        </span>
                      </label>
                      <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={importing}
                          checked={allowExceedDailyCap}
                          onChange={(e) => setAllowExceedDailyCap(e.target.checked)}
                          className="w-4 h-4 accent-violet-900"
                        />
                        <span>
                          อนุญาตนำเข้าแม้วันนั้นครบโควต้า 3 คน/วัน (เหมาะสำหรับข้อมูลลา/เวรที่จัดตารางไว้แล้ว)
                        </span>
                      </label>
                    </div>

                    {parsedResult.summary.overlap > 0 && (
                      <div className="flex items-center gap-1 p-1 bg-white border border-amber-200 rounded-lg shrink-0">
                        <button
                          type="button"
                          disabled={importing}
                          onClick={() => setOverlapStrategy('skip')}
                          className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            overlapStrategy === 'skip'
                              ? 'bg-violet-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ข้ามวันลาซ้ำ
                        </button>
                        <button
                          type="button"
                          disabled={importing}
                          onClick={() => setOverlapStrategy('import_anyway')}
                          className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            overlapStrategy === 'import_anyway'
                              ? 'bg-violet-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          นำเข้าเพิ่มเติม
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Preview Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="max-h-[320px] overflow-auto">
                      <table className="w-full text-left border-collapse min-w-[880px]">
                        <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-[11px] text-slate-500">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold w-14">แถว</th>
                            <th className="py-2.5 px-3 font-semibold">ผู้ขอลา</th>
                            <th className="py-2.5 px-3 font-semibold">ประเภท / ช่วงเวลา</th>
                            <th className="py-2.5 px-3 font-semibold">วันที่ลา</th>
                            <th className="py-2.5 px-3 font-semibold text-right">จำนวนวัน</th>
                            <th className="py-2.5 px-3 font-semibold">สถานะคำขอ</th>
                            <th className="py-2.5 px-3 font-semibold">สถานะตรวจสอบ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredRows.map((row) => {
                            const isError = row.rowStatus === 'error';
                            const isOverlap = row.rowStatus === 'duplicate_overlap';
                            const isBlank = row.rowStatus === 'blank_type';
                            const ltInfo = LEAVE_TYPE_SHORT_CODES[row.leaveType];
                            const dateDisplay =
                              row.selectedDates.length > 0
                                ? formatRequestDateSummary(
                                    {
                                      startDate: row.startDate,
                                      endDate: row.endDate,
                                      selectedDates: row.selectedDates,
                                    },
                                    3
                                  )
                                : '-';
                            return (
                              <tr key={row.rowNumber} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-mono-nums text-slate-500">
                                  #{row.rowNumber}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-slate-900">
                                    {row.matchedUser?.displayName ||
                                      row.applicantIdentifier ||
                                      '(ไม่ระบุ)'}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                                    {row.matchedUser?.position || 'ไม่พบบัญชีในระบบ'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  {isBlank ? (
                                    <span className="text-slate-400 italic">ไม่ระบุประเภท</span>
                                  ) : (
                                    <>
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${ltInfo.badgeClass}`}
                                        >
                                          {row.rawLeaveTypeCode.toUpperCase() || ltInfo.code}
                                        </span>
                                        <span className="font-medium text-slate-800">
                                          {ltInfo.shortLabel}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {DAY_PORTION_LABELS[row.dayPortion]}
                                      </div>
                                    </>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono-nums text-slate-700">
                                  {dateDisplay}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono-nums font-semibold text-slate-900">
                                  {isBlank ? '-' : `${row.totalDays} วัน`}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700">
                                  {isBlank ? '-' : LEAVE_STATUS_LABELS[row.status]}
                                </td>
                                <td className="py-2.5 px-3">
                                  {isError ? (
                                    <span className="inline-flex items-start gap-1 text-red-700 font-medium">
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>{row.messages.join(' · ')}</span>
                                    </span>
                                  ) : isBlank ? (
                                    <span className="text-slate-500">
                                      {row.messages[0] || 'ข้ามแถวว่าง'}
                                    </span>
                                  ) : isOverlap ? (
                                    <span className="inline-flex items-start gap-1 text-amber-800 font-medium">
                                      <RefreshCw className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>
                                        {row.messages.join(' · ')} —{' '}
                                        {overlapStrategy === 'import_anyway' ? 'จะนำเข้า' : 'จะข้าม'}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-start gap-1 text-emerald-700 font-medium">
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>{row.messages[0] || 'พร้อมนำเข้า'}</span>
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Progress / Result Panel */}
              {importing && progress && (
                <div className="p-4 border border-violet-200 bg-violet-50/50 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-violet-950 gap-3">
                    <span className="truncate">กำลังนำเข้าข้อมูลวันลา: {progress.lastLabel}</span>
                    <span className="font-mono-nums shrink-0">
                      {progress.current} / {progress.total}
                    </span>
                  </div>
                  <div className="h-2 bg-violet-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-violet-800 transition-all duration-150"
                      style={{
                        width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {importReport && (
                <div className="p-4 border border-emerald-200 bg-emerald-50/60 rounded-xl space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>ดำเนินการนำเข้าข้อมูลการลาจาก CSV เสร็จสมบูรณ์</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => exportLeaveCsvImportReport(importReport.results)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ดาวน์โหลดรายงานผลการนำเข้า (.csv)
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-mono-nums text-slate-700">
                    <span>นำเข้าสำเร็จ: <strong>{importReport.createdCount}</strong></span>
                    <span>ข้ามรายการ: <strong>{importReport.skippedCount}</strong></span>
                    <span className={importReport.failedCount > 0 ? 'text-red-700' : ''}>
                      ไม่สำเร็จ: <strong>{importReport.failedCount}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <p className="text-[11px] text-slate-500">
                ระบบจะเชื่อมโยงยอดวันลากับปฏิทินกลุ่มงานและรายงานเมทริกซ์รายเดือนโดยอัตโนมัติ
              </p>
              <div className="flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={importing || creatingMissingStaff}
                  onClick={handleCloseModal}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  ปิดหน้าต่าง
                </button>
                <button
                  type="button"
                  disabled={importing || creatingMissingStaff || !parsedResult || actionableCount === 0}
                  onClick={handleExecuteImport}
                  className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  {importing
                    ? 'กำลังนำเข้าวันลา...'
                    : `ยืนยันนำเข้าวันลา (${actionableCount} รายการ)`}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
