import { useEffect } from 'react';
import { t } from '@dtl/content';
import { Button } from '../../u2/win';
import { set, useUI } from '../../store';
import { LabFeedback } from '../LabFeedback';
import { labPalette } from '../LabPalette';
import { L } from './Common';
import { labEvent } from './labBus';
import { Hub, SetPicker, Spawner } from './ScreensA';
import { BUDGET, HudOverlay, LogMetrics, RoomLight, Timeline } from './ScreensB';
import { KitSpecimen } from './Kit';
import { AutoBattle, BuildTrial } from './ScreensC';
import { type Screen, SCREENS, lab2Hud, lab2Screen, useHudOn, useScreen } from './nav';
import { budgetTone } from './model';
import './labv2.css';

/** Chân bảng luôn hiện số đo (một bước ít hơn "F3 → Kỹ thuật"). */
function Meters({ p }: { p: NonNullable<ReturnType<typeof useUI.getState>['debug']>['perf'] }) {
  const cell = (k: string, v: string, tone = 'ok') => (
    <div key={k} data-tone={tone}>
      <b>{v}</b>
      <span>{k}</span>
    </div>
  );
  return (
    <div className="lab2-meters" data-testid="lab2-meters">
      {cell(t('ui.debug.fps'), String(p.fps), p.fps < 55 ? 'near' : 'ok')}
      {cell('ms', p.cpuMs.toFixed(1), budgetTone(p.cpuMs, BUDGET.cpuMs))}
      {cell('draw', String(p.drawCalls), budgetTone(p.drawCalls, BUDGET.drawCalls))}
      {cell('tri', Math.round(p.triangles / 1000) + 'k', budgetTone(p.triangles, BUDGET.triangles))}
      {cell('tex', String(p.textures))}
    </div>
  );
}

/**
 * labui v2 (`?labui=v2`): UI công cụ Sandbox thay bảng F3, ghép từ kit `ui/u2` + token `--u-*`/`--u-tm-*`. Tám màn S0–S7:
 * S0 Khung kiểu · S1 Trung tâm · S2 Trang phục/chiêu · S3 Gọi quái · S4 HUD thử (lớp phủ mép phải) · S5 Dòng thời gian · S6 Phòng và sáng · S7 Nhật ký và đo.
 * Dùng chung kênh `C.GM`, phản hồi `LabFeedback` và palette Ctrl+K với bảng cũ; chỉ mở được ở bản dev hoặc `?debug=1` như F3.
 */
export function LabV2() {
  const open = useUI((s) => s.debugOpen);
  const allowed = useUI((s) => s.debugAllowed);
  const d = useUI((s) => s.debug);
  const dev = useUI((s) => s.dev);
  const screen = useScreen();
  const hud = useHudOn();
  // Mỗi lần ra chiêu (gcdAt đổi) ghi một dòng sự kiện, để nhật ký HUD thử có cả chiêu lẫn đòn trúng.
  useEffect(() => {
    if (!open) return;
    return useUI.subscribe((s, prev) => {
      if (s.gcdAt !== prev.gcdAt && s.gcdAt > Date.now()) labEvent('cast', t('lab2.ev.gcd_note'));
    });
  }, [open]);
  if (!open || !allowed || !d) return null;
  const body = (k: Screen) =>
    k === 'hub' ? <Hub /> : k === 'auto' ? <AutoBattle /> : k === 'build' ? <BuildTrial /> : k === 'set' ? <SetPicker /> : k === 'spawn' ? <Spawner /> : k === 'time' ? <Timeline /> : k === 'room' ? <RoomLight /> : k === 'log' ? <LogMetrics perf={d.perf} /> : <KitSpecimen />;
  return (
    <>
      <div className="lab2-panel" data-testid="lab2-panel" data-screen={screen}>
        <div className="lab2-head">
          <span className="lab2-title">{L('title')}</span>
          <span className="lab2-badge">{t('ui.debug.badge')}</span>
          <Button size="s" pressed={hud} onClick={() => lab2Hud(!hud)}>
            {L('hud.toggle')}
          </Button>
          <Button size="s" aria-label={L('close')} onClick={() => set({ debugOpen: false })}>
            ×
          </Button>
        </div>
        {dev ? (
          <>
            <div className="lab2-tabs" role="tablist" aria-label={L('nav')}>
              {SCREENS.map((k) => (
                <Button key={k} size="s" role="tab" aria-selected={k === screen} pressed={k === screen} data-screen={k} onClick={() => lab2Screen(k)}>
                  {L('tab.' + k)}
                </Button>
              ))}
            </div>
            <div className="lab2-body">{body(screen)}</div>
            <LabFeedback />
          </>
        ) : (
          <div className="lab2-body">
            <p className="lab2-note">{t('ui.debug.no_gm')}</p>
          </div>
        )}
        <Meters p={d.perf} />
        {dev && (
          <button type="button" className="lab2-pal" onClick={() => labPalette(true)}>
            {L('hub.palette')}
          </button>
        )}
      </div>
      {hud && <HudOverlay perf={d.perf} ping={d.ping} />}
    </>
  );
}
