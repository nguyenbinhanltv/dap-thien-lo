import { useEffect, useSyncExternalStore } from 'react';
import { BrushBar, JadeSwitch } from '../../u2/tm';
import { useTouchMode } from '../../../input/touchMode';
import { actionStore } from '../../../game/action/actionStore';
import { getIdleSettings, setIdleSettings, subscribeIdleSettings } from '../idleSettings';
import { I, bossName, stageName } from '../common';
import { IDLE_BOSSES } from '../model';
import { Joystick } from './Joystick';
import { SkillBar } from './SkillBar';
import './action.css';

/**
 * HUD chế độ chơi tay (`?play=action`, docs/handbook/action-mode.md), thay HUD phát lại (`BattleHud`: không có tốc độ ×1/×2/×4 hay Bỏ qua):
 * dải tên Ải + Tầng, máu của mình, số quái đã hạ, đợt; thanh kỹ năng + công tắc "Tự động" (`idleSettings.actionAuto`); màn chạm thêm cần ảo bên trái.
 * Đọc ảnh chụp HUD từ `actionStore` (chỉ báo khi đổi); vòng hồi chiêu do `SkillBar` tự vẽ mỗi khung. Chỉ hiển thị + ý định, không quyết định kết quả.
 */
export function ActionHud({ preview = true }: { preview?: boolean }) {
  const snap = useSyncExternalStore(actionStore.subscribe, actionStore.snap, actionStore.snap);
  const settings = useSyncExternalStore(subscribeIdleSettings, getIdleSettings, getIdleSettings);
  const touch = useTouchMode();
  useEffect(() => actionStore.setAuto(settings.actionAuto), [settings.actionAuto]);
  if (!snap.live) return null;
  const boss = snap.mode === 'boss' ? IDLE_BOSSES.find((b) => b.stage === snap.stage && b.tier === snap.tier) : undefined;
  const title = boss ? bossName(boss.id) : stageName(snap.stage);
  const hpPct = Math.max(0, Math.min(100, Math.round((snap.hp / Math.max(1, snap.hpMax)) * 100)));
  const result = snap.ended ? (snap.winner === 'A' ? I('hud.win') : snap.winner === 'timeout' ? I('hud.timeout') : I('hud.lose')) : '';
  return (
    <div className="idle-ui act-hud" data-touch={touch ? '1' : '0'} data-testid="act-hud" aria-label={I('action.hud')}>
      <div className="act-top">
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
        {result && (
          <b className="act-result" data-win={snap.winner === 'A' ? '1' : '0'} data-testid="act-result">
            {result}
          </b>
        )}
        {preview && <small className="act-preview">{I('action.preview')}</small>}
      </div>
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
