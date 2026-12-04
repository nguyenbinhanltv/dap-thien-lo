import { useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { t } from '@dtl/content';
import { QUALITIES } from '../../base/quality';
import { getVolume, setVolume, unlockAudio, type VolumeKey } from '../../game/audio/audio';
import { Game } from '../../game/engine';
import { IDLE_CAM_MODES } from '../../game/idle/director';
import { set as setUI, useUI } from '../store';
import { InkRange, JadeToggle } from '../u2/tm';
import type { IdleApi } from './api';
import { I, term } from './common';
import { LONG_UYEN_STYLE_KEYS } from '../../render/weapons/longUyen/styles';
import { FPS_CAPS, POWER_SAVERS, type DotPrefs, getIdleSettings, setIdleSettings, subscribeIdleSettings } from './idleSettings';
import './settings.css';

const VOLUMES: VolumeKey[] = ['master', 'music', 'sfx'];
const DOT_LABEL: Record<keyof DotPrefs, () => string> = { km: () => term('cultivate'), forge: () => term('forge'), boss: () => term('stageBoss') };

/** Một đoạn của cuộn Thiết Lập: tiêu đề thư pháp + nét cọ; `i` = thứ tự để các đoạn nổi từ sương nối đuôi (vòng #C20). */
function Group({ title, i, children }: { title: string; i: number; children: ReactNode }) {
  return (
    <section className="st-grp" style={{ ['--st-i' as string]: i } as CSSProperties}>
      <h4 className="st-h">{title}</h4>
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

/** Phím trong nhóm ấn chọn một: ←→↑↓ đi vòng, Home/End về đầu/cuối; trả chỉ số mới hoặc -1 (phím khác). Thuần để test. */
export function seekChoice(key: string, index: number, count: number): number {
  if (count <= 0) return -1;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return -1;
}

export interface SealOption<T> {
  value: T;
  label: string;
  testId?: string;
}

/**
 * Nhóm chọn một dạng "ấn mực trên nét cọ" (vòng #C20): `role="radiogroup"`, mỗi lựa chọn `role="radio"`; Tab chỉ dừng ở lựa chọn đang dùng,
 * phím mũi tên / Home / End chọn luôn (như `Segmented` của kit cũ). Lựa chọn đang dùng = vệt mực đậm chữ giấy + chỉ kim dưới chân; vừa chọn
 * thì vệt mực đóng xuống (`data-stamp`). Chọn / lưu qua `onChange`, y như các nút cọ trước đây.
 */
export function SealChoice<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly SealOption<T>[]; value: T; onChange: (v: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [stamp, setStamp] = useState<T | null>(null);
  const cur = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const pick = (v: T) => {
    if (v !== value) setStamp(v);
    onChange(v);
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = seekChoice(e.key, i, options.length);
    if (n < 0) return;
    e.preventDefault();
    e.stopPropagation();
    pick(options[n]!.value);
    refs.current[n]?.focus();
  };
  return (
    <span className="st-seals" role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === cur ? 0 : -1}
            className="st-seal"
            data-stamp={on && stamp === o.value ? '' : undefined}
            data-testid={o.testId}
            onClick={() => pick(o.value)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span>{o.label}</span>
          </button>
        );
      })}
    </span>
  );
}

/** Công tắc bật / tắt của cuộn Thiết Lập: hạt ngọc `JadeToggle` (`role="switch"`) + chữ trạng thái thư pháp; cả nhãn là vùng chạm ≥ 44 px. */
function InkSwitch({ label, on, onToggle, testId }: { label: string; on: boolean; onToggle: () => void; testId: string }) {
  return (
    <label className="st-sw" data-on={on || undefined}>
      <JadeToggle checked={on} onChange={onToggle} aria-label={label} data-testid={testId} />
      <b className="st-sw-t" aria-hidden="true">
        {on ? I('set.on') : I('set.off')}
      </b>
    </label>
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
 * Vòng #C20: một "cuộn thiết lập" mực trên giấy: tiêu đề đoạn thư pháp + nét cọ, chọn một = `SealChoice` (radiogroup ấn mực), bật/tắt = `InkSwitch`
 * (switch hạt ngọc), âm lượng = nét cọ + hạt kim; các đoạn nổi từ sương nối đuôi. Giá trị lưu và hành vi không đổi.
 * Chưa làm (cần hàm ngoài vùng UI): "Tắt tiếng khi tab nền" (audio.ts chưa có tạm lặng không lưu), xóa dữ liệu/sao lưu (server chưa có tin).
 */
export function SettingsScreen({ api }: { api: IdleApi }) {
  const s = useSyncExternalStore(subscribeIdleSettings, getIdleSettings, getIdleSettings);
  const quality = useUI((u) => u.quality);
  const linkNow = () => api.link?.status() ?? (api.remote ? 'ok' : 'local');
  const link = useSyncExternalStore(api.link?.subscribe ?? (() => () => undefined), linkNow, linkNow);
  const setQuality = (q: string) => {
    Game.current?.setQuality(q);
    setUI({ quality: q });
  };
  return (
    <div className="idle-screen st tm-weighty" data-testid="idle-settings">
      <Group title={I('set.audio')} i={0}>
        {VOLUMES.map((k) => (
          <Volume key={k} k={k} />
        ))}
      </Group>

      <Group title={I('set.gfx')} i={1}>
        <Row label={t('ui.settings.quality')}>
          <SealChoice label={t('ui.settings.quality')} value={quality} onChange={setQuality} options={QUALITIES.map((q) => ({ value: q, label: t('ui.settings.q.' + q) }))} />
        </Row>
        <Row label={I('set.fps')} hint={I('set.fps.hint')}>
          <SealChoice label={I('set.fps')} value={s.fpsCap} onChange={(c) => setIdleSettings({ fpsCap: c })} options={FPS_CAPS.map((c) => ({ value: c, label: c === 0 ? I('set.fps.auto') : String(c), testId: 'idle-fps-' + c }))} />
        </Row>
      </Group>

      <Group title={I('set.power')} i={2}>
        <Row label={I('set.power.mode')} hint={I('set.power.hint')}>
          <SealChoice label={I('set.power')} value={s.powerSaver} onChange={(m) => setIdleSettings({ powerSaver: m })} options={POWER_SAVERS.map((m) => ({ value: m, label: I('set.power.' + m), testId: 'idle-power-' + m }))} />
        </Row>
      </Group>

      <Group title={I('set.cutin')} i={3}>
        <Row label={I('set.cutin')} hint={I('set.cutin.hint')}>
          <InkSwitch label={I('set.cutin')} on={s.cutin} onToggle={() => setIdleSettings({ cutin: !s.cutin })} testId="idle-cutin" />
        </Row>
      </Group>

      <Group title={I('set.cam')} i={4}>
        <Row label={I('set.cam')} hint={I('set.cam.hint')}>
          <SealChoice label={I('set.cam')} value={s.camMode} onChange={(m) => setIdleSettings({ camMode: m })} options={IDLE_CAM_MODES.map((m) => ({ value: m, label: I('set.cam.' + m), testId: 'idle-cam-' + m }))} />
        </Row>
      </Group>

      <Group title={I('set.sword')} i={5}>
        <Row label={I('set.sword')} hint={I('set.sword.hint')}>
          <SealChoice label={I('set.sword')} value={s.swordStyle} onChange={(k) => setIdleSettings({ swordStyle: k })} options={LONG_UYEN_STYLE_KEYS.map((k) => ({ value: k, label: I('set.sword.' + k), testId: 'idle-sword-' + k }))} />
        </Row>
      </Group>

      <Group title={term('badge')} i={6}>
        {(Object.keys(DOT_LABEL) as (keyof DotPrefs)[]).map((k) => (
          <Row key={k} label={DOT_LABEL[k]()}>
            <InkSwitch label={DOT_LABEL[k]()} on={s.dots[k]} onToggle={() => setIdleSettings({ dots: { [k]: !s.dots[k] } })} testId={'idle-dot-' + k} />
          </Row>
        ))}
      </Group>

      <Group title={I('set.net')} i={7}>
        <Row label={I('set.net.status')}>
          <b className="st-link" data-status={link} data-testid="idle-link">
            {I('set.net.' + link)}
          </b>
        </Row>
      </Group>
    </div>
  );
}
