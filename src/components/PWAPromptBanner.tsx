import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>โหมดออฟไลน์ — แสดงข้อมูลที่แคชไว้ล่าสุด</span>
    </div>
  );
}

export function PWAInstallButton({
  variant = 'compact',
}: {
  variant?: 'compact' | 'card';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  async function handleAction() {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  }

  const label = isInstallable
    ? 'ติดตั้งแอปลงมือถือ / คอมพิวเตอร์'
    : isIOS
    ? 'เพิ่มลงหน้าจอ iPhone / iPad'
    : 'วิธีติดตั้งเป็นแอป (PWA)';

  return (
    <>
      {variant === 'card' ? (
        <div className="surface-soft rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-violet-200/80">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-900 to-purple-700 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                ติดตั้งระบบเป็นแอปพลิเคชันบนหน้าจอหลัก (PWA)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                เปิดใช้งานระบบจองวันลาและตารางเวรแบบเต็มจอได้ทันทีจากไอคอนบนมือถือหรือเดสก์ท็อป รองรับการดูข้อมูลเมื่อสัญญาณอินเทอร์เน็ตอ่อน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-gradient-to-r from-violet-900 to-purple-800 text-white text-xs font-semibold rounded-xl hover:from-violet-800 hover:to-purple-700 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          >
            <Download className="w-4 h-4" />
            {label}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 hover:bg-violet-100 border border-violet-200/80 text-violet-900 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {isInstallable ? 'ติดตั้งแอป' : isIOS ? 'เพิ่มลงหน้าจอ iOS' : 'ติดตั้ง PWA'}
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-sm bg-white border border-violet-200 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-violet-900">
                <Smartphone className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900">
                  {isIOS ? 'ติดตั้งลง iPhone / iPad' : 'ติดตั้งเว็บแอปลงอุปกรณ์'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="ปิดคำแนะนำ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-slate-600 space-y-2.5 leading-relaxed list-decimal pl-4">
                <li>
                  เปิดหน้านี้ด้วยเบราว์เซอร์ <strong>Safari</strong>
                </li>
                <li>
                  แตะปุ่ม <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Share (แชร์)</strong> ที่แถบเมนูด้านล่าง
                </li>
                <li>
                  เลื่อนลงและเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong> แล้วกดเพิ่ม
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-slate-600 space-y-2.5 leading-relaxed list-decimal pl-4">
                <li>
                  เปิดหน้านี้ผ่าน <strong>Chrome</strong> หรือ <strong>Edge</strong>
                </li>
                <li>
                  แตะไอคอนเมนูมุมขวาบนของเบราว์เซอร์ (จุด 3 จุด) หรือไอคอนติดตั้งบนแถบ URL
                </li>
                <li>
                  เลือก <strong>ติดตั้งแอป (Install app)</strong> หรือ <strong>Add to Home screen</strong>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[42px] px-4 py-2 bg-violet-900 text-white text-xs font-semibold rounded-xl hover:bg-violet-800 cursor-pointer"
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}
    </>
  );
}
