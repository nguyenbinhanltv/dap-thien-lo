import { useEffect, useState } from 'react';
import { FX_TIMELINE, SKILL, t } from '@dtl/content';
import { Game, LAB_STYLE } from '../../../game/engine';
import { FX_LAYER_OFF } from '../../../game/fx/fxTimeline';
import { fxAudioReport } from '../../../game/debug/fxAudio';
import { traceSpans } from '../../../game/debug/labTrace';
import { labPoseInfo } from '../../../game/engine/lab';
import { THUYMAC_STYLE } from '../../../render/style/thuymac/env';
import { Segmented, Slider } from '../../u2/win';
import { Badge } from '../../u2';
import { type DebugPerf, set, useUI } from '../../store';
import { Act, Find, L, Sec, useGame } from './Common';
import { labBus, labBusClear, labDps, useLabBus } from './labBus';
import { budgetTone, matchAll, norm, timelineMarks, tlPos } from './model';

const FX_IDS = [...FX_TIMELINE.keys()].sort();
const SPEEDS = [100, 50, 25, 10];

/** Thanh tiến độ nhỏ (nền kit, chỉ biến `--u-*`); `frac` 0..1. */
export function MiniBar({ frac, label, tone }: { frac: number; label: string; tone?: string }) {
  return (
    <div className="lab2-bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} data-tone={tone}>
      <i style={{ width: Math.max(0, Math.min(1, frac)) * 100 + '%' }} />
    </div>
  );
}

/** S4 · HUD thử nghiệm: lớp phủ hẹp ở mép phải, không che giữa màn. DPS thật của mình + FPS/khung/ping giả + hồi chung + cửa nối + dòng sự kiện. */
export function HudOverlay({ perf, ping }: { perf: DebugPerf; ping: number }) {
  useLabBus();
  const gcdAt = useUI((s) => s.gcdAt);
  const colliders = useUI((s) => s.debugColliders);
  const traceOn = useUI((s) => s.labTraceOn);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 200);
    return () => window.clearInterval(id);
  }, []);
  const { dps, cols } = labDps();
  const bars = norm(cols);
  const gcdLeft = Math.max(0, (gcdAt - Date.now()) / 1000);
  const combo = labBus.combo?.() ?? null;
  const fake = Game.current?.fakePing ?? 0;
  const rows = labBus.events.slice(-5).reverse();
  return (
    <aside className="lab2-hud" data-testid="lab2-hud" aria-label={L('hud.title')}>
      <section>
        <h4 className="lab2-sec-h">{L('hud.title')}</h4>
        <div className="lab2-stats">
          <div>
            <b data-testid="lab2-dps">{dps}</b>
            <span>{L('hud.dps')}</span>
          </div>
          <div>
            <b>{perf.fps}</b>
            <span>{t('ui.debug.fps')}</span>
          </div>
          <div>
            <b>{perf.cpuMs.toFixed(1)}</b>
            <span>{L('hud.frame')}</span>
          </div>
          <div>
            <b>{ping + fake}</b>
            <span>{fake ? L('hud.ping_fake') : L('hud.ping')}</span>
          </div>
        </div>
        <div className="lab2-spark" aria-hidden="true">
          {bars.map((h, i) => (
            <i key={i} style={{ height: Math.max(4, h * 100) + '%' }} />
          ))}
        </div>
      </section>
      <section>
        <h4 className="lab2-sec-h">{L('hud.rhythm')}</h4>
        <div className="lab2-kv">
          <span>{L('hud.gcd')}</span>
          <b>{L('hud.sec', { a: gcdLeft.toFixed(2), b: '1,00' })}</b>
        </div>
        <MiniBar frac={gcdLeft / 1} label={L('hud.gcd')} />
        <div className="lab2-kv">
          <span>{L('hud.combo')}</span>
          <b>{combo ? L('hud.sec', { a: combo.left.toFixed(2), b: combo.total.toFixed(2) }) : L('hud.combo_none')}</b>
        </div>
        <MiniBar frac={combo ? combo.left / Math.max(0.01, combo.total) : 0} label={L('hud.combo')} />
        <div className="lab2-row-btns">
          <Act pressed={colliders} onClick={() => Game.current?.setDebugColliders(!colliders)}>
            {L('hud.hitbox')}
          </Act>
          <Act pressed={traceOn} onClick={() => set({ labTraceOn: !traceOn })}>
            {L('hud.trace')}
          </Act>
        </div>
      </section>
      <section>
        <h4 className="lab2-sec-h">{L('hud.events')}</h4>
        <ol className="lab2-events" data-testid="lab2-events">
          {rows.length === 0 && <li className="lab2-ev-none">{L('hud.none')}</li>}
          {rows.map((e) => (
            <li key={e.at + e.kind + e.note}>
              <time>{(e.at / 1000).toFixed(2)}</time>
              <span>{L('ev.' + e.kind)}</span>
              <i>{e.note}</i>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

/** S5 · Dòng thời gian: ba hàng (hiệu ứng, động tác, âm thanh), mốc trúng, tua bằng cách bấm vào trục, tốc độ, bật/tắt lớp. */
export function Timeline() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(FX_IDS.find((i) => i.startsWith('skl_')) ?? FX_IDS[0] ?? '');
  const [loop, setLoop] = useState(false);
  const [head, setHead] = useState(0);
  const [off, setOff] = useState<Set<number>>(new Set());
  const speed = useGame((g) => Math.round(g.timeScale * 100), 200) ?? 100;
  const list = matchAll(FX_IDS, q, (x) => x);
  const cur = list.includes(sel) ? sel : (list[0] ?? '');
  const events = FX_TIMELINE.get(cur)?.events ?? [];
  const pose = SKILL.get(cur.replace(/^skl_/, ''))?.pose ?? SKILL.get(FX_TIMELINE.get(cur)?.skill ?? '')?.pose ?? '';
  const info = pose ? labPoseInfo(pose) : null;
  const { marks, len } = timelineMarks(events, info?.duration ?? 0);
  const rep = cur ? fxAudioReport(events) : null;
  const hitAt = rep?.impactT ?? info?.hit?.[0] ?? null;
  useEffect(() => {
    FX_LAYER_OFF.clear();
    for (const i of off) FX_LAYER_OFF.add(i);
  }, [off]);
  useEffect(() => () => FX_LAYER_OFF.clear(), []);
  useEffect(() => {
    if (!loop || !cur) return;
    const id = window.setInterval(() => Game.current?.labFx(cur), 1600);
    return () => window.clearInterval(id);
  }, [loop, cur]);
  const setSpeed = (n: number) => {
    if (Game.current) Game.current.timeScale = n / 100;
  };
  const seek = (frac: number) => {
    const ms = Math.round(frac * len * 1000);
    setHead(frac);
    Game.current?.labSeek(cur, ms);
  };
  const flip = (track: 'fx' | 'sound') => {
    const idx = marks.map((m, i) => (m.track === track ? i : -1)).filter((i) => i >= 0);
    const allOff = idx.length > 0 && idx.every((i) => off.has(i));
    const next = new Set(off);
    for (const i of idx) (allOff ? next.delete(i) : next.add(i));
    setOff(next);
  };
  const trackOff = (track: 'fx' | 'sound') => {
    const idx = marks.map((m, i) => (m.track === track ? i : -1)).filter((i) => i >= 0);
    return idx.length > 0 && idx.every((i) => off.has(i));
  };
  const ticks = Array.from({ length: Math.floor(len / 0.1) + 1 }, (_, i) => i * 0.1).filter((_, i) => i % Math.max(1, Math.round(len / 0.1 / 8)) === 0);
  return (
    <>
      <Find value={q} onChange={setQ} label={L('find')} testId="lab2-tl-find" />
      <ul className="lab2-list lab2-list-s" data-testid="lab2-tl-list">
        {list.slice(0, 5).map((id) => (
          <li key={id}>
            <button type="button" className="lab2-row" aria-pressed={id === cur} onClick={() => { setSel(id); setOff(new Set()); }}>
              <b>{id}</b>
            </button>
          </li>
        ))}
      </ul>
      <div className="lab2-row-btns">
        <Act primary disabled={!cur} onClick={() => Game.current?.labFx(cur)}>
          {t('ui.gm.lab.fx_play')}
        </Act>
        <Act pressed={loop} disabled={!cur} onClick={() => setLoop(!loop)}>
          {t('ui.gm.lab.fx_loop')}
        </Act>
        <Act pressed={speed === 0} onClick={() => setSpeed(speed === 0 ? 100 : 0)}>
          {speed === 0 ? L('tl.play') : L('tl.pause')}
        </Act>
        <Act disabled={speed !== 0} onClick={() => Game.current && (Game.current.stepLeft += 1)}>
          {t('ui.gm.lab.step')}
        </Act>
      </div>
      <Segmented label={t('ui.gm.lab.time')} value={speed} onChange={setSpeed} options={SPEEDS.map((n) => ({ value: n, label: n + '%' }))} />
      <div className="lab2-tl" data-testid="lab2-timeline">
        <div className="lab2-ruler" aria-hidden="true">
          {ticks.map((s) => (
            <span key={s} style={{ left: tlPos(s, len) * 100 + '%' }}>
              {Math.round(s * 1000)}
            </span>
          ))}
        </div>
        {(['fx', 'anim', 'sound'] as const).map((tr) => (
          <div key={tr} className="lab2-track" data-track={tr}>
            <span className="lab2-track-name">{L('tl.' + tr)}</span>
            <div
              className="lab2-lane"
              role="slider"
              tabIndex={0}
              aria-label={L('tl.' + tr)}
              aria-valuemin={0}
              aria-valuemax={Math.round(len * 1000)}
              aria-valuenow={Math.round(head * len * 1000)}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                seek((e.clientX - r.left) / Math.max(1, r.width));
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'ArrowRight') seek(Math.min(1, head + 0.05));
                if (e.key === 'ArrowLeft') seek(Math.max(0, head - 0.05));
              }}
            >
              {tr === 'anim' && info && <i className="lab2-pose" style={{ width: tlPos(info.duration, len) * 100 + '%' }} />}
              {marks
                .map((m, i) => ({ m, i }))
                .filter(({ m }) => (tr === 'fx' ? m.track === 'fx' : tr === 'sound' ? m.track === 'sound' : false))
                .map(({ m, i }) => (
                  <i key={i} className="lab2-mark" data-off={off.has(i) ? '1' : undefined} title={m.label} style={{ left: tlPos(m.t, len) * 100 + '%' }} />
                ))}
            </div>
          </div>
        ))}
        {hitAt !== null && <b className="lab2-hit" style={{ left: `calc(var(--lab2-name) + (100% - var(--lab2-name)) * ${tlPos(hitAt, len)})` }} title={L('tl.hit')} />}
        <b className="lab2-playhead" style={{ left: `calc(var(--lab2-name) + (100% - var(--lab2-name)) * ${head})` }} aria-hidden="true" />
      </div>
      <div className="lab2-row-btns">
        <span>{L('tl.layers')}</span>
        <Act pressed={!trackOff('fx')} onClick={() => flip('fx')}>
          {L('tl.fx')}
        </Act>
        <Act pressed={!trackOff('sound')} onClick={() => flip('sound')}>
          {L('tl.sound')}
        </Act>
        {rep && (
          <Badge tone={rep.verdict === 'ok' ? 'ngoc' : 'xam'}>
            {t('ui.gm.lab.snd.v.' + rep.verdict)}
            {rep.nearestMs !== null ? ` ${rep.nearestMs > 0 ? '+' : ''}${rep.nearestMs} ms` : ''}
          </Badge>
        )}
      </div>
    </>
  );
}

const FLOORS = ['dark', 'light', 'grass', 'snow', 'dahoa', 'thuymac'] as const;
const CAMS: { id: string; dist: number; pitch?: number }[] = [
  { id: 'iso', dist: 0 },
  { id: 'near', dist: 6, pitch: 24 },
  { id: 'far', dist: 7 },
];
const SLIDERS = ['exposure', 'fog', 'night'] as const;
const slot = (s: string) => 'dtl.labStyle.' + s;

/** S6 · Phòng và ánh sáng: sáu nền giấy, camera mẫu, thanh trượt phơi sáng/sương, hai ô nhớ A/B. */
export function RoomLight() {
  const [floor, setFloor] = useState<string>(() => (Game.current?.vdWonders as { floor?: string } | null)?.floor ?? 'dahoa');
  const [vals, setVals] = useState<Record<string, number>>(() => ({ ...(Game.current?.labStyleGet() ?? {}) }));
  const refresh = () => setVals({ ...(Game.current?.labStyleGet() ?? {}) });
  return (
    <>
      <Sec title={L('room.floor')}>
        <div className="lab2-swatches" role="group" aria-label={L('room.floor')}>
          {FLOORS.map((f) => (
            <button
              key={f}
              type="button"
              className="lab2-swatch"
              data-floor={f}
              aria-pressed={floor === f}
              onClick={() => {
                if (Game.current?.labFloor(f)) {
                  setFloor(f);
                  refresh();
                }
              }}
            >
              {t('ui.gm.lab.floor.' + f)}
            </button>
          ))}
        </div>
      </Sec>
      <Sec title={L('room.time')}>
        <div className="lab2-row-btns">
          {(['dawn', 'noon', 'dusk'] as const).map((k) => (
            <Act key={k} disabled onClick={() => undefined}>
              {L('room.t_' + k)}
            </Act>
          ))}
          <span className="lab2-note">{L('room.time_wait')}</span>
        </div>
      </Sec>
      <Sec title={L('room.cam')}>
        <div className="lab2-row-btns">
          {CAMS.map((c) => (
            <Act key={c.id} onClick={() => Game.current?.labCamSet(c.dist, c.pitch)}>
              {L('room.cam_' + c.id)}
            </Act>
          ))}
        </div>
      </Sec>
      <Sec title={L('room.look')}>
        {SLIDERS.map((k) => {
          const d = LAB_STYLE.find((x) => x[0] === k);
          if (!d) return null;
          return (
            <Slider
              key={k}
              label={t('ui.gm.lab.style.' + k)}
              value={vals[k] ?? 0}
              min={d[1]}
              max={d[2]}
              step={d[3]}
              format={(v) => v.toFixed(2)}
              onChange={(v) => {
                Game.current?.labStyle(k, v);
                refresh();
              }}
            />
          );
        })}
        <div className="lab2-row-btns">
          <Act primary onClick={() => { Game.current?.labStyleReset(); refresh(); }}>
            {t('ui.gm.lab.style.reset')}
          </Act>
          <Act onClick={() => { Game.current?.labStylePreset(THUYMAC_STYLE); refresh(); }}>
            {t('ui.gm.lab.style.preset.thuymac')}
          </Act>
          {(['A', 'B'] as const).map((s) => (
            <span key={s} className="lab2-ab">
              <Act
                onClick={() => {
                  try {
                    localStorage.setItem(slot(s), JSON.stringify(Game.current?.labStyleGet() ?? {}));
                  } catch {
                    /* không lưu được: bỏ qua */
                  }
                }}
              >
                {t('ui.gm.lab.style.save', { s })}
              </Act>
              <Act
                onClick={() => {
                  try {
                    const o = JSON.parse(localStorage.getItem(slot(s)) ?? '{}') as Record<string, number>;
                    for (const k of Object.keys(o)) Game.current?.labStyle(k, o[k]!);
                  } catch {
                    /* ô nhớ hỏng: bỏ qua */
                  }
                  refresh();
                }}
              >
                {t('ui.gm.lab.style.load', { s })}
              </Act>
            </span>
          ))}
        </div>
      </Sec>
    </>
  );
}

/** Trần ngân sách desktop (CLAUDE.md): CPU 8 ms, 300 draw call, 2 triệu tam giác. */
export const BUDGET = { cpuMs: 8, drawCalls: 300, triangles: 2_000_000 };

/** S7 · Nhật ký và đo: bảng nhật ký điều khiển, cổng VFX (chưa có API trực tiếp), bảng ngân sách theo trần. */
export function LogMetrics({ perf }: { perf: DebugPerf }) {
  const traceOn = useUI((s) => s.labTraceOn);
  const rows = useGame((g) => [...(g.labTrace?.rows ?? [])], 300) ?? [];
  const ms = (n: number | null) => (n === null ? '—' : String(n));
  const budget: { id: string; v: number; max: number; text: string }[] = [
    { id: 'cpu', v: perf.cpuMs, max: BUDGET.cpuMs, text: `${perf.cpuMs.toFixed(1)} / ${BUDGET.cpuMs} ms` },
    { id: 'draw', v: perf.drawCalls, max: BUDGET.drawCalls, text: `${perf.drawCalls} / ${BUDGET.drawCalls}` },
    { id: 'tri', v: perf.triangles, max: BUDGET.triangles, text: `${Math.round(perf.triangles / 1000)}k / 2000k` },
  ];
  return (
    <>
      <Sec
        title={L('log.trace')}
        aside={
          <Act pressed={traceOn} onClick={() => set({ labTraceOn: !traceOn })}>
            {traceOn ? L('on') : L('off')}
          </Act>
        }
      >
        <table className="lab2-table" data-testid="lab2-trace">
          <thead>
            <tr>
              <th>{t('ui.gm.lab.trace.cmd')}</th>
              <th>{t('ui.gm.lab.trace.hold')}</th>
              <th>{t('ui.gm.lab.trace.ack')}</th>
              <th>{t('ui.gm.lab.trace.hit')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4}>{traceOn ? L('log.empty') : L('log.off')}</td>
              </tr>
            )}
            {rows.map((r) => {
              const s = traceSpans(r);
              return (
                <tr key={r.id}>
                  <td>{r.label}</td>
                  <td>{ms(s.hold)}</td>
                  <td>{ms(s.ack)}</td>
                  <td>{ms(s.hit)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Sec>
      <Sec title={L('log.gate')}>
        <p className="lab2-note" data-testid="lab2-gate">
          {L('log.gate_wait')}
        </p>
      </Sec>
      <Sec title={L('log.budget')} aside={<Act onClick={labBusClear}>{L('log.clear')}</Act>}>
        <table className="lab2-table" data-testid="lab2-budget">
          <tbody>
            {budget.map((b) => {
              const tone = budgetTone(b.v, b.max);
              return (
                <tr key={b.id} data-tone={tone}>
                  <th>{L('log.b_' + b.id)}</th>
                  <td>
                    <MiniBar frac={b.v / b.max} label={L('log.b_' + b.id)} tone={tone} />
                  </td>
                  <td>
                    {b.text} <Badge tone={tone === 'ok' ? 'ngoc' : 'xam'}>{L('log.t_' + tone)}</Badge>
                  </td>
                </tr>
              );
            })}
            <tr>
              <th>{L('log.b_tex')}</th>
              <td />
              <td>{L('log.tex_v', { n: perf.textures })}</td>
            </tr>
          </tbody>
        </table>
      </Sec>
    </>
  );
}
