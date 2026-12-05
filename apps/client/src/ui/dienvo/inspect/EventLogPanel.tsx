import { useEffect, useMemo, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { filterRows, LOG_GROUPS, type LogGroup, type LogRow } from '../../../game/dienvo/eventLog';
import './camlog.css';

/** Số dòng vẽ tối đa (sau lọc); còn lại ghi "còn n dòng" (lọc / tìm để thu hẹp). */
const SHOW_MAX = 300;

/** Giây trận → `m:ss,mmm`. */
export const logTime = (s: number): string => {
  const ms = Math.max(0, Math.round(s * 1000));
  const m = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

const nameOf = (id: string, idx: number): string => (idx === 0 || id === 'ally' ? t('dienvo.log.me') : id ? t(`mon.${id}`) : `#${idx}`);
const skillOf = (id: string): string => (id ? t(`skill.${id}.name`) : '');

/** Dòng chữ của một cue (i18n `dienvo.log.k.*` + tên thực thể / chiêu). */
export function rowText(r: LogRow): string {
  const who = r.src >= 0 ? nameOf(r.who, r.src) : '';
  const whom = r.dst >= 0 ? nameOf(r.whom, r.dst) : '';
  switch (r.k) {
    case 'cast':
    case 'swing':
      return [who, r.skill ? skillOf(r.skill) : t('dienvo.log.basic'), whom && `→ ${whom}`].filter(Boolean).join(' ');
    case 'hit':
      return `${who} → ${whom} ${r.v}${r.crit ? ` ${t('dienvo.log.crit')}` : ''}${r.kill ? ` ${t('dienvo.log.kill')}` : ''}${r.skill ? ` · ${skillOf(r.skill)}` : ''}`;
    case 'heal':
      return `${who} +${r.v}`;
    case 'stun':
      return `${whom} ${r.v} s`;
    case 'death':
    case 'spawn':
      return `${who}${r.boss ? ` ${t('dienvo.log.boss')}` : ''}`;
    case 'wave':
      return t('dienvo.log.wave_n', { n: r.v });
    case 'mech':
      return `${who} ${r.skill}`;
    case 'end':
      return r.skill;
    default:
      return '';
  }
}

const kLabel = (k: LogRow['k']): string => t(`dienvo.log.k.${k}`);
const gLabel = (g: LogGroup): string => t(`dienvo.log.g.${g}`);

/** Vẽ lại khi nhật ký đổi (cue mới ở Chơi tay, tua) + kiểm trận Phát lại đổi mỗi 500 ms. */
function useLog(ctx: DienVoCtx): number {
  const [n, bump] = useState(0);
  useEffect(() => {
    const L = ctx.eventLog;
    const off = L.onChange(() => bump((x) => x + 1));
    let run = ctx.stage?.devRun;
    const id = window.setInterval(() => {
      const r = ctx.stage?.devRun;
      if (r !== run) {
        run = r;
        bump((x) => x + 1);
      }
    }, 500);
    return () => {
      off();
      window.clearInterval(id);
    };
  }, [ctx]);
  return n;
}

/**
 * Nhật ký sự kiện trận (DV2-6b, mục "Nhật ký trận" của mô-đun Trận): cue của trận đang chạy (chiêu, trúng, chết, đợt, cơ chế) kèm thời điểm; bấm một
 * dòng = tua Transport tới khung đó rồi Dừng. Phát lại / Soi: cả trận biết trước; Chơi tay: ghi theo thời gian thực, tua lùi = dựng lại cùng hạt giống
 * (khớp khi không lái tay). Logic ở game/dienvo/eventLog.ts (`__dienvo.events`).
 */
export function EventLogPanel({ ctx }: { ctx: DienVoCtx }) {
  const ver = useLog(ctx);
  const L = ctx.eventLog;
  const [groups, setGroups] = useState<ReadonlySet<LogGroup>>(() => new Set<LogGroup>(['cast', 'death', 'wave', 'other']));
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  // `ver` đổi khi nhật ký đổi (cue mới, tua, trận mới)
  const all = useMemo(() => (ver >= 0 ? L.rows() : []), [L, ver]);
  const rows = useMemo(() => filterRows(all, groups, q), [all, groups, q]);
  const src = L.source;
  if (!src) return <p className="dv-hint">{t('dienvo.log.none')}</p>;
  const toggle = (g: LogGroup): void => {
    const s = new Set(groups);
    if (s.has(g)) s.delete(g);
    else s.add(g);
    setGroups(s);
  };
  const seek = (r: LogRow): void => {
    setErr('');
    L.seek(r).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
  };
  const cur = L.current;
  return (
    <section className="dv-group dv-log" data-testid="dienvo-log" data-src={src} data-rows={all.length} data-busy={L.busy}>
      <div className="dv-row dv-log-filter" role="group" aria-label={t('dienvo.log.filter')}>
        {LOG_GROUPS.map((g) => (
          <button key={g} type="button" className="dv-tl-btn" aria-pressed={groups.has(g)} onClick={() => toggle(g)} data-testid={`dienvo-log-g-${g}`}>
            {gLabel(g)}
          </button>
        ))}
        <input className="dv-log-q" type="search" value={q} placeholder={t('dienvo.log.search')} aria-label={t('dienvo.log.search')} onChange={(e) => setQ(e.currentTarget.value)} />
      </div>
      <p className="dv-hint" data-testid="dienvo-log-count">
        {t('dienvo.log.count', { n: rows.length, all: all.length, now: logTime(L.now()) })}
        {src === 'action' && (
          <>
            {' · '}
            <button type="button" className="dv-tl-btn" onClick={() => L.clear()} data-testid="dienvo-log-clear">
              {t('dienvo.log.clear')}
            </button>
          </>
        )}
      </p>
      <ol className="dv-log-list" data-testid="dienvo-log-list">
        {rows.slice(0, SHOW_MAX).map((r) => (
          <li key={r.i} data-group={r.group} aria-current={cur && cur.i === r.i && cur.t === r.t ? 'true' : undefined}>
            <button type="button" disabled={L.busy} onClick={() => seek(r)} title={t('dienvo.log.seek_hint', { f: r.frame })} data-testid={`dienvo-log-row-${r.i}`}>
              <span className="dv-log-t">{logTime(r.t)}</span>
              <span className="dv-log-k">{kLabel(r.k)}</span>
              <span className="dv-log-x">{rowText(r)}</span>
            </button>
          </li>
        ))}
      </ol>
      {rows.length > SHOW_MAX && <p className="dv-hint">{t('dienvo.log.more', { n: rows.length - SHOW_MAX })}</p>}
      {err && <p className="dv-mon-warn">{err}</p>}
      <p className="dv-hint">{src === 'action' ? t('dienvo.log.note_action') : t('dienvo.log.note_replay')}</p>
    </section>
  );
}
