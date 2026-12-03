import { useState } from 'react';
import { PILLS, type AlchRecipeView, type IdleErr } from '@dtl/shared';
import { BrushButton, PaperCard } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, fmt, fmtTime, herbName, pillName } from './common';
import './alch.css';
import { TmArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

const effectOf = (pill: string): string => {
  const d = PILLS.find((p) => p.id === pill);
  return d ? I('alch.effect.' + d.stat, { n: Math.round(d.pct * 100) }) : '';
};

/**
 * Luyện Đan Phòng (P7-2, kit `tm`): 3 khung mẻ (tiến độ idle, thu khi xong), danh sách công thức, tồn đan.
 * Chỉ hiển thị `view.alch` do server tính; bắt đầu/thu gửi `idle.alch.*` (server kiểm nguyên liệu, giờ, trần tồn).
 */
export function AlchPanel({ api, onBack }: { api: IdleApi; onBack: () => void }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [slot, setSlot] = useState(0);
  const [count, setCount] = useState(1);
  const a = v.alch;
  const call = (p: ReturnType<NonNullable<IdleApi['alchStart']>> | undefined) => void Promise.resolve(p).then((r) => setErr(r && !r.ok ? r.err : null));
  if (!a) return null;
  const herbIds = [...new Set(a.recipes.map((r) => r.herb))];
  const herbs = herbIds.map((h) => `${herbName(h)} ×${v.bag?.[h] ?? 0}`).join(' · ');
  const row = (r: AlchRecipeView) => {
    const n = count;
    const ok = (v.bag?.[r.herb] ?? 0) >= r.herbN * n && v.linhThach >= r.gold * n;
    return (
      <PaperCard key={r.id} className="al-recipe" data-testid={'idle-alch-recipe-' + r.id}>
        <span className="al-recipe-h">
          <TmArt id={r.pill} size={44} fallback="elixir" />
          <b>{pillName(r.pill)}</b>
        </span>
        <small>{effectOf(r.pill)}</small>
        <small className="idle-dim">{I('alch.cost', { herb: herbName(r.herb), n: r.herbN * n, stone: fmt(r.gold * n), t: fmtTime(r.sec) })}</small>
        <small className="idle-dim">{I('alch.stock', { n: r.stock, max: a.cap })}</small>
        <BrushButton variant="gold" size="s" icon="elixir" locked={!ok || !!a.slots[slot]} onClick={() => call(api.alchStart?.(slot, r.id, n))} data-testid={'idle-alch-start-' + r.id}>
          {I('alch.start')}
        </BrushButton>
      </PaperCard>
    );
  };
  return (
    <div className="idle-screen al" data-testid="idle-alch">
      <div className="al-top">
        <BrushButton variant="text" size="s" icon="left" onClick={onBack} data-testid="idle-alch-back">
          {I('alch.back')}
        </BrushButton>
        <b>{I('alch.open')}</b>
      </div>
      {!a.unlocked ? (
        <EmptyArt kind="locked">{I('alch.locked')}</EmptyArt>
      ) : (
        <>
          <div className="al-slots">
            {a.slots.map((s, i) => (
              <PaperCard key={i} selected={slot === i} className="al-slot" onClick={() => setSlot(i)} dot={!!s?.ready} dotLabel={I('dot.label')} data-testid={'idle-alch-slot-' + i}>
                {/* mẻ đang luyện / xong: tranh viên đan của công thức; khung trống: icon mực */}
                <TmArt id={s ? s.recipe.replace(/^rc_/, '') : undefined} size={40} fallback="elixir" />
                <b>{I('alch.slot', { n: i + 1 })}</b>
                <small>{!s ? I('alch.empty') : s.ready ? I('alch.done', { pill: pillName(PILLS.find((p) => 'rc_' + p.id === s.recipe)?.id ?? ''), n: s.count }) : I('alch.brewing', { pill: pillName(PILLS.find((p) => 'rc_' + p.id === s.recipe)?.id ?? ''), n: s.count, t: fmtTime((s.readyAt - v.now) / 1000) })}</small>
                {s?.ready && (
                  <BrushButton variant="gold" size="s" icon="elixir" onClick={() => call(api.alchClaim?.(i))} data-testid={'idle-alch-claim-' + i}>
                    {I('alch.claim')}
                  </BrushButton>
                )}
              </PaperCard>
            ))}
          </div>
          <div className="al-count">
            <small>{I('alch.count', { n: count })}</small>
            {Array.from({ length: a.batchMax }, (_, i) => i + 1).map((n) => (
              <BrushButton key={n} variant="text" size="s" selected={count === n} onClick={() => setCount(n)}>
                {n}
              </BrushButton>
            ))}
          </div>
          <span className="al-herbs">
            <span className="al-herbs-i" aria-hidden="true">
              {herbIds.map((h) => (
                <TmArt key={h} id={h} size={28} fallback="elixir" />
              ))}
            </span>
            <small className="idle-dim">{I('alch.herbs', { list: herbs })}</small>
          </span>
          <div className="al-recipes">{a.recipes.map(row)}</div>
          <p className="idle-note">{I('alch.rule')}</p>
          {err && (
            <p className="idle-note idle-warn" role="alert">
              {I('err.' + err)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
