import { SETS, t } from '@dtl/content';
import type { ReactNode } from 'react';
import { bpShort, qualityName, slotName } from '../../idle/common';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { findItem, pickItem } from '../../../game/dienvo/library';
import { QUALITIES, bpById, cardOdds, cardQuality, gearIconIds, ilvlRange, itemBench, realmLabel, setById, type ItemQ } from '../../../game/dienvo/items';
import { EnumField, NumField } from '../inspect/controls';
import type { KnobSpec } from '../inspect/source';
import { useItemView } from './ItemsPanel';

const noop = (): void => undefined;

/** Một hàng điều khiển cùng khung với hàng núm (`.dv-k`), không chấm "đã đổi" / đặt lại: đây là trạng thái xem, không phải núm. */
function Row({ kind, k, children }: { kind: string; k: string; children: ReactNode }) {
  return (
    <div className="dv-k" data-kind={kind} data-item-ctl={k} data-testid="dienvo-items-ctl">
      {children}
      <span className="dv-k-end" />
    </div>
  );
}

const enumSpec = (v: string, options: readonly string[]): KnobSpec => ({ v, kind: 'enum', options });
const numSpec = (v: number, min: number, max?: number): KnobSpec => ({ v, min, ...(max !== undefined ? { max } : {}), step: 1 });

const qLabel = (o: string): string => (o === 'seed' ? t('dienvo.items.q_seed') : qualityName(Number(o)));
const bpLabel = (id: string): string => {
  const bp = bpById(id);
  return bp ? `${slotName(bp.slot)} · ${bpShort(id)} · ${realmLabel(bp.realm)}` : id;
};
const setLabel = (id: string): string => (id ? t(`set.${id}.name`) : t('dienvo.items.set_none'));

/**
 * Thanh tra của mô-đun Vật phẩm (DV2-5a): mẫu (Đồ Phổ) · phẩm (hoặc rèn theo hạt giống) · khí giai · cấp Đồ Phổ · hạt giống · bộ · số món,
 * dùng điều khiển chuẩn của Thanh tra (`inspect/controls.tsx`). Trạng thái xem của thẻ, không phải núm `tunables`: không ghi gì, không hoàn tác.
 * Kèm tỉ lệ rèn từng phẩm (`forgeQualityOdds`) và phẩm rút được với hạt giống (`pickForgeQuality`) — chỉ đọc.
 */
export function ItemsInspector({ ctx }: { ctx: DienVoCtx }) {
  const b = itemBench();
  const v = useItemView(b);
  const bp = bpById(v.bp);
  const r = bp ? ilvlRange(bp) : { min: 1, max: 1 };
  const set = setById(v.set);
  const odds = cardOdds(v);
  const rolled = cardQuality({ ...v, q: 'seed' });
  const pickBp = (id: string): void => {
    b.set({ bp: id });
    const it = findItem(ctx.lib, 'item', id);
    if (it) void pickItem(ctx, it);
  };
  const id = (k: string): string => `dv-it-${k}`;
  return (
    <section className="dv-it-insp dv-knobs" aria-label={t('dienvo.items.insp')} data-testid="dienvo-items-insp">
      <Row kind="enum" k="bp">
        <EnumField spec={enumSpec(v.bp, gearIconIds())} value={v.bp} onEdit={pickBp} onCommit={noop} label={t('dienvo.items.c_bp')} id={id('bp')} optionLabel={bpLabel} />
      </Row>
      <Row kind="enum" k="q">
        <EnumField
          spec={enumSpec(String(v.q), [...QUALITIES.map(String), 'seed'])}
          value={String(v.q)}
          onEdit={(o) => b.set({ q: (o === 'seed' ? 'seed' : Number(o)) as ItemQ })}
          onCommit={noop}
          label={t('dienvo.items.c_q')}
          id={id('q')}
          optionLabel={qLabel}
        />
      </Row>
      <Row kind="num" k="ilvl">
        <NumField spec={numSpec(v.ilvl, r.min, r.max)} value={v.ilvl} onEdit={(x) => b.set({ ilvl: x })} onCommit={noop} label={t('dienvo.items.c_ilvl')} id={id('ilvl')} />
      </Row>
      <Row kind="num" k="bpLv">
        <NumField spec={numSpec(v.bpLv, 1, bp?.maxLevel ?? 1)} value={v.bpLv} onEdit={(x) => b.set({ bpLv: x })} onCommit={noop} label={t('dienvo.items.c_bplv')} id={id('bplv')} />
      </Row>
      <Row kind="num" k="seed">
        <NumField spec={numSpec(v.seed, 0)} value={v.seed} onEdit={(x) => b.set({ seed: x })} onCommit={noop} label={t('dienvo.items.c_seed')} id={id('seed')} />
      </Row>
      <div className="dv-it-roll" data-testid="dienvo-items-roll">
        <button type="button" className="dv-k-reset" title={t('dienvo.items.reroll')} aria-label={t('dienvo.items.reroll')} onClick={() => b.set({ seed: Math.floor(Math.random() * 0x7fffffff) })}>
          ⟳
        </button>
        <span>{t('dienvo.items.rolled', { seed: v.seed, q: qualityName(rolled) })}</span>
      </div>
      <table className="dv-it-odds" aria-label={t('dienvo.items.odds', { n: v.bpLv })}>
        <caption>{t('dienvo.items.odds', { n: v.bpLv })}</caption>
        <tbody>
          {odds.map((p, q) => (
            <tr key={q} data-on={q === rolled}>
              <th>{qualityName(q)}</th>
              <td>
                <i style={{ width: `${Math.max(1, Math.round(p * 100))}%` }} />
              </td>
              <td>{(p * 100).toFixed(1).replace('.', ',')}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Row kind="enum" k="set">
        <EnumField spec={enumSpec(v.set, ['', ...SETS.map((s) => s.id)])} value={v.set} onEdit={(o) => b.set({ set: o, pieces: setById(o) ? Math.max(...setById(o)!.tiers.map((x) => x.n)) : 0 })} onCommit={noop} label={t('dienvo.items.c_set')} id={id('set')} optionLabel={setLabel} />
      </Row>
      {set && (
        <Row kind="num" k="pieces">
          <NumField spec={numSpec(v.pieces, 0, set.pieces.length)} value={v.pieces} onEdit={(x) => b.set({ pieces: x })} onCommit={noop} label={t('dienvo.items.c_pieces')} id={id('pieces')} />
        </Row>
      )}
      <p className="dv-hint">{t('dienvo.items.hint')}</p>
    </section>
  );
}
