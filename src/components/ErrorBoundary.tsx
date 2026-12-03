import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิดในการประมวลผลข้อมูล',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'คุณไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ หรือกรุณาตรวจสอบสถานะการเข้าสู่ระบบใหม่อีกครั้ง';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendlyMessage =
          'ขณะนี้โควตาการใช้งานฐานข้อมูลคลาวด์รายวันเต็มแล้ว ระบบจะรีเซ็ตสิทธิ์การใช้งานในวันถัดไป';
      }

      return (
        <div className="min-h-screen bg-[#faf8ff] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-violet-200/80 rounded-2xl p-8">
            <div className="flex items-center gap-3 text-red-700 mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">ไม่สามารถดำเนินการต่อได้</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-900 text-white text-sm font-medium rounded-xl hover:bg-violet-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              โหลดหน้าเว็บใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
