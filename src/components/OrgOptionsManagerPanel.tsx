import { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { saveDepartmentOrgOptions } from '../lib/leaveService';
import {
  DEFAULT_ORG_OPTIONS_CONFIG,
  type DepartmentOrgOptionsConfig,
  type OrgOptionItem,
} from '../types/anesthesiology';

interface OrgOptionsManagerPanelProps {
  orgOptions: DepartmentOrgOptionsConfig;
  actorName?: string;
  onSaved?: () => void;
}

export function OrgOptionsManagerPanel({
  orgOptions,
  actorName,
  onSaved,
}: OrgOptionsManagerPanelProps) {
  const [departmentGroups, setDepartmentGroups] = useState<OrgOptionItem[]>(
    orgOptions.departmentGroups
  );
  const [positions, setPositions] = useState<string[]>(orgOptions.positions);
  const [employmentTypes, setEmploymentTypes] = useState<OrgOptionItem[]>(
    orgOptions.employmentTypes
  );

  const [newDeptLabel, setNewDeptLabel] = useState('');
  const [newPositionLabel, setNewPositionLabel] = useState('');
  const [newEmpLabel, setNewEmpLabel] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDepartmentGroups(
      orgOptions.departmentGroups.length > 0
        ? orgOptions.departmentGroups
        : DEFAULT_ORG_OPTIONS_CONFIG.departmentGroups
    );
    setPositions(
      orgOptions.positions.length > 0
        ? orgOptions.positions
        : DEFAULT_ORG_OPTIONS_CONFIG.positions
    );
    setEmploymentTypes(
      orgOptions.employmentTypes.length > 0
        ? orgOptions.employmentTypes
        : DEFAULT_ORG_OPTIONS_CONFIG.employmentTypes
    );
  }, [orgOptions]);

  function makeSlugId(prefix: string): string {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  }

  function handleAddDept() {
    const label = newDeptLabel.trim();
    if (!label) return;
    if (departmentGroups.some((g) => g.label.trim().toLowerCase() === label.toLowerCase())) {
      setFeedback({ type: 'err', text: `มีสายงาน "${label}" อยู่ในรายการแล้ว` });
      return;
    }
    if (departmentGroups.length >= 30) {
      setFeedback({ type: 'err', text: 'เพิ่มสายงานได้สูงสุด 30 รายการ' });
      return;
    }
    setDepartmentGroups((prev) => [...prev, { id: makeSlugId('dept'), label }]);
    setNewDeptLabel('');
    setFeedback(null);
  }

  function handleAddPosition() {
    const label = newPositionLabel.trim();
    if (!label) return;
    if (positions.some((p) => p.trim().toLowerCase() === label.toLowerCase())) {
      setFeedback({ type: 'err', text: `มีตำแหน่ง "${label}" อยู่ในรายการแล้ว` });
      return;
    }
    if (positions.length >= 60) {
      setFeedback({ type: 'err', text: 'เพิ่มตำแหน่งได้สูงสุด 60 รายการ' });
      return;
    }
    setPositions((prev) => [...prev, label]);
    setNewPositionLabel('');
    setFeedback(null);
  }

  function handleAddEmpType() {
    const label = newEmpLabel.trim();
    if (!label) return;
    if (employmentTypes.some((e) => e.label.trim().toLowerCase() === label.toLowerCase())) {
      setFeedback({ type: 'err', text: `มีประเภทการจ้าง "${label}" อยู่ในรายการแล้ว` });
      return;
    }
    if (employmentTypes.length >= 30) {
      setFeedback({ type: 'err', text: 'เพิ่มประเภทการจ้างได้สูงสุด 30 รายการ' });
      return;
    }
    setEmploymentTypes((prev) => [...prev, { id: makeSlugId('emp'), label }]);
    setNewEmpLabel('');
    setFeedback(null);
  }

  async function handleSaveAll() {
    setSaving(true);
    setFeedback(null);
    try {
      await saveDepartmentOrgOptions(
        {
          departmentGroups,
          positions,
          employmentTypes,
          updatedByName: actorName || 'ผู้ดูแลระบบ',
        },
        actorName
      );
      setFeedback({
        type: 'ok',
        text: 'บันทึกสายงาน ตำแหน่ง และประเภทการจ้างเรียบร้อยแล้ว — อัปเดตในแบบฟอร์มทั้งหมดทันที',
      });
      onSaved?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกตัวเลือกองค์กรได้',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleResetDefaults() {
    setDepartmentGroups(DEFAULT_ORG_OPTIONS_CONFIG.departmentGroups);
    setPositions(DEFAULT_ORG_OPTIONS_CONFIG.positions);
    setEmploymentTypes(DEFAULT_ORG_OPTIONS_CONFIG.employmentTypes);
    setFeedback(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            จัดการประเภทบุคลากร · สายงาน · ตำแหน่ง
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            เพิ่ม แก้ไข หรือลบรายการ เพื่อนำไปแสดงเป็นตัวเลือกในหน้าสมัครสมาชิก ฟอร์มเพิ่ม/แก้ไขบุคลากร และข้อมูลส่วนตัว
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ค่ามาตรฐาน
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-violet-900 hover:bg-violet-800 disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลงทั้งหมด'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Column 1: สายงาน */}
        <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-violet-800" />
              1. สายงาน ({departmentGroups.length})
            </h4>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              maxLength={120}
              value={newDeptLabel}
              onChange={(e) => setNewDeptLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddDept();
                }
              }}
              placeholder="เพิ่มสายงาน เช่น พยาบาลเฉพาะทาง"
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
            />
            <button
              type="button"
              onClick={handleAddDept}
              className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่ม
            </button>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 flex-1">
            {departmentGroups.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5"
              >
                <input
                  type="text"
                  maxLength={120}
                  value={item.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDepartmentGroups((prev) =>
                      prev.map((g, i) => (i === idx ? { ...g, label: val } : g))
                    );
                  }}
                  aria-label={`ชื่อสายงาน ${idx + 1}`}
                  className="flex-1 min-w-0 text-xs font-medium text-slate-900 bg-transparent focus:outline-none py-1"
                />
                <button
                  type="button"
                  disabled={departmentGroups.length <= 1}
                  onClick={() =>
                    setDepartmentGroups((prev) => prev.filter((_, i) => i !== idx))
                  }
                  title="ลบสายงานนี้"
                  className="p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 rounded-lg cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: ตำแหน่ง */}
        <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-violet-800" />
              2. ตำแหน่ง ({positions.length})
            </h4>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              maxLength={120}
              value={newPositionLabel}
              onChange={(e) => setNewPositionLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPosition();
                }
              }}
              placeholder="เพิ่มตำแหน่ง เช่น พยาบาลวิชาชีพ..."
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
            />
            <button
              type="button"
              onClick={handleAddPosition}
              className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่ม
            </button>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 flex-1">
            {positions.map((pos, idx) => (
              <div
                key={`pos_${idx}`}
                className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5"
              >
                <input
                  type="text"
                  maxLength={120}
                  value={pos}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPositions((prev) => prev.map((p, i) => (i === idx ? val : p)));
                  }}
                  aria-label={`ชื่อตำแหน่ง ${idx + 1}`}
                  className="flex-1 min-w-0 text-xs font-medium text-slate-900 bg-transparent focus:outline-none py-1"
                />
                <button
                  type="button"
                  disabled={positions.length <= 1}
                  onClick={() => setPositions((prev) => prev.filter((_, i) => i !== idx))}
                  title="ลบตำแหน่งนี้"
                  className="p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 rounded-lg cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Column 3: ประเภทบุคลากร / ประเภทการจ้าง */}
        <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-violet-800" />
              3. ประเภทบุคลากร ({employmentTypes.length})
            </h4>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              maxLength={120}
              value={newEmpLabel}
              onChange={(e) => setNewEmpLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddEmpType();
                }
              }}
              placeholder="เพิ่มประเภทบุคลากร เช่น ลูกจ้างชั่วคราว"
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
            />
            <button
              type="button"
              onClick={handleAddEmpType}
              className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่ม
            </button>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 flex-1">
            {employmentTypes.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5"
              >
                <input
                  type="text"
                  maxLength={120}
                  value={item.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmploymentTypes((prev) =>
                      prev.map((emp, i) => (i === idx ? { ...emp, label: val } : emp))
                    );
                  }}
                  aria-label={`ชื่อประเภทการจ้าง ${idx + 1}`}
                  className="flex-1 min-w-0 text-xs font-medium text-slate-900 bg-transparent focus:outline-none py-1"
                />
                <button
                  type="button"
                  disabled={employmentTypes.length <= 1}
                  onClick={() =>
                    setEmploymentTypes((prev) => prev.filter((_, i) => i !== idx))
                  }
                  title="ลบประเภทการจ้างนี้"
                  className="p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 rounded-lg cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
