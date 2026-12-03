import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { t } from '@dtl/content';
import { QUALITIES } from '../../base/quality';
import { getVolume, setVolume, unlockAudio, type VolumeKey } from '../../game/audio/audio';
import { Game } from '../../game/engine';
import { IDLE_CAM_MODES } from '../../game/idle/director';
import { set as setUI, useUI } from '../store';
import { BrushButton, InkRange } from '../u2/tm';
import type { IdleApi } from './api';
import { I, term } from './common';
import { LONG_UYEN_STYLE_KEYS } from '../../render/weapons/longUyen/styles';
import { FPS_CAPS, POWER_SAVERS, type DotPrefs, getIdleSettings, setIdleSettings, subscribeIdleSettings } from './idleSettings';
import './settings.css';

const VOLUMES: VolumeKey[] = ['master', 'music', 'sfx'];
const DOT_LABEL: Record<keyof DotPrefs, () => string> = { km: () => term('cultivate'), forge: () => term('forge'), boss: () => term('stageBoss') };

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="st-grp">
      <h4>{title}</h4>
      {children}
    </section>
  );
}
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="st-row">
      <span className="st-label">
        {label}
        {hint && <small className="idle-dim">{hint}</small>}
      </span>
      <span className="st-ctl">{children}</span>
    </div>
  );
}

function Volume({ k }: { k: VolumeKey }) {
  const [v, setV] = useState(() => Math.round(getVolume(k) * 100));
  return (
    <Row label={t('ui.settings.vol.' + k)}>
      <InkRange
        min={0}
        max={100}
        step={5}
        value={v}
        aria-label={t('ui.settings.vol.' + k)}
        onChange={(e) => {
          unlockAudio();
          const n = Number(e.target.value);
          setVolume(k, n / 100);
          setV(n);
        }}
      />
      <b className="st-val">{v}%</b>
    </Row>
  );
}

/**
 * Trang Thiết Lập (U5, đề xuất UI/UX 30/11 §4.6): Âm thanh (âm lượng chung/nhạc/hiệu ứng, kho `game/audio` sẵn có), Hình & hiệu năng (chất lượng,
 * giới hạn FPS), Tiết kiệm pin (Tắt/Tự/Bật), Chấm Báo (bật/tắt từng loại), Kết nối. `fpsCap`/`powerSaver` lưu ở `idleSettings.ts`; sân khấu đọc để áp dụng.
 * Chưa làm (cần hàm ngoài vùng UI): "Tắt tiếng khi tab nền" (audio.ts chưa có tạm lặng không lưu), xóa dữ liệu/sao lưu (server chưa có tin).
 */
export function SettingsScreen({ api }: { api: IdleApi }) {
  const s = useSyncExternalStore(subscribeIdleSettings, getIdleSettings);
  const quality = useUI((u) => u.quality);
  const link = useSyncExternalStore(api.link?.subscribe ?? (() => () => undefined), () => api.link?.status() ?? (api.remote ? 'ok' : 'local'));
  const setQuality = (q: string) => {
    Game.current?.setQuality(q);
    setUI({ quality: q });
  };
  return (
    <div className="idle-screen st tm-weighty" data-testid="idle-settings">
      <Group title={I('set.audio')}>
        {VOLUMES.map((k) => (
          <Volume key={k} k={k} />
        ))}
      </Group>

      <Group title={I('set.gfx')}>
        <Row label={t('ui.settings.quality')}>
          {QUALITIES.map((q) => (
            <BrushButton key={q} variant="text" size="s" selected={quality === q} onClick={() => setQuality(q)}>
              {t('ui.settings.q.' + q)}
            </BrushButton>
          ))}
        </Row>
        <Row label={I('set.fps')} hint={I('set.fps.hint')}>
          {FPS_CAPS.map((c) => (
            <BrushButton key={c} variant="text" size="s" selected={s.fpsCap === c} onClick={() => setIdleSettings({ fpsCap: c })} data-testid={'idle-fps-' + c}>
              {c === 0 ? I('set.fps.auto') : String(c)}
            </BrushButton>
          ))}
        </Row>
      </Group>

      <Group title={I('set.power')}>
        <Row label={I('set.power.mode')} hint={I('set.power.hint')}>
          {POWER_SAVERS.map((m) => (
            <BrushButton key={m} variant="text" size="s" selected={s.powerSaver === m} onClick={() => setIdleSettings({ powerSaver: m })} data-testid={'idle-power-' + m}>
              {I('set.power.' + m)}
            </BrushButton>
          ))}
        </Row>
      </Group>

      <Group title={I('set.cutin')}>
        <Row label={I('set.cutin')} hint={I('set.cutin.hint')}>
          <BrushButton variant="text" size="s" selected={s.cutin} onClick={() => setIdleSettings({ cutin: !s.cutin })} data-testid="idle-cutin">
            {s.cutin ? I('set.on') : I('set.off')}
          </BrushButton>
        </Row>
      </Group>

      <Group title={I('set.cam')}>
        <Row label={I('set.cam')} hint={I('set.cam.hint')}>
          {IDLE_CAM_MODES.map((m) => (
            <BrushButton key={m} variant="text" size="s" selected={s.camMode === m} onClick={() => setIdleSettings({ camMode: m })} data-testid={'idle-cam-' + m}>
              {I('set.cam.' + m)}
            </BrushButton>
          ))}
        </Row>
      </Group>

      <Group title={I('set.sword')}>
        <Row label={I('set.sword')} hint={I('set.sword.hint')}>
          {LONG_UYEN_STYLE_KEYS.map((k) => (
            <BrushButton key={k} variant="text" size="s" selected={s.swordStyle === k} onClick={() => setIdleSettings({ swordStyle: k })} data-testid={'idle-sword-' + k}>
              {I('set.sword.' + k)}
            </BrushButton>
          ))}
        </Row>
      </Group>

      <Group title={term('badge')}>
        {(Object.keys(DOT_LABEL) as (keyof DotPrefs)[]).map((k) => (
          <Row key={k} label={DOT_LABEL[k]()}>
            <BrushButton variant="text" size="s" selected={s.dots[k]} onClick={() => setIdleSettings({ dots: { [k]: !s.dots[k] } })} data-testid={'idle-dot-' + k}>
              {s.dots[k] ? I('set.on') : I('set.off')}
            </BrushButton>
          </Row>
        ))}
      </Group>

      <Group title={I('set.net')}>
        <Row label={I('set.net.status')}>
          <b className="st-link" data-status={link} data-testid="idle-link">{I('set.net.' + link)}</b>
        </Row>
      </Group>
    </div>
  );
}
