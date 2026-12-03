import { useEffect, useSyncExternalStore } from 'react';
import { BrushBar, JadeSwitch } from '../../u2/tm';
import { useTouchMode } from '../../../input/touchMode';
import { actionStore, type ActionNote } from '../../../game/action/actionStore';
import { hordeStore } from '../../../game/action/hordeStore';
import { getIdleSettings, setIdleSettings, subscribeIdleSettings } from '../idleSettings';
import { I, bossName, fmt, oreName, stageName } from '../common';
import { IDLE_BOSSES } from '../model';
import { BattleHud } from '../BattleHud';
import type { IdleApi } from '../api';
import { HordeTop, HordeTram } from './HordeHud';
import { Joystick } from './Joystick';
import { SkillBar } from './SkillBar';
import './action.css';

/**
 * HUD chế độ chơi tay (`?play=action`, docs/handbook/action-mode.md), thay HUD phát lại (`BattleHud`: không có tốc độ ×1/×2/×4 hay Bỏ qua):
 * dải tên Ải + Tầng, máu của mình, số quái đã hạ, đợt; thanh kỹ năng + công tắc "Tự động" (`idleSettings.actionAuto`); màn chạm thêm cần ảo bên trái.
 * Đọc ảnh chụp HUD từ `actionStore` (chỉ báo khi đổi); vòng hồi chiêu do `SkillBar` tự vẽ mỗi khung. Chỉ hiển thị + ý định, không quyết định kết quả.
 */
/** Dòng thưởng do server tính cho trận vừa xong (rỗng nếu chưa có). */
export function rewardText(n: ActionNote): string {
  if (n.reward === undefined) return '';
  const r = n.reward;
  if (!r) return I('action.got.none');
  const parts = [r.tuVi > 0 ? `+${fmt(r.tuVi)} ${I('res.tuvi')}` : '', r.linhThach > 0 ? `+${fmt(r.linhThach)} ${I('hdr.stone')}` : '', ...Object.entries(r.ores).map(([k, c]) => `+${fmt(c)} ${oreName(k)}`)].filter(Boolean);
  const text = parts.length ? I('action.got', { list: parts.join(' · ') }) : I('action.got.none');
  return r.leveled ? `${text} · ${I('action.leveled')}` : text;
}

/** Chỉ cờ `live` của Biển Quái: gốc HUD không vẽ lại khi thủy triều / máu tinh anh đổi (phần đó `HordeTop` tự nghe). */
const seaLive = (): boolean => hordeStore.snap().live;

export function ActionHud({ preview }: { preview?: boolean }) {
  const snap = useSyncExternalStore(actionStore.subscribe, actionStore.snap, actionStore.snap);
  const note = useSyncExternalStore(actionStore.subscribe, actionStore.note, actionStore.note);
  // Biển Quái (`?play=horde`): dải trên đổi sang bố cục bầy quái (thủy triều, Trảm ×N); trận chơi tay thường không đổi gì
  // `data-run="live"` (chỉ Biển Quái, trận chưa xong): `horde.css` thu gọn cụm điều khiển, cất nút trang chủ + thanh Khoáng tới khi trận xong
  // `data-fight="live"` (chỉ chơi tay thường, trận chưa xong; vòng #C12): thuần hiển thị, `battleHud.css` cho khối ấn trang chủ màn chạm hẹp lùi (mờ + co), vẫn bấm được
  const sea = useSyncExternalStore(hordeStore.subscribe, seaLive, seaLive);
  // trận có token server = thưởng thật; không thì là trận thử cục bộ (công cụ, `?idle=mock` + tham số thử)
  const isPreview = preview ?? !note.server;
  const settings = useSyncExternalStore(subscribeIdleSettings, getIdleSettings, getIdleSettings);
  const touch = useTouchMode();
  useEffect(() => actionStore.setAuto(settings.actionAuto), [settings.actionAuto]);
  if (!snap.live) return null;
  const boss = snap.mode === 'boss' ? IDLE_BOSSES.find((b) => b.stage === snap.stage && b.tier === snap.tier) : undefined;
  const title = boss ? bossName(boss.id) : stageName(snap.stage);
  const hpPct = Math.max(0, Math.min(100, Math.round((snap.hp / Math.max(1, snap.hpMax)) * 100)));
  const result = snap.ended ? (snap.winner === 'A' ? I('hud.win') : snap.winner === 'timeout' ? I('hud.timeout') : I('hud.lose')) : '';
  return (
    <div className="idle-ui act-hud" data-touch={touch ? '1' : '0'} data-horde={sea ? '1' : undefined} data-run={sea && !snap.ended ? 'live' : undefined} data-fight={!sea && !snap.ended ? 'live' : undefined} data-testid="act-hud" aria-label={I('action.hud')}>
      <div className="act-top">
        {sea ? (
          <HordeTop snap={snap} title={title} />
        ) : (
          <>
            <div className="act-ribbon">
              <b>{title}</b>
              <span>{I('hud.tier', { n: snap.tier })}</span>
            </div>
            <div className="act-stats">
              <BrushBar value={hpPct} max={100} label={I('hud.you')} tone="jade" text={`${I('hud.you')} ${hpPct}%`} />
              <span className="act-count" data-testid="act-kills">
                {I('action.kills', { n: snap.kills, max: snap.total })}
              </span>
              <span className="act-count" data-testid="act-wave">
                {I('action.wave', { n: Math.min(snap.waveCount, Math.max(1, snap.wave)), max: snap.waveCount })}
              </span>
            </div>
          </>
        )}
        {result && (
          <b className="act-result" data-win={snap.winner === 'A' ? '1' : '0'} data-testid="act-result">
            {result}
          </b>
        )}
        {snap.ended && note.settling && <small className="act-note" data-testid="act-settle">{I('action.settle')}</small>}
        {snap.ended && !note.settling && note.reward !== undefined && (
          <small className="act-note act-reward" data-testid="act-reward">
            {rewardText(note)}
          </small>
        )}
        {note.bossQueued && <small className="act-note">{I('action.boss.queued')}</small>}
        {note.err && (
          <small className="act-note act-err" role="alert" data-testid="act-err">
            {I('err.' + note.err)}
          </small>
        )}
        {isPreview && <small className="act-preview">{I('action.preview')}</small>}
      </div>
      {sea && <HordeTram />}
      {touch && <Joystick />}
      <div className="act-bottom">
        <label className="act-auto" title={I('action.auto.tip')}>
          <JadeSwitch
            checked={settings.actionAuto}
            onChange={(e) => {
              setIdleSettings({ actionAuto: e.currentTarget.checked });
              actionStore.setAuto(e.currentTarget.checked);
            }}
            data-testid="act-auto"
          />
          <span>{I('action.auto')}</span>
        </label>
        <SkillBar slots={snap.slots} keys={!touch} />
      </div>
    </div>
  );
}

/**
 * HUD trận khi chế độ chơi tay là mặc định: sân khấu chơi tay đang chạy → `ActionHud`; đang phát lại (Tháp, Luận Đạo, hoặc cày idle dự phòng
 * khi server không mở được trận chơi tay, vd. quá số trận mỗi giờ) → HUD phát lại `BattleHud` kèm dòng lý do.
 */
export function PlayHud({ api }: { api: IdleApi }) {
  const snap = useSyncExternalStore(actionStore.subscribe, actionStore.snap, actionStore.snap);
  const note = useSyncExternalStore(actionStore.subscribe, actionStore.note, actionStore.note);
  if (snap.live) return <ActionHud />;
  return (
    <>
      {/* không tự chạy trận cày cục bộ: chế độ chơi tay tự mở trận qua `action.start` */}
      <BattleHud api={api} variant="home" autoFarm={false} />
      {note.err && (
        <p className="idle-ui act-fallback" role="status" data-testid="act-fallback">
          {I('err.' + note.err)} {I('action.fallback')}
        </p>
      )}
    </>
  );
}
