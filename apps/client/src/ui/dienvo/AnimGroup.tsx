import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { FLAGS } from '../../base/flags';
import { MARKS, type AnimBench, type AnimClip, type AnimHold } from '../../game/dienvo/anim';
import type { DvCamera } from '../../game/dienvo/camera';
import { reloadWith } from '../../game/dienvo/reload';

/** Nhóm Animation: chọn nhân vật/quái, lọc clip, Diễn (đường thật của game), Giữ/Phát, tua từng khung, dừng ở mốc, A/B animx. */
export function AnimGroup({ bench, cam }: { bench: AnimBench; cam: DvCamera }) {
  const [subject, setSubject] = useState(bench.subject);
  const [clips, setClips] = useState<AnimClip[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState('');
  const [hold, setHold] = useState<AnimHold | null>(null);
  const [msg, setMsg] = useState('');
  const refresh = (): void => setClips(bench.clips());
  useEffect(() => {
    refresh();
    const id = window.setInterval(() => setHold(bench.state()), 150);
    // model nạp muộn / quái mới vào sân / đổi hướng tu (model khác bộ clip): tự lấy lại danh sách mỗi giây khi bộ clip đổi
    const id2 = window.setInterval(() => setClips((c) => {
      const n = bench.clips();
      return n.length === c.length && n.every((x, i) => x.name === c[i]!.name) ? c : n;
    }), 1000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(id2);
    };
  }, [bench, subject]);
  useEffect(() => () => bench.release(), [bench]);
  const shown = clips.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()));
  const cur = clips.find((c) => c.name === sel);
  const go = (ok: boolean): void => setMsg(ok ? '' : t('dienvo.anim.none'));
  return (
    <section className="dv-group" data-testid="dienvo-anim">
      <h4>{t('dienvo.anim.title')}</h4>
      <div className="dv-row">
        {(['me', 'foe'] as const).map((s) => (
          <BrushButton
            key={s}
            size="s"
            variant="ink"
            selected={subject === s}
            onClick={() => {
              bench.setSubject(s);
              setSubject(s);
              setSel('');
            }}
            data-testid={`dienvo-anim-${s}`}
          >
            {s === 'me' ? t('dienvo.anim.me') : t('dienvo.anim.foe')}
          </BrushButton>
        ))}
        <BrushButton size="s" variant="ink" onClick={() => { const p = bench.position(); if (p) cam.focus(p); }} data-testid="dienvo-anim-focus">
          {t('dienvo.anim.focus')}
        </BrushButton>
        <BrushButton size="s" variant="text" onClick={refresh} data-testid="dienvo-anim-refresh">
          {t('dienvo.anim.refresh')}
        </BrushButton>
      </div>
      <input type="search" className="dv-wide" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dienvo.anim.filter')} data-testid="dienvo-anim-filter" />
      <select className="dv-wide" size={6} value={sel} onChange={(e) => setSel(e.target.value)} data-testid="dienvo-anim-list">
        {shown.map((c) => (
          <option key={c.name} value={c.name}>
            {`${c.name} · ${c.dur.toFixed(2)}s`}
          </option>
        ))}
      </select>
      {clips.length === 0 && <p className="dv-hint">{t('dienvo.anim.empty')}</p>}
      <div className="dv-row">
        <BrushButton size="s" variant="gold" disabled={!sel} onClick={() => go(bench.play(sel))} data-testid="dienvo-anim-play">
          {t('dienvo.anim.play')}
        </BrushButton>
        <BrushButton size="s" variant="ink" disabled={!sel} onClick={() => go(bench.hold(sel, 0, true))} data-testid="dienvo-anim-loop">
          {t('dienvo.anim.loop')}
        </BrushButton>
        <BrushButton size="s" variant="ink" disabled={!hold} onClick={() => go(bench.nudge(-1))} data-testid="dienvo-anim-prev">
          ◀
        </BrushButton>
        <BrushButton size="s" variant="ink" disabled={!hold} onClick={() => go(bench.nudge(1))} data-testid="dienvo-anim-next">
          ▶
        </BrushButton>
        <BrushButton size="s" variant="text" disabled={!hold} onClick={() => { bench.release(); setHold(null); }} data-testid="dienvo-anim-release">
          {t('dienvo.anim.release')}
        </BrushButton>
      </div>
      {hold && (
        <>
          <input type="range" className="dv-wide" min={0} max={hold.dur} step={1 / 30} value={hold.t} onChange={(e) => go(bench.hold(hold.name, Number(e.target.value), false))} data-testid="dienvo-anim-scrub" />
          <div className="dv-row">
            {MARKS.map((m) => (
              <BrushButton key={m} size="s" variant="ink" onClick={() => go(bench.mark(m))} data-testid={`dienvo-anim-mark-${Math.round(m * 100)}`}>
                {`${Math.round(m * 100)}%`}
              </BrushButton>
            ))}
          </div>
          <p className="dv-hint" data-testid="dienvo-anim-state">{`${hold.name} · ${hold.t.toFixed(2)} / ${hold.dur.toFixed(2)} s`}</p>
        </>
      )}
      {cur && !hold && <p className="dv-hint">{`${cur.name} · ${cur.dur.toFixed(2)} s`}</p>}
      {msg && <p className="dv-err" role="alert">{msg}</p>}
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={FLAGS.animx} onClick={() => !FLAGS.animx && reloadWith({ animx: null })} data-testid="dienvo-animx-on">
          {t('dienvo.anim.animx_on')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={!FLAGS.animx} onClick={() => FLAGS.animx && reloadWith({ animx: '0' })} data-testid="dienvo-animx-off">
          {t('dienvo.anim.animx_off')}
        </BrushButton>
      </div>
    </section>
  );
}
