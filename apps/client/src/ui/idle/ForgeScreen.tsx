import { useState } from 'react';
import { IDLE_GEAR_SLOTS, IDLE_FORGE_BATCH_MAX, bestBlueprint, forgeCost, type IdleCharState, type IdleErr } from '@dtl/shared';
import { Button } from '../u2/win';
import { type ForgeMade, type IdleApi, useIdleView } from './api';
import { ItemCard } from './BuildScreen';
import { I, Sec, bpName, fmt, oreName, pct, qualityName, signed } from './common';
import { IDLE_DATA, bpProgress, forgeQualityOdds } from './model';

interface Outcome {
  slot: string;
  made: ForgeMade[];
  dLc: number;
}

/**
 * Màn Luyện Bảo: mỗi ô dùng Đồ Phổ tốt nhất đã mở; rèn ×1 hoặc ×3. Hiện chi phí, xác suất phẩm chất, tiến độ mảnh,
 * và kết quả (món mới, có tự mặc không, Δ lực chiến do server tính bằng mô phỏng).
 */
export function ForgeScreen({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [out, setOut] = useState<Outcome | null>(null);
  const [err, setErr] = useState<IdleErr | null>(null);
  // bestBlueprint chỉ đọc level + shards từ trạng thái
  const st = v as unknown as IdleCharState;
  return (
    <div className="idle-screen" data-testid="idle-forge">
      <Sec title={I('forge.res')}>
        <div className="idle-chips">
          <span className="idle-chip">
            {I('hdr.stone')} <b>{fmt(v.linhThach)}</b>
          </span>
          {Object.entries(v.ores).map(([k, n]) => (
            <span className="idle-chip" key={k}>
              {oreName(k)} <b>{fmt(n)}</b>
            </span>
          ))}
        </div>
        {out && (
          <div className="idle-forged" role="status" data-testid="idle-forged">
            <span>{I('forge.made', { n: out.made.length })}</span>
            {out.made.map((m, i) => (
              <b key={i} data-q={m.item.q}>
                {qualityName(m.item.q)}
                {m.equipped ? ' ✓' : ''}
              </b>
            ))}
            <small>
              {I('hdr.lc')} {signed(Math.round(out.dLc))}
            </small>
          </div>
        )}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I('err.' + err)}
          </p>
        )}
      </Sec>
      <Sec title={I('forge.list')} aside={<small>{I('forge.hint')}</small>}>
        {IDLE_GEAR_SLOTS.map((slot) => {
          const best = bestBlueprint(st, IDLE_DATA, slot);
          const it = v.items[slot];
          const cost = best ? forgeCost(best.bp, v.level) : null;
          const pr = best ? bpProgress(best.bp, v.shards[best.bp.id] ?? 0) : null;
          const odds = best ? forgeQualityOdds(best.bp, best.lv) : [];
          const why: IdleErr | null = !best || !cost ? 'locked' : (v.ores[best.bp.ore] ?? 0) < cost.ore ? 'ore' : v.linhThach < cost.linhThach ? 'linh_thach' : null;
          const run = (count: number) => {
            void Promise.resolve(api.forge(slot, count)).then((r) => {
              if (r.ok) {
                setOut({ slot, made: r.made, dLc: r.lcAfter - r.lcBefore });
                setErr(null);
              } else setErr(r.err);
            });
          };
          return (
            <div className="idle-bp" key={slot} data-locked={best ? undefined : '1'} data-testid={'idle-bp-' + slot}>
              <div className="idle-bp-main">
                {it && <ItemCard slot={slot} it={it} level={v.level} />}
                {best && pr ? (
                  <>
                    <small className="idle-dim">
                      {bpName(best.bp.id)} · {I('forge.lv', { n: pr.level, max: best.bp.maxLevel })}
                    </small>
                    <div className="idle-bar idle-bar-s" role="progressbar" aria-label={I('forge.shards')} aria-valuemin={0} aria-valuemax={pr.need || 1} aria-valuenow={pr.maxed ? 1 : pr.have}>
                      <i style={{ width: `${pr.maxed ? 100 : Math.min(100, (pr.have / Math.max(1, pr.need)) * 100)}%` }} />
                      <span>{pr.maxed ? I('forge.maxed') : I('forge.shards.n', { have: pr.have, need: pr.need })}</span>
                    </div>
                    <small className="idle-dim">
                      {odds
                        .map((p, q) => ({ p, q }))
                        .filter((x) => x.p >= 0.005)
                        .map((x) => `${qualityName(x.q)} ${pct(x.p, x.p < 0.1 ? 1 : 0)}`)
                        .join(' · ')}
                    </small>
                  </>
                ) : (
                  <small className="idle-dim">{I('forge.locked')}</small>
                )}
              </div>
              <div className="idle-bp-act">
                {best && cost && (
                  <small className="idle-dim">
                    {fmt(cost.ore)} {oreName(best.bp.ore)}
                    <br />
                    {fmt(cost.linhThach)} {I('hdr.stone')}
                  </small>
                )}
                <span className="idle-btnrow">
                  <Button size="s" variant="primary" disabled={!!why} title={why ? I('err.' + why) : undefined} onClick={() => run(1)}>
                    {I('forge.do')}
                  </Button>
                  <Button size="s" disabled={!!why} title={why ? I('err.' + why) : undefined} onClick={() => run(IDLE_FORGE_BATCH_MAX)}>
                    ×{IDLE_FORGE_BATCH_MAX}
                  </Button>
                </span>
              </div>
            </div>
          );
        })}
      </Sec>
    </div>
  );
}
