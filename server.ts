import crypto from 'crypto';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseWebConfig(): FirebaseConfigFile {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigFile;
    }
  } catch {
    // Fallback handled gracefully
  }
  return {};
}

const firebaseWebConfig = loadFirebaseWebConfig();
const BOOTSTRAP_ADMIN_EMAIL = 'aideanesthsurin@gmail.com';

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<VerifiedAuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096 || !firebaseWebConfig.apiKey) {
    return null;
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) {
      return null;
    }
    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) {
      return null;
    }

    const isEmailVerified = Boolean(user.emailVerified);
    const hasPasswordProvider = Boolean(
      user.providerUserInfo?.some((provider) => provider.providerId === 'password')
    );

    if (!isEmailVerified) {
      if (!hasPasswordProvider) {
        return null;
      }
      const projectId = firebaseWebConfig.projectId;
      const dbId = firebaseWebConfig.firestoreDatabaseId || '(default)';
      if (!projectId) return null;
      const profileCheck = await fetch(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(user.localId)}`,
        { headers: { Authorization: `Bearer ${idToken}` } }
      );
      if (!profileCheck.ok) {
        return null;
      }
    }

    return {
      uid: user.localId,
      email: user.email || '',
      emailVerified: isEmailVerified,
      idToken,
    };
  } catch {
    return null;
  }
}

async function isPrivilegedCaller(caller: VerifiedAuthUser): Promise<boolean> {
  if (caller.emailVerified && caller.email === BOOTSTRAP_ADMIN_EMAIL) {
    return true;
  }
  const projectId = firebaseWebConfig.projectId;
  const dbId = firebaseWebConfig.firestoreDatabaseId || '(default)';
  if (!projectId) return false;

  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(caller.uid)}`,
      {
        headers: { Authorization: `Bearer ${caller.idToken}` },
      }
    );
    if (userResp.ok) {
      const docData = (await userResp.json()) as {
        fields?: { role?: { stringValue?: string } };
      };
      const role = docData.fields?.role?.stringValue || 'staff';
      if (role === 'supervisor' || role === 'hr' || role === 'admin') {
        return true;
      }
    }

    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(caller.uid)}`,
      {
        headers: { Authorization: `Bearer ${caller.idToken}` },
      }
    );
    return adminResp.ok;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

const LEAVE_TYPE_TH: Record<string, string> = {
  off_day: 'F = หยุด (ขอหยุดประจำเดือน)',
  annual: 'V = ลาพักผ่อนประจำปี',
  personal: 'B = ลากิจส่วนตัว',
  single_morning: 'N = เวรเช้าเดียว (08.00–16.00 น.)',
  night_shift: 'ด = เวรเวลา (00.00–08.00 น.)',
  sick: 'ป = ลาป่วย',
  maternity: 'ค = ลาคลอดบุตร',
  training: 'อ = ลาไปศึกษา ฝึกอบรม ดูงาน',
  ordination: 'บ = ลาอุปสมบท / ประกอบพิธีฮัจญ์',
};

const DEPT_GROUP_TH: Record<string, string> = {
  anesthesiologist: 'วิสัญญีแพทย์',
  nurse_anesthetist: 'พยาบาลวิสัญญี',
  support_staff: 'เจ้าหน้าที่สนับสนุน',
};

const STATUS_TH: Record<string, string> = {
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
};

async function dispatchEmailNotification(params: {
  toEmail: string;
  recipientName: string;
  leaveTypeLabel: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  statusLabel: string;
  reviewerName: string;
  supervisorNote: string;
}): Promise<{ sent: boolean; detail: string }> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'noreply@surinhospital.go.th';

  if (!params.toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.toEmail)) {
    return { sent: false, detail: 'ไม่พบอีเมลผู้รับที่ถูกต้อง' };
  }

  if (!smtpHost || !smtpUser || !smtpPass) {
    return {
      sent: false,
      detail: 'บันทึกคำสั่งแจ้งเตือนอีเมลแล้ว (ยังไม่ได้ตั้งค่า SMTP_HOST / SMTP_USER / SMTP_PASS ใน Secrets)',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });

    const subject = `[กลุ่มงานวิสัญญี รพ.สุรินทร์] แจ้งผลการพิจารณาวันลา: ${params.statusLabel}`;
    const safeName = escapeHtml(params.recipientName);
    const safeLeave = escapeHtml(params.leaveTypeLabel);
    const safeDates = escapeHtml(`${params.startDate} ถึง ${params.endDate} (${params.totalDays} วันทำการ)`);
    const safeStatus = escapeHtml(params.statusLabel);
    const safeReviewer = escapeHtml(params.reviewerName);
    const safeNote = escapeHtml(params.supervisorNote || '-');

    await transporter.sendMail({
      from: smtpFrom,
      to: params.toEmail,
      subject,
      text:
        `เรียน ${params.recipientName}\n\n` +
        `คำขอลาของคุณได้รับการพิจารณาเรียบร้อยแล้ว\n` +
        `ประเภทการลา: ${params.leaveTypeLabel}\n` +
        `ช่วงวันที่ลา: ${params.startDate} ถึง ${params.endDate} (${params.totalDays} วันทำการ)\n` +
        `ผลการพิจารณา: ${params.statusLabel}\n` +
        `ผู้พิจารณา: ${params.reviewerName}\n` +
        `หมายเหตุ: ${params.supervisorNote || '-'}\n\n` +
        `กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์`,
      html: `
        <div style="font-family: 'Noto Sans Thai', sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #ddd6fe; border-radius: 14px; padding: 24px; color: #0f172a; background: #faf8ff;">
          <h2 style="margin: 0 0 8px; font-size: 18px; color: #5b21b6;">กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์</h2>
          <p style="margin: 0 0 20px; font-size: 14px; color: #475569;">แจ้งผลการพิจารณาคำขออนุญาตลาปฏิบัติงาน</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr><td style="padding: 8px 0; color: #64748b;">ผู้ยื่นคำขอ</td><td style="padding: 8px 0; font-weight: 600;">${safeName}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">ประเภทการลา</td><td style="padding: 8px 0;">${safeLeave}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">วันที่ลา</td><td style="padding: 8px 0;">${safeDates}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">สถานะ</td><td style="padding: 8px 0; font-weight: 700;">${safeStatus}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">ผู้พิจารณา</td><td style="padding: 8px 0;">${safeReviewer}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">หมายเหตุ</td><td style="padding: 8px 0;">${safeNote}</td></tr>
          </table>
        </div>
      `,
    });

    return { sent: true, detail: `ส่งอีเมลไปยัง ${params.toEmail} สำเร็จ` };
  } catch (err) {
    return {
      sent: false,
      detail: `ส่งอีเมลไม่สำเร็จ: ${err instanceof Error ? err.message : 'SMTP error'}`,
    };
  }
}

async function dispatchLineNotification(params: {
  lineUserId: string;
  message: string;
}): Promise<{ sent: boolean; detail: string }> {
  const channelToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const targetId = params.lineUserId.trim() || process.env.LINE_DEFAULT_TARGET_ID?.trim() || '';
  const notifyToken = process.env.LINE_NOTIFY_TOKEN?.trim();

  if (channelToken && targetId) {
    try {
      const response = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${channelToken}`,
        },
        body: JSON.stringify({
          to: targetId,
          messages: [{ type: 'text', text: params.message.slice(0, 1800) }],
        }),
      });
      if (response.ok) {
        return { sent: true, detail: 'ส่งแจ้งเตือนผ่าน LINE Messaging API สำเร็จ' };
      }
      const errText = await response.text();
      return { sent: false, detail: `LINE Messaging API error (${response.status}): ${errText.slice(0, 120)}` };
    } catch (err) {
      return {
        sent: false,
        detail: `เชื่อมต่อ LINE Messaging API ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Network error'}`,
      };
    }
  }

  if (notifyToken) {
    try {
      const formBody = new URLSearchParams({ message: params.message.slice(0, 1000) });
      const response = await fetch('https://notify-api.line.me/api/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Bearer ${notifyToken}`,
        },
        body: formBody.toString(),
      });
      if (response.ok) {
        return { sent: true, detail: 'ส่งแจ้งเตือนผ่าน LINE Notify สำเร็จ' };
      }
      return { sent: false, detail: `LINE Notify error (${response.status})` };
    } catch (err) {
      return {
        sent: false,
        detail: `เชื่อมต่อ LINE Notify ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Network error'}`,
      };
    }
  }

  return {
    sent: false,
    detail: 'บันทึกข้อความแจ้งเตือน LINE แล้ว (รอตั้งค่า LINE_CHANNEL_ACCESS_TOKEN หรือ LINE_NOTIFY_TOKEN ใน Secrets)',
  };
}

function detectFileSignature(
  buf: Buffer
): { ext: 'jpg' | 'png' | 'webp' | 'pdf'; mime: string } | null {
  if (buf.length < 12) return null;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { ext: 'pdf', mime: 'application/pdf' };
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    const lineConfigured = Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN || process.env.LINE_NOTIFY_TOKEN);
    res.json({
      ok: true,
      channels: {
        emailConfigured,
        lineConfigured,
      },
    });
  });

  // Secure attachment upload (max 2MB decoded, JPG/PNG/PDF signature verified)
  app.post('/api/attachments', express.json({ limit: '4mb' }), async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: please sign in' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const originalName = sanitizeSingleLine(body.fileName, 140) || 'document';
    const base64Raw = typeof body.base64Data === 'string' ? body.base64Data : '';
    const cleanedBase64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;

    if (!cleanedBase64 || cleanedBase64.length > 3_200_000) {
      res.status(400).json({ error: 'ไฟล์แนบต้องมีขนาดไม่เกิน 2 MB' });
      return;
    }

    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'ขนาดไฟล์เกินขีดจำกัด 2 MB หรือไฟล์เสียหาย' });
      return;
    }

    const detected = detectFileSignature(buffer);
    if (!detected) {
      res.status(400).json({ error: 'รองรับเฉพาะไฟล์ JPG, PNG หรือ PDF ที่ถูกต้องเท่านั้น' });
      return;
    }

    const safeId = `att_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    const safeFilename = `${safeId}.${detected.ext}`;
    const resolvedPath = path.resolve(UPLOAD_DIR, safeFilename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload target' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    const metaPath = path.resolve(UPLOAD_DIR, `${safeId}.meta.json`);
    if (metaPath.startsWith(UPLOAD_DIR + path.sep)) {
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ ownerUid: caller.uid, uploadedAt: new Date().toISOString() })
      );
    }
    res.json({
      ok: true,
      name: originalName,
      url: `/api/attachments/${safeFilename}`,
      mimeType: detected.mime,
      size: buffer.length,
    });
  });

  // Authenticated attachment download with owner/RBAC authorization, path confinement & nosniff
  app.get('/api/attachments/:filename', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const filename = req.params.filename || '';
    if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp|pdf)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid attachment filename' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'ไม่พบไฟล์เอกสารแนบ' });
      return;
    }

    const fileBase = filename.replace(/\.(jpg|png|webp|pdf)$/, '');
    const metaPath = path.resolve(UPLOAD_DIR, `${fileBase}.meta.json`);
    let ownerUid: string | null = null;
    if (metaPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { ownerUid?: string };
        ownerUid = meta.ownerUid || null;
      } catch {
        ownerUid = null;
      }
    }

    const isOwner = ownerUid !== null && ownerUid === caller.uid;
    if (!isOwner && !(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: ไม่มีสิทธิ์เข้าถึงเอกสารของผู้อื่น' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    fs.createReadStream(resolvedPath).pipe(res);
  });

  // Privileged PR News & Activity Album image upload (max 3MB JPG/PNG/WEBP)
  app.post('/api/media', express.json({ limit: '5mb' }), async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: please sign in' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const originalName = sanitizeSingleLine(body.fileName, 140) || 'photo';
    const base64Raw = typeof body.base64Data === 'string' ? body.base64Data : '';
    const cleanedBase64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;

    if (!cleanedBase64 || cleanedBase64.length > 4_400_000) {
      res.status(400).json({ error: 'รูปภาพต้องมีขนาดไม่เกิน 3 MB' });
      return;
    }

    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'ขนาดรูปภาพเกินขีดจำกัด 3 MB หรือไฟล์เสียหาย' });
      return;
    }

    const detected = detectFileSignature(buffer);
    if (!detected || detected.ext === 'pdf') {
      res.status(400).json({ error: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น' });
      return;
    }

    const safeId = `media_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    const safeFilename = `${safeId}.${detected.ext}`;
    const resolvedPath = path.resolve(UPLOAD_DIR, safeFilename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid media target' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.json({
      ok: true,
      name: originalName,
      url: `/api/media/${safeFilename}`,
      mimeType: detected.mime,
      size: buffer.length,
    });
  });

  // Public read-only serving for published PR News & Activity Album images
  app.get('/api/media/:filename', (req, res) => {
    const filename = req.params.filename || '';
    if (!/^media_[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media filename' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'ไม่พบรูปภาพกิจกรรม' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(resolvedPath).pipe(res);
  });

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/notify-leave-status', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: missing or unverified Firebase ID token' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const status = sanitizeSingleLine(body.status, 20);
    if (status !== 'approved' && status !== 'rejected') {
      res.status(400).json({ error: 'Invalid status: must be approved or rejected' });
      return;
    }

    const recipientName = sanitizeSingleLine(body.recipientName, 120) || 'เจ้าหน้าที่';
    const recipientEmail = sanitizeSingleLine(body.recipientEmail, 160);
    const recipientLineUserId = sanitizeSingleLine(body.recipientLineUserId, 128);
    const leaveType = sanitizeSingleLine(body.leaveType, 40);
    const leaveTypeLabelOverride = sanitizeSingleLine(body.leaveTypeLabelOverride, 200);
    const startDate = sanitizeSingleLine(body.startDate, 20);
    const endDate = sanitizeSingleLine(body.endDate, 20);
    const totalDays = Number(body.totalDays);
    const reviewerName = sanitizeSingleLine(body.reviewerName, 120) || caller.email;
    const supervisorNote = sanitizeSingleLine(body.supervisorNote, 300);
    const notifyEmail = Boolean(body.notifyEmail);
    const notifyLine = Boolean(body.notifyLine);

    if (!Number.isFinite(totalDays) || totalDays <= 0 || totalDays > 180) {
      res.status(400).json({ error: 'Invalid totalDays' });
      return;
    }

    const leaveTypeLabel = leaveTypeLabelOverride || LEAVE_TYPE_TH[leaveType] || 'ลาราชการ';
    const statusLabel = STATUS_TH[status] || status;

    let emailResult = { sent: false, detail: 'ผู้ขอไม่ได้เปิดรับแจ้งเตือนอีเมล' };
    if (notifyEmail) {
      emailResult = await dispatchEmailNotification({
        toEmail: recipientEmail,
        recipientName,
        leaveTypeLabel,
        startDate,
        endDate,
        totalDays,
        statusLabel,
        reviewerName,
        supervisorNote,
      });
    }

    let lineResult = { sent: false, detail: 'ผู้ขอไม่ได้เปิดรับแจ้งเตือน LINE' };
    if (notifyLine) {
      const lineMessage =
        `\n[กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
        `ผลการพิจารณาวันลา: ${statusLabel}\n` +
        `ผู้ยื่นคำขอ: ${recipientName}\n` +
        `ประเภท: ${leaveTypeLabel}\n` +
        `วันที่: ${startDate} ถึง ${endDate} (${totalDays} วัน)\n` +
        `ผู้อนุมัติ: ${reviewerName}` +
        (supervisorNote ? `\nหมายเหตุ: ${supervisorNote}` : '');
      lineResult = await dispatchLineNotification({
        lineUserId: recipientLineUserId,
        message: lineMessage,
      });
    }

    res.json({
      ok: true,
      emailSent: emailResult.sent,
      lineSent: lineResult.sent,
      details: [emailResult.detail, lineResult.detail].join(' | '),
    });
  });

  app.post('/api/notify-daily-summary', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const dateLabel = sanitizeSingleLine(body.dateLabel, 40) || new Date().toISOString().slice(0, 10);
    const totalStaff = Math.max(0, Math.min(500, Number(body.totalStaff) || 0));
    const rawList = Array.isArray(body.onLeaveList) ? body.onLeaveList.slice(0, 50) : [];

    const lines = rawList.map((item, idx) => {
      const rec = item as Record<string, unknown>;
      const name = sanitizeSingleLine(rec.applicantName, 80) || 'เจ้าหน้าที่';
      const grp = DEPT_GROUP_TH[sanitizeSingleLine(rec.departmentGroup, 40)] || '';
      const lv = LEAVE_TYPE_TH[sanitizeSingleLine(rec.leaveType, 40)] || 'ลา';
      const sub = sanitizeSingleLine(rec.substituteName, 80);
      return `${idx + 1}. ${name} (${grp}) - ${lv}${sub ? ` | แทน: ${sub}` : ''}`;
    });

    const formattedMessage =
      `\n[สรุปกำลังคนประจำวัน · กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
      `วันที่: ${dateLabel}\n` +
      `บุคลากรในระบบ: ${totalStaff} คน | ลาวันนี้: ${lines.length} คน\n` +
      (lines.length > 0
        ? `\nรายชื่อผู้ลา:\n${lines.join('\n')}`
        : '\nวันนี้เจ้าหน้าที่พร้อมปฏิบัติงานเต็มอัตรากำลังทุกห้องผ่าตัด');

    const lineRes = await dispatchLineNotification({
      lineUserId: '',
      message: formattedMessage,
    });

    res.json({
      ok: true,
      lineSent: lineRes.sent,
      detail: lineRes.detail,
      formattedMessage: formattedMessage.trim(),
    });
  });

  app.post('/api/test-notification', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const testEmail = sanitizeSingleLine(body.email, 160) || caller.email;
    const testLineUserId = sanitizeSingleLine(body.lineUserId, 128);

    const emailRes = await dispatchEmailNotification({
      toEmail: testEmail,
      recipientName: 'ผู้ทดสอบระบบ (กลุ่มงานวิสัญญี)',
      leaveTypeLabel: 'ทดสอบการเชื่อมต่อระบบแจ้งเตือน',
      startDate: '2026-12-01',
      endDate: '2026-12-01',
      totalDays: 1,
      statusLabel: 'ทดสอบสำเร็จ',
      reviewerName: caller.email,
      supervisorNote: 'ทดสอบระบบแจ้งเตือนอีเมลอัตโนมัติ',
    });

    const lineRes = await dispatchLineNotification({
      lineUserId: testLineUserId,
      message: `\n[ทดสอบระบบแจ้งเตือน] กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์\nผู้ทดสอบ: ${caller.email}\nสถานะการเชื่อมต่อพร้อมใช้งาน`,
    });

    res.json({
      ok: true,
      emailSent: emailRes.sent,
      lineSent: lineRes.sent,
      details: [emailRes.detail, lineRes.detail].join(' | '),
    });
  });

  app.post('/api/notify-preleave-reminders', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: missing or unverified Firebase ID token' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const targetDate = sanitizeSingleLine(body.targetDate, 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      res.status(400).json({ error: 'Invalid targetDate: expected YYYY-MM-DD' });
      return;
    }

    const rawReminders = Array.isArray(body.reminders) ? body.reminders.slice(0, 50) : [];
    if (rawReminders.length === 0) {
      res.json({
        ok: true,
        targetDate,
        results: [],
        summaryLineSent: false,
        summaryDetail: 'ไม่มีรายการผู้ลาที่เริ่มลาในวันพรุ่งนี้',
      });
      return;
    }

    const results: Array<{
      requestId: string;
      applicantUid: string;
      applicantName: string;
      emailSent: boolean;
      lineSent: boolean;
      detail: string;
    }> = [];
    const summaryLines: string[] = [];

    for (let idx = 0; idx < rawReminders.length; idx += 1) {
      const item = (rawReminders[idx] || {}) as Record<string, unknown>;
      const requestId = sanitizeSingleLine(item.requestId, 64);
      const applicantUid = sanitizeSingleLine(item.applicantUid, 64);
      const applicantName = sanitizeSingleLine(item.applicantName, 120) || 'เจ้าหน้าที่';
      const leaveType = sanitizeSingleLine(item.leaveType, 40);
      const leaveTypeLabelOverride = sanitizeSingleLine(item.leaveTypeLabelOverride, 200);
      const startDate = sanitizeSingleLine(item.startDate, 20) || targetDate;
      const endDate = sanitizeSingleLine(item.endDate, 20) || targetDate;
      const totalDays = Math.max(0.5, Math.min(180, Number(item.totalDays) || 1));
      const dayPortion = sanitizeSingleLine(item.dayPortion, 20);
      const substituteName = sanitizeSingleLine(item.substituteName, 120);
      const recipientEmail = sanitizeSingleLine(item.recipientEmail, 160);
      const recipientLineUserId = sanitizeSingleLine(item.recipientLineUserId, 128);
      const notifyEmail = Boolean(item.notifyEmail);
      const notifyLine = Boolean(item.notifyLine);

      const leaveTypeLabel = leaveTypeLabelOverride || LEAVE_TYPE_TH[leaveType] || 'ลาราชการ';
      const portionText =
        dayPortion === 'morning'
          ? ' (ครึ่งวันเช้า)'
          : dayPortion === 'afternoon'
            ? ' (ครึ่งวันบ่าย)'
            : '';

      summaryLines.push(
        `${idx + 1}. ${applicantName} - ${leaveTypeLabel}${portionText} (${totalDays} วัน)${
          substituteName ? ` | ผู้ปฏิบัติงานแทน: ${substituteName}` : ''
        }`
      );

      let emailRes = { sent: false, detail: 'ไม่ส่งอีเมล (ไม่ได้เปิดรับหรือไม่มีอีเมล)' };
      if (notifyEmail && recipientEmail) {
        emailRes = await dispatchEmailNotification({
          toEmail: recipientEmail,
          recipientName: applicantName,
          leaveTypeLabel: `${leaveTypeLabel}${portionText}`,
          startDate,
          endDate,
          totalDays,
          statusLabel: 'แจ้งเตือนล่วงหน้า 1 วันก่อนเริ่มลา',
          reviewerName: caller.email,
          supervisorNote: substituteName
            ? `พรุ่งนี้ (${startDate}) เป็นวันเริ่มลาของคุณ · ผู้ปฏิบัติงานแทน: ${substituteName}`
            : `พรุ่งนี้ (${startDate}) เป็นวันเริ่มลาของคุณ กรุณาส่งมอบเวร/งานให้เรียบร้อย`,
        });
      }

      let lineRes = { sent: false, detail: 'ไม่ส่ง LINE ส่วนบุคคล' };
      if (notifyLine) {
        if (recipientLineUserId) {
          const personalMsg =
            `\n[แจ้งเตือนวันลาล่วงหน้า 1 วัน · กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
            `เรียน ${applicantName}\n` +
            `พรุ่งนี้ (${startDate}) คุณมีกำหนด${leaveTypeLabel}${portionText} (${totalDays} วัน)\n` +
            (substituteName ? `ผู้ปฏิบัติงานแทน: ${substituteName}\n` : '') +
            `กรุณาตรวจสอบการส่งมอบงาน/ตารางเวรห้องผ่าตัดให้เรียบร้อย`;
          lineRes = await dispatchLineNotification({
            lineUserId: recipientLineUserId,
            message: personalMsg,
          });
        } else {
          lineRes = {
            sent: false,
            detail: 'ยังไม่ได้ตั้งค่า LINE User ID รายบุคคล (ส่งรวมในสรุปกลุ่มงานแล้ว)',
          };
        }
      }

      results.push({
        requestId,
        applicantUid,
        applicantName,
        emailSent: emailRes.sent,
        lineSent: lineRes.sent,
        detail: [emailRes.detail, lineRes.detail].join(' | '),
      });
    }

    const summaryMessage =
      `\n[แจ้งเตือนวันลาล่วงหน้า 1 วัน · กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
      `ผู้มีกำหนดเริ่มลาวันพรุ่งนี้ (${targetDate}) จำนวน ${results.length} ราย:\n` +
      summaryLines.join('\n');

    const summaryRes = await dispatchLineNotification({
      lineUserId: '',
      message: summaryMessage,
    });

    res.json({
      ok: true,
      targetDate,
      results,
      summaryLineSent: summaryRes.sent,
      summaryDetail: summaryRes.detail,
    });
  });

  // Broadcast PR news & circular alert to LINE channel & optional staff email list
  app.post('/api/notify-news-broadcast', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!(await isPrivilegedCaller(caller))) {
      res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const title = sanitizeSingleLine(body.title, 200);
    const categoryLabel = sanitizeSingleLine(body.categoryLabel, 60) || 'ข่าวประชาสัมพันธ์';
    const summary = sanitizeSingleLine(body.summary, 800);
    const publishedDate = sanitizeSingleLine(body.publishedDate, 20) || new Date().toISOString().slice(0, 10);
    const senderName = sanitizeSingleLine(body.senderName, 120) || 'กลุ่มงานวิสัญญีวิทยา รพ.สุรินทร์';
    const rawEmails = Array.isArray(body.recipientEmails) ? body.recipientEmails.slice(0, 40) : [];

    if (!title || !summary) {
      res.status(400).json({ error: 'กรุณาระบุหัวข้อและรายละเอียดข่าวสาร' });
      return;
    }

    const lineMsg =
      `\n[แจ้งข่าวประชาสัมพันธ์ · กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
      `หมวดหมู่: ${categoryLabel}\n` +
      `วันที่: ${publishedDate}\n` +
      `เรื่อง: ${title}\n\n` +
      `${summary.slice(0, 500)}\n` +
      `ประกาศโดย: ${senderName}`;

    const lineRes = await dispatchLineNotification({
      lineUserId: '',
      message: lineMsg,
    });

    let emailSentCount = 0;
    const validEmails = rawEmails
      .map((em) => sanitizeSingleLine(em, 160))
      .filter((em) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em));

    for (const email of validEmails) {
      const emailRes = await dispatchEmailNotification({
        toEmail: email,
        recipientName: 'บุคลากรกลุ่มงานวิสัญญีวิทยา',
        leaveTypeLabel: categoryLabel,
        startDate: publishedDate,
        endDate: publishedDate,
        totalDays: 1,
        statusLabel: title,
        reviewerName: senderName,
        supervisorNote: summary.slice(0, 300),
      });
      if (emailRes.sent) emailSentCount += 1;
    }

    res.json({
      ok: true,
      lineSent: lineRes.sent,
      emailSentCount,
      detail: `${lineRes.detail}${validEmails.length > 0 ? ` | ส่งอีเมลสำเร็จ ${emailSentCount}/${validEmails.length} รายการ` : ''}`,
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Surin Anesthesiology Portal listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
