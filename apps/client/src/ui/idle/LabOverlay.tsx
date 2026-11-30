import { useEffect } from 'react';
import { BrushButton } from '../u2/tm';
import { LabV2 } from '../lab/v2/LabV2';
import { set, useUI } from '../store';
import { I } from './common';
import { labAvailable } from './labGate';
import './lab.css';

export const useLabAvailable = (): boolean => useUI((s) => labAvailable(s));

/**
 * Đài Thí Luyện trong game idle (U7): lớp phủ toàn màn trên sân khấu, dùng lại bảng `LabV2` (Sandbox, kit `tm`) mà KHÔNG kéo `Hud` cũ vào idle.
 * Vào = mở `debugOpen` của kho UI (LabV2 đọc cờ này); thoát bằng nút "Trở Về", Esc hoặc nút × của bảng. Viền kim tuyến báo đang thử.
 * Lệnh GM đi qua phòng sân khấu `idle_stage` (không ghi tiến trình idle). Chỉ client nối; không đổi server.
 */
export function LabOverlay({ onClose }: { onClose: () => void }) {
  const open = useUI((s) => s.debugOpen);
  useEffect(() => {
    set({ debugOpen: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      set({ debugOpen: false });
    };
  }, [onClose]);
  // nút × của bảng LabV2 tự đặt debugOpen = false: coi như thoát
  useEffect(() => {
    if (!open) {
      const id = window.setTimeout(() => !useUI.getState().debugOpen && onClose(), 0);
      return () => window.clearTimeout(id);
    }
  }, [open, onClose]);
  return (
    <div className="idle-ui idle-lab" data-testid="idle-lab" role="dialog" aria-label={I('lab.title')}>
      <div className="idle-lab-frame" aria-hidden="true" />
      <header className="idle-lab-head">
        <BrushButton icon="left" onClick={onClose} data-testid="idle-lab-back">
          {I('lab.back')}
        </BrushButton>
        <b className="idle-lab-title">{I('lab.title')}</b>
        <span className="idle-lab-hint">{I('lab.hint')}</span>
      </header>
      <LabV2 />
    </div>
  );
}
