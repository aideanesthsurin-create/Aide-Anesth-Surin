import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PositionSelectField } from './PositionSelectField';
import { StaffAvatar } from './StaffAvatar';
import {
  checkUsernameAvailability,
  normalizeUsername,
  submitSelfRegistrationApplication,
} from '../lib/leaveService';
import {
  DEFAULT_ORG_OPTIONS_CONFIG,
  getAnnualCarryOverCap,
  getDefaultLeaveQuotasForEmployment,
  SCHEMA_LIMITS,
  type DepartmentGroup,
  type DepartmentOrgOptionsConfig,
  type EmploymentType,
  type MemberRegistrationAuthMethod,
} from '../types/anesthesiology';

interface MemberRegistrationModalProps {
  open: boolean;
  onClose: () => void;
  pendingGoogleUser: User | null;
  orgOptions?: DepartmentOrgOptionsConfig;
  onConnectGoogleForRegistration: () => Promise<User | null>;
  onCancelGoogleOnboarding: () => Promise<void>;
  onRegistrationSuccess: (result: {
    uid: string;
    registrationId: string;
    username: string;
    authMethod: MemberRegistrationAuthMethod;
  }) => Promise<void>;
  onSwitchToSignIn?: () => void;
}

const MODAL_EASE = [0.16, 1, 0.3, 1] as const;

export function MemberRegistrationModal({
  open,
  onClose,
  pendingGoogleUser,
  orgOptions = DEFAULT_ORG_OPTIONS_CONFIG,
  onConnectGoogleForRegistration,
  onCancelGoogleOnboarding,
  onRegistrationSuccess,
  onSwitchToSignIn,
}: MemberRegistrationModalProps) {
  const [authMethod, setAuthMethod] = useState<MemberRegistrationAuthMethod>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [position, setPosition] = useState('พยาบาลวิสัญญีปฏิบัติการ');
  const [departmentGroup, setDepartmentGroup] = useState<DepartmentGroup>('nurse_anesthetist');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('civil_servant');
  const [serviceTenureYears, setServiceTenureYears] = useState<number>(1);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [lineUserId, setLineUserId] = useState('');
  const [emailNotifyEnabled, setEmailNotifyEnabled] = useState(true);
  const [lineNotifyEnabled, setLineNotifyEnabled] = useState(true);
  const [note, setNote] = useState('');
  const [acceptedDeclaration, setAcceptedDeclaration] = useState(false);

  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameCheckResult, setUsernameCheckResult] = useState<{
    checkedValue: string;
    available: boolean;
    message: string;
  } | null>(null);

  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showGoogleFallbackHint, setShowGoogleFallbackHint] = useState(false);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [photoFile]);

  function handleSelectPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const hasImageExt = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!allowedTypes.includes(file.type.toLowerCase()) && !hasImageExt) {
      setErrorMsg('รูปโปรไฟล์รองรับเฉพาะไฟล์ JPG, PNG หรือ WEBP เท่านั้น');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('ขนาดไฟล์รูปภาพต้นฉบับต้องไม่เกิน 20 MB');
      return;
    }
    setErrorMsg(null);
    setPhotoFile(file);
  }

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setShowGoogleFallbackHint(false);
    if (pendingGoogleUser) {
      setAuthMethod('google');
      setDisplayName((prev) => prev.trim() || pendingGoogleUser.displayName || '');
      setEmail((prev) => prev.trim() || pendingGoogleUser.email || '');
    }
  }, [open, pendingGoogleUser]);

  async function handleCheckUsername() {
    const cleaned = normalizeUsername(username);
    if (!cleaned) {
      setUsernameCheckResult(null);
      return;
    }
    setCheckingUsername(true);
    try {
      const res = await checkUsernameAvailability(cleaned);
      setUsername(res.normalized);
      setUsernameCheckResult({
        checkedValue: res.normalized,
        available: res.available,
        message: res.available
          ? `ชื่อผู้ใช้งาน "${res.normalized}" สามารถใช้งานได้`
          : res.reason || 'ไม่สามารถใช้ชื่อผู้ใช้งานนี้ได้',
      });
    } finally {
      setCheckingUsername(false);
    }
  }

  async function handleConnectGoogle() {
    setConnectingGoogle(true);
    setErrorMsg(null);
    setShowGoogleFallbackHint(false);
    try {
      const connected = await onConnectGoogleForRegistration();
      if (connected) {
        setAuthMethod('google');
        if (!displayName.trim() && connected.displayName) {
          setDisplayName(connected.displayName);
        }
        if (!email.trim() && connected.email) {
          setEmail(connected.email);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อบัญชี Google ได้'
      );
    } finally {
      setConnectingGoogle(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setShowGoogleFallbackHint(false);

    if (!displayName.trim()) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุล');
      return;
    }
    if (!position.trim()) {
      setErrorMsg('กรุณากรอกตำแหน่งงาน');
      return;
    }
    if (authMethod === 'password') {
      const cleanUname = normalizeUsername(username);
      if (
        cleanUname.length < SCHEMA_LIMITS.USERNAME_MIN ||
        cleanUname.length > SCHEMA_LIMITS.USERNAME_MAX ||
        !SCHEMA_LIMITS.USERNAME_PATTERN.test(cleanUname)
      ) {
        setErrorMsg(
          `ชื่อผู้ใช้งาน (Username) ต้องยาว ${SCHEMA_LIMITS.USERNAME_MIN}–${SCHEMA_LIMITS.USERNAME_MAX} ตัวอักษร และใช้ได้เฉพาะ a-z, 0-9, ., _, -`
        );
        return;
      }
      if (password.length < 6) {
        setErrorMsg('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }
    } else if (!pendingGoogleUser) {
      setErrorMsg('กรุณากดปุ่ม "เชื่อมต่อบัญชี Google" ก่อนส่งแบบฟอร์มการรับสมัคร');
      return;
    }

    if (!acceptedDeclaration) {
      setErrorMsg('กรุณาติ๊กยืนยันคำรับรองข้อมูลบุคลากรก่อนส่งแบบฟอร์ม');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitSelfRegistrationApplication({
        authMethod,
        username,
        password: authMethod === 'password' ? password : '',
        displayName,
        position,
        departmentGroup,
        employmentType,
        serviceTenureYears,
        email,
        phone,
        lineUserId,
        emailNotifyEnabled,
        lineNotifyEnabled,
        note,
        photoFile,
      });

      setPassword('');
      setConfirmPassword('');
      setPhotoFile(null);
      await onRegistrationSuccess({
        ...res,
        authMethod,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'ไม่สามารถส่งแบบฟอร์มสมัครสมาชิกได้';
      setErrorMsg(message);
      if (message.includes('Email/Password')) {
        setShowGoogleFallbackHint(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: MODAL_EASE }}
            className="w-full max-w-2xl bg-white border border-violet-200/80 rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-5 bg-gradient-to-r from-violet-950 via-purple-900 to-violet-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5 text-violet-100" />
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-bold">
                    แบบฟอร์มการรับสมัครสมาชิกบุคลากร
                  </h2>
                  <p className="text-[11px] sm:text-xs text-violet-200">
                    กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ · ยื่นข้อมูลเพื่อเปิดใช้งานระบบจองวันลาออนไลน์
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-violet-200 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer shrink-0"
                aria-label="ปิดแบบฟอร์มรับสมัครสมาชิก"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-7 space-y-6">
              {/* Step 1: Auth Method */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-violet-900 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    ส่วนที่ 1 · ช่องทางเข้าสู่ระบบที่ต้องการสมัคร
                  </h3>
                  {onSwitchToSignIn && !pendingGoogleUser && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSwitchToSignIn();
                      }}
                      className="text-xs font-semibold text-violet-800 hover:underline cursor-pointer"
                    >
                      มีบัญชีอยู่แล้ว? เข้าสู่ระบบ
                    </button>
                  )}
                </div>

                {pendingGoogleUser ? (
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        เชื่อมต่อบัญชี Google เรียบร้อยแล้ว
                      </p>
                      <p className="text-xs text-emerald-800">
                        {pendingGoogleUser.displayName || 'ผู้สมัครใหม่'} ({pendingGoogleUser.email})
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        กรุณากรอกข้อมูลบุคลากรในส่วนที่ 2–4 ด้านล่างให้ครบถ้วนเพื่อส่งใบสมัครสมาชิก
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCancelGoogleOnboarding}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer shrink-0 self-start sm:self-center"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      เปลี่ยนบัญชี
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-violet-50 border border-violet-200/70 rounded-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod('password');
                          setErrorMsg(null);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                          authMethod === 'password'
                            ? 'bg-white text-violet-900 shadow-xs'
                            : 'text-slate-600 hover:text-violet-900'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        สมัครด้วย Username / รหัสผ่าน
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod('google');
                          setErrorMsg(null);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                          authMethod === 'google'
                            ? 'bg-white text-violet-900 shadow-xs'
                            : 'text-slate-600 hover:text-violet-900'
                        }`}
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        สมัครด้วยบัญชี Google
                      </button>
                    </div>

                    {authMethod === 'google' && (
                      <div className="bg-violet-50/70 border border-violet-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-slate-700 leading-relaxed">
                          เชื่อมต่อบัญชี Google ของท่านก่อน เพื่อดึงชื่อและอีเมลมายืนยันการรับสมัครสมาชิก
                        </p>
                        <button
                          type="button"
                          disabled={connectingGoogle}
                          onClick={handleConnectGoogle}
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-xs font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 disabled:opacity-60 cursor-pointer shrink-0"
                        >
                          <LogIn className="w-4 h-4" />
                          {connectingGoogle ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อบัญชี Google'}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* Username + Password fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className={authMethod === 'google' ? 'sm:col-span-2' : 'sm:col-span-2'}>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ชื่อผู้ใช้งาน (Username){' '}
                      {authMethod === 'password' ? (
                        <span className="text-red-600">*</span>
                      ) : (
                        <span className="text-slate-400 font-normal">(ไม่บังคับ — ใช้เข้าสู่ระบบแบบลัด)</span>
                      )}
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <UserIcon className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required={authMethod === 'password'}
                          maxLength={SCHEMA_LIMITS.USERNAME_MAX}
                          value={username}
                          onChange={(e) => {
                            setUsername(e.target.value);
                            setUsernameCheckResult(null);
                          }}
                          onBlur={() => {
                            if (username.trim().length >= SCHEMA_LIMITS.USERNAME_MIN) {
                              handleCheckUsername();
                            }
                          }}
                          placeholder="เช่น nicha.w หรือ anesth_01 (a-z, 0-9, ., _, -)"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={checkingUsername || !username.trim()}
                        onClick={handleCheckUsername}
                        className="min-h-[44px] px-4 py-2 bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {checkingUsername ? 'กำลังตรวจ...' : 'ตรวจสอบชื่อซ้ำ'}
                      </button>
                    </div>
                    {usernameCheckResult && (
                      <p
                        className={`text-[11px] mt-1.5 flex items-center gap-1 font-medium ${
                          usernameCheckResult.available ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {usernameCheckResult.available ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{usernameCheckResult.message}</span>
                      </p>
                    )}
                  </div>

                  {authMethod === 'password' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          ตั้งรหัสผ่าน <span className="text-red-600">*</span>
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="อย่างน้อย 6 ตัวอักษร"
                            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          ยืนยันรหัสผ่าน <span className="text-red-600">*</span>
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="กรอกรหัสผ่านซ้ำอีกครั้ง"
                            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </section>

              {/* Step 2: Staff Info */}
              <section className="space-y-3.5 pt-4 border-t border-violet-100">
                <h3 className="text-xs font-bold uppercase tracking-wide text-violet-900 flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  ส่วนที่ 2 · ข้อมูลบุคลากรและสังกัด
                </h3>

                {/* Profile Photo Picker */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 bg-violet-50/50 border border-violet-200/70 rounded-2xl">
                  <StaffAvatar
                    photoUrl={photoPreviewUrl || pendingGoogleUser?.photoURL || ''}
                    name={displayName || 'สมาชิกใหม่'}
                    size="xl"
                    className="mx-auto sm:mx-0 shadow-xs"
                  />
                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        รูปโปรไฟล์ส่วนตัว (ไม่บังคับ — อัปโหลดภายหลังได้)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        รองรับ JPG, PNG หรือ WEBP (ระบบปรับขนาดให้อัตโนมัติ) · ใช้แสดงบนรายชื่อและคำขออนุมัติ
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-white hover:bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-xl cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{photoFile ? 'เปลี่ยนรูปโปรไฟล์' : 'เลือกรูปโปรไฟล์'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleSelectPhoto}
                          className="sr-only"
                        />
                      </label>
                      {photoFile && (
                        <button
                          type="button"
                          onClick={() => setPhotoFile(null)}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบรูป
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ชื่อ-นามสกุล (พร้อมคำนำหน้า) <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.NAME_MAX}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="เช่น พว.ณิชาภา วงศ์สุรินทร์"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ตำแหน่ง <span className="text-red-600">*</span>
                    </label>
                    <PositionSelectField
                      value={position}
                      onChange={setPosition}
                      positions={orgOptions.positions}
                      inputClassName="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      กลุ่มงาน / สายงาน
                    </label>
                    <select
                      value={departmentGroup}
                      onChange={(e) => setDepartmentGroup(e.target.value as DepartmentGroup)}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    >
                      {orgOptions.departmentGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ประเภทการจ้าง
                    </label>
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    >
                      {orgOptions.employmentTypes.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      อายุราชการ / อายุงานปัจจุบัน (ปี)
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={serviceTenureYears}
                        onChange={(e) =>
                          setServiceTenureYears(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                        }
                        className="w-28 min-h-[44px] px-3.5 py-2 bg-white border border-violet-200 rounded-xl text-sm font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                      />
                      {(() => {
                        const preview = getDefaultLeaveQuotasForEmployment(
                          employmentType,
                          serviceTenureYears
                        );
                        return (
                          <div className="flex-1 min-w-[240px] text-xs text-violet-950 bg-violet-50 border border-violet-200/70 rounded-xl px-3.5 py-2 space-y-0.5">
                            <p className="font-semibold tabular-nums">
                              เกณฑ์เริ่มต้น ({preview.trackShortLabel}): ป่วย {preview.sickQuota} วัน · กิจ{' '}
                              {preview.personalQuota} วัน · พักผ่อน 10 วัน (สะสมรวมสูงสุด{' '}
                              {getAnnualCarryOverCap(serviceTenureYears, employmentType)} วัน)
                            </p>
                            <p className="text-[11px] text-slate-600">
                              ฝ่ายบุคคลจะตรวจยืนยันและปรับวันลาสะสมยกมาให้อัตโนมัติหลังรับเข้าทะเบียน
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </section>

              {/* Step 3: Contact & Notifications */}
              <section className="space-y-3.5 pt-4 border-t border-violet-100">
                <h3 className="text-xs font-bold uppercase tracking-wide text-violet-900 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  ส่วนที่ 3 · ช่องทางติดต่อส่วนตัว (แยกจัดเก็บเฉพาะบุคคลและ HR)
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      อีเมลรับแจ้งผลอนุมัติ
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-violet-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        maxLength={SCHEMA_LIMITS.EMAIL_MAX}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@hospital.go.th"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เบอร์โทรศัพท์ติดต่อ
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-violet-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        maxLength={SCHEMA_LIMITS.PHONE_MAX}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="08x-xxx-xxxx"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      LINE User ID (ถ้ามี)
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.LINE_ID_MAX}
                      value={lineUserId}
                      onChange={(e) => setLineUserId(e.target.value)}
                      placeholder="ระบุสำหรับแจ้งเตือน LINE"
                      className="w-full min-h-[44px] px-3 py-2 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailNotifyEnabled}
                      onChange={(e) => setEmailNotifyEnabled(e.target.checked)}
                      className="w-4 h-4 rounded accent-violet-800"
                    />
                    <span>รับแจ้งเตือนผลอนุมัติทางอีเมล</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lineNotifyEnabled}
                      onChange={(e) => setLineNotifyEnabled(e.target.checked)}
                      className="w-4 h-4 rounded accent-violet-800"
                    />
                    <span>รับแจ้งเตือนผ่าน LINE Official</span>
                  </label>
                </div>
              </section>

              {/* Step 4: Note & Confirmation */}
              <section className="space-y-3.5 pt-4 border-t border-violet-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หมายเหตุถึงฝ่ายบุคคล / หัวหน้างาน (ไม่บังคับ)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={SCHEMA_LIMITS.NOTE_MAX}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="เช่น วันลาพักผ่อนสะสมยกมาจากปีงบประมาณก่อน หรือปฏิบัติงานห้องผ่าตัดหลัก / ห้องคลอด"
                    className="w-full px-3.5 py-2.5 bg-white border border-violet-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </div>

                <label className="flex items-start gap-2.5 bg-violet-50/60 border border-violet-200/80 rounded-2xl p-3.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedDeclaration}
                    onChange={(e) => setAcceptedDeclaration(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded accent-violet-800 shrink-0"
                  />
                  <span className="leading-relaxed">
                    ข้าพเจ้ายืนยันว่าข้อมูลที่กรอกในแบบฟอร์มการรับสมัครสมาชิกเป็นความจริง
                    และปฏิบัติงานในสังกัดกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์
                    (สิทธิ์เริ่มต้นเป็น <strong>เจ้าหน้าที่</strong> และฝ่ายบุคคลจะตรวจสอบข้อมูลยืนยันให้ภายหลัง)
                  </span>
                </label>
              </section>

              {errorMsg && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs text-red-800 font-medium leading-relaxed">
                    {errorMsg}
                  </p>
                  {showGoogleFallbackHint && (
                    <button
                      type="button"
                      disabled={connectingGoogle}
                      onClick={handleConnectGoogle}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      {connectingGoogle
                        ? 'กำลังเชื่อมต่อบัญชี Google...'
                        : 'สลับไปสมัครด้วยบัญชี Google แทนทันที'}
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-violet-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 bg-gradient-to-r from-violet-900 via-purple-800 to-violet-800 text-white text-sm font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting ? 'กำลังส่งแบบฟอร์มสมัครสมาชิก...' : 'ส่งแบบฟอร์มสมัครสมาชิก'}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
