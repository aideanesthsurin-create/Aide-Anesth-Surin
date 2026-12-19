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
  paternity: 'ช = ลาช่วยเหลือภริยาที่คลอดบุตร',
  training: 'อ = ลาไปศึกษา ฝึกอบรม ดูงาน',
  ordination: 'บ = ลาอุปสมบท / ประกอบพิธีฮัจญ์',
  military: 'ท = ลาตรวจเลือก / เตรียมพล',
  spouse_follow: 'ต = ลาติดตามคู่สมรส',
  rehab: 'ฟ = ลาไปฟื้นฟูสมรรถภาพด้านอาชีพ',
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
  approvedDates?: string[];
  rejectedDates?: string[];
  perDaySummaryLines?: string[];
}): Promise<{ sent: boolean; detail: string }> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost =
    process.env.SMTP_HOST?.trim() || (smtpUser && smtpPass ? 'smtp.gmail.com' : '');
  const smtpPort = Number(
    process.env.SMTP_PORT || (smtpHost === 'smtp.gmail.com' ? 465 : 587)
  );
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'noreply@surinhospital.go.th';

  const recipients = params.toEmail
    .split(',')
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  if (recipients.length === 0) {
    return { sent: false, detail: 'ไม่พบอีเมลผู้รับที่ถูกต้อง' };
  }

  if (!smtpHost || !smtpUser || !smtpPass) {
    return {
      sent: false,
      detail: 'บันทึกคำสั่งแจ้งเตือนอีเมลแล้ว (ยังไม่ได้ตั้งค่า SMTP_USER / SMTP_PASS ใน Secrets)',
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
    const dateRangeText =
      params.startDate === params.endDate
        ? `${params.startDate} (${params.totalDays} วันทำการ)`
        : `${params.startDate} ถึง ${params.endDate} (${params.totalDays} วันทำการ)`;
    const safeDates = escapeHtml(dateRangeText);
    const safeStatus = escapeHtml(params.statusLabel);
    const safeReviewer = escapeHtml(params.reviewerName);
    const safeNote = escapeHtml(params.supervisorNote || '-');

    const approvedList = (params.approvedDates || []).slice(0, 60);
    const rejectedList = (params.rejectedDates || []).slice(0, 60);
    const dayLines = (params.perDaySummaryLines || []).slice(0, 60);

    const perDayTextBlock =
      dayLines.length > 0
        ? `\nรายละเอียดรายวัน:\n${dayLines.map((l) => `- ${l}`).join('\n')}\n`
        : '';

    const perDayHtmlBlock =
      dayLines.length > 0
        ? `
          <div style="margin-top: 16px; padding: 12px 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px;">
            <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #334155;">สรุปผลการพิจารณารายวัน</p>
            <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #334155; line-height: 1.65;">
              ${dayLines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}
            </ul>
          </div>`
        : approvedList.length > 0 || rejectedList.length > 0
          ? `
          <div style="margin-top: 16px; padding: 12px 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 13px; line-height: 1.6;">
            ${approvedList.length > 0 ? `<p style="margin: 0 0 4px; color: #065f46;"><strong>วันที่อนุมัติ (${approvedList.length} วัน):</strong> ${escapeHtml(approvedList.join(', '))}</p>` : ''}
            ${rejectedList.length > 0 ? `<p style="margin: 0; color: #991b1b;"><strong>วันที่ไม่อนุมัติ (${rejectedList.length} วัน):</strong> ${escapeHtml(rejectedList.join(', '))}</p>` : ''}
          </div>`
          : '';

    await transporter.sendMail({
      from: smtpFrom,
      to: recipients.join(', '),
      subject,
      text:
        `เรียน ${params.recipientName}\n\n` +
        `คำขอลาของคุณได้รับการพิจารณาเรียบร้อยแล้ว\n` +
        `ประเภทการลา: ${params.leaveTypeLabel}\n` +
        `ช่วงวันที่ลา: ${dateRangeText}\n` +
        `ผลการพิจารณา: ${params.statusLabel}\n` +
        `ผู้พิจารณา: ${params.reviewerName}\n` +
        `หมายเหตุ: ${params.supervisorNote || '-'}\n` +
        perDayTextBlock +
        `\nกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์`,
      html: `
        <div style="font-family: 'Noto Sans Thai', sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #ddd6fe; border-radius: 14px; padding: 24px; color: #0f172a; background: #faf8ff;">
          <h2 style="margin: 0 0 6px; font-size: 18px; color: #5b21b6;">กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์</h2>
          <p style="margin: 0 0 18px; font-size: 14px; color: #475569;">แจ้งผลการพิจารณาคำขออนุญาตลาปฏิบัติงาน</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr><td style="padding: 8px 0; color: #64748b; width: 130px;">ผู้ยื่นคำขอ</td><td style="padding: 8px 0; font-weight: 600;">${safeName}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">ประเภทการลา</td><td style="padding: 8px 0;">${safeLeave}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">วันที่ลา</td><td style="padding: 8px 0;">${safeDates}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">สถานะ</td><td style="padding: 8px 0; font-weight: 700; color: #4c1d95;">${safeStatus}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">ผู้พิจารณา</td><td style="padding: 8px 0;">${safeReviewer}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">หมายเหตุ</td><td style="padding: 8px 0;">${safeNote}</td></tr>
          </table>
          ${perDayHtmlBlock}
        </div>
      `,
    });

    return { sent: true, detail: `ส่งอีเมลไปยัง ${recipients.join(', ')} สำเร็จ` };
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
  const rawTargets = params.lineUserId.trim() || process.env.LINE_DEFAULT_TARGET_ID?.trim() || '';
  const targets = Array.from(
    new Set(
      rawTargets
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id.length >= 10 && id.length <= 128)
    )
  ).slice(0, 150);
  const notifyToken = process.env.LINE_NOTIFY_TOKEN?.trim();

  if (channelToken && targets.length > 0) {
    try {
      const endpoint =
        targets.length === 1
          ? 'https://api.line.me/v2/bot/message/push'
          : 'https://api.line.me/v2/bot/message/multicast';
      const payload =
        targets.length === 1
          ? {
              to: targets[0],
              messages: [{ type: 'text', text: params.message.slice(0, 1800) }],
            }
          : {
              to: targets,
              messages: [{ type: 'text', text: params.message.slice(0, 1800) }],
            };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${channelToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        return {
          sent: true,
          detail:
            targets.length === 1
              ? 'ส่งแจ้งเตือนผ่าน LINE Messaging API สำเร็จ'
              : `ส่งแจ้งเตือนผ่าน LINE Messaging API (${targets.length} ผู้รับ) สำเร็จ`,
        };
      }
      const errText = await response.text();
      return {
        sent: false,
        detail: `LINE Messaging API error (${response.status}): ${errText.slice(0, 140)}`,
      };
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
    detail:
      channelToken && targets.length === 0
        ? 'ยังไม่ได้ระบุ LINE User ID ของผู้รับหรือ LINE_DEFAULT_TARGET_ID'
        : 'บันทึกข้อความแจ้งเตือน LINE แล้ว (รอตั้งค่า LINE_CHANNEL_ACCESS_TOKEN หรือ LINE_NOTIFY_TOKEN ใน Secrets)',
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

function detectVideoSignature(
  buf: Buffer
): { ext: 'mp4' | 'webm' | 'mov'; mime: string } | null {
  if (buf.length < 16) return null;
  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm' };
  }
  // ISO Base Media File Format (MP4 / QuickTime MOV): 'ftyp' at bytes 4..7
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'qt  ') {
      return { ext: 'mov', mime: 'video/quicktime' };
    }
    return { ext: 'mp4', mime: 'video/mp4' };
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    const smtpHost =
      process.env.SMTP_HOST?.trim() || (smtpUser && smtpPass ? 'smtp.gmail.com' : '');
    const emailConfigured = Boolean(smtpHost && smtpUser && smtpPass);
    const lineConfigured = Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN || process.env.LINE_NOTIFY_TOKEN);
    const lineWebhookReady = Boolean(
      process.env.LINE_CHANNEL_SECRET && process.env.LINE_CHANNEL_ACCESS_TOKEN
    );
    const adminNotifyEmailConfigured = Boolean(process.env.ADMIN_NOTIFY_EMAIL?.trim());
    res.json({
      ok: true,
      channels: {
        emailConfigured,
        lineConfigured,
        lineWebhookReady,
        adminNotifyEmailConfigured,
      },
    });
  });

  // LINE Messaging API Webhook for User ID self-discovery ("id", "uid", "myid", "รหัส")
  app.post('/api/line-webhook', express.raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
    const channelSecret = process.env.LINE_CHANNEL_SECRET?.trim();
    const channelToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
    const signatureHeader = req.headers['x-line-signature'];
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

    if (!channelSecret) {
      res.status(401).json({ error: 'LINE_CHANNEL_SECRET is not configured' });
      return;
    }
    if (typeof signatureHeader !== 'string' || !signatureHeader) {
      res.status(401).json({ error: 'Missing X-Line-Signature' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', channelSecret)
      .update(rawBody)
      .digest('base64');

    const actualBuf = Buffer.from(signatureHeader, 'utf-8');
    const expectedBuf = Buffer.from(expectedSig, 'utf-8');
    if (
      actualBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(actualBuf, expectedBuf)
    ) {
      res.status(401).json({ error: 'Invalid LINE signature' });
      return;
    }

    let parsed: {
      events?: Array<{
        type?: string;
        replyToken?: string;
        source?: { type?: string; userId?: string; groupId?: string; roomId?: string };
        message?: { type?: string; text?: string };
      }>;
    } = {};
    try {
      parsed = JSON.parse(rawBody.toString('utf-8')) as typeof parsed;
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }

    const events = Array.isArray(parsed.events) ? parsed.events.slice(0, 20) : [];
    if (channelToken) {
      for (const evt of events) {
        const replyToken = evt.replyToken;
        if (!replyToken) continue;

        const userId = evt.source?.userId || '';
        const groupId = evt.source?.groupId || '';
        const textCmd = (evt.message?.text || '').trim().toLowerCase();
        const isIdRequest =
          evt.type === 'follow' ||
          (evt.type === 'message' &&
            evt.message?.type === 'text' &&
            ['id', 'uid', 'myid', 'userid', 'user id', 'รหัส', 'รหัส line'].includes(textCmd));

        if (!isIdRequest) continue;

        const replyLines = [
          'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
          userId
            ? `LINE User ID ของคุณคือ:\n${userId}\n\nนำรหัสนี้ไปวางในหน้า "โปรไฟล์ & แจ้งเตือน" เพื่อรับผลอนุมัติวันลาผ่าน LINE ได้ทันที`
            : 'ไม่พบ LINE User ID จากแหล่งข้อความนี้',
        ];
        if (groupId) {
          replyLines.push(`\nGroup ID: ${groupId}`);
        }

        await fetch('https://api.line.me/v2/bot/message/reply', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${channelToken}`,
          },
          body: JSON.stringify({
            replyToken,
            messages: [{ type: 'text', text: replyLines.join('\n') }],
          }),
        }).catch(() => undefined);
      }
    }

    res.json({ ok: true });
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

  // Privileged Welcome PR Popup Video upload (max 25MB raw binary MP4/WEBM/MOV)
  app.post(
    '/api/popup-video',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '26mb',
    }),
    async (req, res) => {
      const caller = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!caller) {
        res.status(401).json({ error: 'Unauthorized: please sign in' });
        return;
      }
      if (!(await isPrivilegedCaller(caller))) {
        res.status(403).json({ error: 'Forbidden: supervisor, HR, or admin role required' });
        return;
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
        res.status(400).json({ error: 'ไฟล์วิดีโอต้องมีขนาดไม่เกิน 25 MB' });
        return;
      }

      const detected = detectVideoSignature(buffer);
      if (!detected) {
        res.status(400).json({ error: 'รองรับเฉพาะไฟล์วิดีโอ MP4, WebM หรือ MOV ที่ถูกต้องเท่านั้น' });
        return;
      }

      const rawHeaderName =
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : 'pr-video';
      let decodedName = rawHeaderName;
      try {
        decodedName = decodeURIComponent(rawHeaderName);
      } catch {
        decodedName = rawHeaderName;
      }
      const originalName = sanitizeSingleLine(decodedName, 140) || `popup.${detected.ext}`;

      const safeId = `popupvid_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const safeFilename = `${safeId}.${detected.ext}`;
      const resolvedPath = path.resolve(UPLOAD_DIR, safeFilename);
      if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid video target' });
        return;
      }

      fs.writeFileSync(resolvedPath, buffer);
      res.json({
        ok: true,
        name: originalName,
        url: `/api/popup-video/${safeFilename}`,
        mimeType: detected.mime,
        size: buffer.length,
      });
    }
  );

  // Public Range-streaming for Welcome PR Popup Video
  app.get('/api/popup-video/:filename', (req, res) => {
    const filename = req.params.filename || '';
    if (!/^popupvid_[a-zA-Z0-9_-]+\.(mp4|webm|mov)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid video filename' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'ไม่พบไฟล์วิดีโอประชาสัมพันธ์' });
      return;
    }

    const stat = fs.statSync(resolvedPath);
    const totalSize = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';

    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
      if (start >= totalSize || end < start) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolvedPath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(resolvedPath).pipe(res);
  });

  // Authenticated member profile avatar upload (max 2MB decoded, JPG/PNG/WEBP signature verified)
  app.post('/api/profile-photo', express.json({ limit: '6mb' }), async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: please sign in' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const base64Raw = typeof body.base64Data === 'string' ? body.base64Data : '';
    const cleanedBase64 = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;

    if (!cleanedBase64 || cleanedBase64.length > 3_200_000) {
      res.status(400).json({ error: 'รูปโปรไฟล์ต้องมีขนาดไม่เกิน 2 MB' });
      return;
    }

    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'ขนาดรูปโปรไฟล์เกิน 2 MB หรือไฟล์เสียหาย' });
      return;
    }

    const detected = detectFileSignature(buffer);
    if (!detected || detected.ext === 'pdf') {
      res.status(400).json({ error: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น' });
      return;
    }

    const safeUidPrefix = caller.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'user';
    const safeFilename = `avatar_${safeUidPrefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}.${detected.ext}`;
    const resolvedPath = path.resolve(UPLOAD_DIR, safeFilename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid avatar target' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.json({
      ok: true,
      url: `/api/profile-photo/${safeFilename}`,
      mimeType: detected.mime,
      size: buffer.length,
    });
  });

  // Public read-only serving for member avatar photos
  app.get('/api/profile-photo/:filename', (req, res) => {
    const filename = req.params.filename || '';
    if (!/^avatar_[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid profile photo filename' });
      return;
    }

    const resolvedPath = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'ไม่พบรูปโปรไฟล์สมาชิก' });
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

    const approvedDates = Array.isArray(body.approvedDates)
      ? body.approvedDates.slice(0, 60).map((d) => sanitizeSingleLine(d, 20)).filter(Boolean)
      : [];
    const rejectedDates = Array.isArray(body.rejectedDates)
      ? body.rejectedDates.slice(0, 60).map((d) => sanitizeSingleLine(d, 20)).filter(Boolean)
      : [];
    const perDaySummaryLines = Array.isArray(body.perDaySummaryLines)
      ? body.perDaySummaryLines.slice(0, 60).map((l) => sanitizeSingleLine(l, 180)).filter(Boolean)
      : [];

    if (!Number.isFinite(totalDays) || totalDays < 0 || totalDays > 180) {
      res.status(400).json({ error: 'Invalid totalDays' });
      return;
    }

    const leaveTypeLabel = leaveTypeLabelOverride || LEAVE_TYPE_TH[leaveType] || 'ลาราชการ';
    const isPartialDecision = status === 'approved' && approvedDates.length > 0 && rejectedDates.length > 0;
    const statusLabel = isPartialDecision
      ? `อนุมัติบางส่วน (อนุมัติ ${approvedDates.length} วัน · ไม่อนุมัติ ${rejectedDates.length} วัน)`
      : STATUS_TH[status] || status;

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
        approvedDates,
        rejectedDates,
        perDaySummaryLines,
      });
    }

    let lineResult = { sent: false, detail: 'ผู้ขอไม่ได้เปิดรับแจ้งเตือน LINE' };
    if (notifyLine) {
      const dateStr =
        startDate === endDate ? `${startDate} (${totalDays} วัน)` : `${startDate} ถึง ${endDate} (${totalDays} วัน)`;
      const dayDetailLine =
        perDaySummaryLines.length > 0
          ? `\nรายละเอียดรายวัน:\n${perDaySummaryLines.slice(0, 15).map((l) => `• ${l}`).join('\n')}`
          : '';
      const lineMessage =
        `\n[กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
        `ผลการพิจารณาวันลา: ${statusLabel}\n` +
        `ผู้ยื่นคำขอ: ${recipientName}\n` +
        `ประเภท: ${leaveTypeLabel}\n` +
        `วันที่: ${dateStr}\n` +
        `ผู้อนุมัติ: ${reviewerName}` +
        dayDetailLine +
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

  // Notify supervisors/admin when a staff member submits a new leave request
  app.post('/api/notify-leave-submitted', async (req, res) => {
    const caller = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: please sign in' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const applicantName = sanitizeSingleLine(body.applicantName, 120) || 'เจ้าหน้าที่';
    const departmentGroup = DEPT_GROUP_TH[sanitizeSingleLine(body.departmentGroup, 40)] || '';
    const leaveTypeLabel = sanitizeSingleLine(body.leaveTypeLabel, 180) || 'ขอลาปฏิบัติงาน';
    const dateSummary = sanitizeSingleLine(body.dateSummary, 160) || '';
    const totalDays = Math.max(0.5, Math.min(180, Number(body.totalDays) || 1));
    const reason = sanitizeSingleLine(body.reason, 200);
    const substituteName = sanitizeSingleLine(body.substituteName, 120);

    const lineMessage =
      `\n[มีคำขอลาใหม่รออนุมัติ · กลุ่มงานวิสัญญี รพ.สุรินทร์]\n` +
      `ผู้ขอ: ${applicantName}${departmentGroup ? ` (${departmentGroup})` : ''}\n` +
      `ประเภท: ${leaveTypeLabel}\n` +
      `วันที่: ${dateSummary || '-'} (${totalDays} วัน)\n` +
      (substituteName ? `ผู้รับเวรแทน: ${substituteName}\n` : '') +
      (reason ? `เหตุผล: ${reason}\n` : '') +
      `กรุณาเข้าสู่ระบบเพื่อพิจารณาอนุมัติ (รายวัน / ทั้งหมด)`;

    const lineRes = await dispatchLineNotification({
      lineUserId: '',
      message: lineMessage,
    });

    const adminEmail = process.env.ADMIN_NOTIFY_EMAIL?.trim() || '';
    let emailRes = { sent: false, detail: 'ไม่ได้ตั้งค่า ADMIN_NOTIFY_EMAIL' };
    if (adminEmail) {
      emailRes = await dispatchEmailNotification({
        toEmail: adminEmail,
        recipientName: 'หัวหน้างาน / ฝ่ายบุคคล (กลุ่มงานวิสัญญี)',
        leaveTypeLabel,
        startDate: dateSummary || '-',
        endDate: dateSummary || '-',
        totalDays,
        statusLabel: `คำขอลาใหม่จาก ${applicantName}`,
        reviewerName: applicantName,
        supervisorNote: reason || '-',
      });
    }

    res.json({
      ok: true,
      lineSent: lineRes.sent,
      emailSent: emailRes.sent,
      detail: [lineRes.detail, emailRes.detail].join(' | '),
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

  // Never leak SPA HTML or Express HTML error pages on /api/* endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'ไม่พบ API endpoint ที่ร้องขอ' });
  });

  app.use(
    '/api',
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
        res.status(413).json({ error: 'ขนาดไฟล์ที่อัปโหลดเกินขีดจำกัดของเซิร์ฟเวอร์' });
        return;
      }
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        res.status(400).json({ error: 'ข้อมูลที่ส่งมายังเซิร์ฟเวอร์ไม่ถูกต้อง (Invalid JSON)' });
        return;
      }
      const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
    }
  );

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
