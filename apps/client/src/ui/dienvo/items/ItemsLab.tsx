import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { t } from '@dtl/content';
import { groundAt } from '../../../base/levelCtx';
import { gearLootTier, lootColor } from '../../../render/vfx/loot';
import { I, bpName, fmt, fmtTime, oreName, qualityName } from '../../idle/common';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { cardItem, itemBench } from '../../../game/dienvo/items';
import { FORGE_NS, bpOf, effModel, forgeSim } from '../../../game/dienvo/itemLab';
import { useItemView, useLab } from './hooks';

/** Chỗ rơi: ngực nhân vật của sân (Soi: chỗ đứng của nhân vật mẫu; không có thì điểm nhìn của engine). */
function dropFrom(ctx: DienVoCtx): THREE.Vector3 {
  const a = ctx.stage?.player.ent(0);
  const x = a?.home.x ?? ctx.eng.renderPos.x;
  const z = a?.home.z ?? ctx.eng.renderPos.z;
  return new THREE.Vector3(x, groundAt(x, z) + 1.3, z);
}

/**
 * Ô xem trước 3D (góc dưới trái tấm giữa, như concept): một "cửa sổ" trong suốt nhìn xuống canvas game phía sau; camera căn tâm vào ô này
 * (`ctx.view.attach`, cùng cơ chế căn ô sân DV2-0c). "Bấm thử rơi" phát đúng hiệu ứng rơi đồ có sẵn (`Vfx.lootDrop`: viên đồ nảy, cột sáng/mực
 * theo bậc phẩm `gearLootTier` + màu `lootColor`, không đổi bảng màu). Tắt ô = canvas dừng vẽ (Workbench, `holdRender`).
 */
function Preview({ ctx }: { ctx: DienVoCtx }) {
  const el = useRef<HTMLDivElement>(null);
  const iv = useItemView(itemBench());
  const q = cardItem(iv).q;
  const [n, setN] = useState(0);
  useEffect(() => {
    ctx.view.attach(el.current);
    ctx.viewer?.reframe();
    return () => {
      ctx.view.attach(null);
      ctx.viewer?.reframe();
    };
  }, [ctx]);
  const drop = (): void => {
    const tier = gearLootTier(q);
    ctx.eng.vfx.lootDrop(dropFrom(ctx), tier, 0, undefined, undefined, lootColor(tier, q));
    setN((x) => x + 1);
  };
  return (
    <div className="dv-it-pv" ref={el} data-testid="dienvo-items-preview" data-drops={n}>
      <div className="dv-it-pv-bar">
        <button type="button" className="dv-it-chip" onClick={drop} data-testid="dienvo-items-drop" data-q={q}>
          {t('dienvo.items.drop', { q: qualityName(q) })}
        </button>
      </div>
    </div>
  );
}

const pctText = (x: number): string => `${(x * 100).toFixed(1).replace('.', ',')}%`;
const perText = (x: number): string => (Number.isFinite(x) ? fmt(Math.round(x * 10) / 10) : '—');

/**
 * Luyện Bảo mô phỏng N lần (DV2-5b): rèn Đồ Phổ đang xem ở cấp Đồ Phổ của thẻ, nhân vật mẫu (cấp của Mặc thử), N = 100/1000/10000 lần với hạt giống
 * (`pickForgeQuality` + `makeRng`, cùng phân phối `forgeQualityOdds`) → số món mỗi phẩm, lần đầu ra phẩm ≥ q, số lần rèn/chi phí trung bình cho một
 * món ≥ q (`forgeCost` theo cấp), thời gian lò. Chạy ở client, xác định theo hạt giống, không ghi gì.
 */
function ForgeLab() {
  const iv = useItemView(itemBench());
  const { b, v } = useLab();
  const bp = bpOf(iv.bp);
  const level = effModel(v.model, iv.ilvl).level;
  const s = useMemo(() => (bp ? forgeSim(bp, iv.bpLv, level, v.forgeN, v.forgeSeed) : null), [bp, iv.bpLv, level, v.forgeN, v.forgeSeed]);
  if (!bp || !s) return null;
  const top = Math.max(...s.counts.map((c) => c / s.n), ...s.odds, 1e-9);
  return (
    <section className="dv-it-forge" aria-label={t('dienvo.items.forge')} data-testid="dienvo-items-forge" data-n={s.n} data-seed={s.seed} data-counts={s.counts.join(',')} data-best={s.best}>
      <header className="dv-it-fh">
        <h4 className="dv-it-sub">{t('dienvo.items.forge')}</h4>
        <span className="dv-col-sub">{t('dienvo.items.f_sub', { bp: bpName(bp.id), n: s.bpLv, lv: level })}</span>
      </header>
      <div className="dv-it-tools">
        <span className="dv-it-grp" role="group" aria-label={t('dienvo.items.f_n')}>
          {FORGE_NS.map((n) => (
            <button key={n} type="button" className="dv-it-chip" aria-pressed={v.forgeN === n} onClick={() => b.set({ forgeN: n })} data-testid={`dienvo-items-forge-n-${n}`}>
              {t('dienvo.items.f_times', { n: fmt(n) })}
            </button>
          ))}
        </span>
        <span className="dv-it-grp">
          <span className="dv-it-seed" data-testid="dienvo-items-forge-seed">
            {t('dienvo.items.f_seed', { seed: s.seed })}
          </span>
          <button type="button" className="dv-it-chip" title={t('dienvo.items.reroll')} aria-label={t('dienvo.items.reroll')} onClick={() => b.set({ forgeSeed: Math.floor(Math.random() * 0x7fffffff) })}>
            ⟳
          </button>
        </span>
      </div>
      {/* biểu đồ thanh nằm trong cột "Rèn được": độ dài = tỉ lệ rèn được (so với phẩm nhiều nhất), vạch kim = tỉ lệ lý thuyết */}
      <table className="dv-it-ftab" data-testid="dienvo-items-forge-table" aria-describedby="dv-it-fchart">
        <caption id="dv-it-fchart">{t('dienvo.items.f_chart')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('dienvo.items.c_q')}</th>
            <th scope="col">{t('dienvo.items.f_got')}</th>
            <th scope="col">{t('dienvo.items.f_odds')}</th>
            <th scope="col">{t('dienvo.items.f_first')}</th>
            <th scope="col">{t('dienvo.items.f_per')}</th>
            <th scope="col">{t('dienvo.items.f_cost')}</th>
          </tr>
        </thead>
        <tbody>
          {s.counts.map((c, q) => (
            <tr key={q} data-q={q} data-n={c} className="dv-it-bcol">
              <th scope="row">{qualityName(q)}</th>
              <td className="dv-it-bar-c">
                <span className="dv-it-bt" aria-hidden="true">
                  <i style={{ width: `${(c / s.n / top) * 100}%` }} />
                  <b style={{ left: `${(s.odds[q]! / top) * 100}%` }} />
                </span>
                <span>
                  {fmt(c)} <small>{pctText(c / s.n)}</small>
                </span>
              </td>
              <td>{pctText(s.odds[q]!)}</td>
              <td>{s.firstAtLeast[q] ? `#${s.firstAtLeast[q]}` : '—'}</td>
              <td>{perText(s.perAtLeast[q]!)}</td>
              <td>{Number.isFinite(s.perAtLeast[q]!) ? `${fmt(Math.round(s.perAtLeast[q]! * s.cost.ore))} · ${fmt(Math.round(s.perAtLeast[q]! * s.cost.linhThach))}` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dv-it-ftot" data-testid="dienvo-items-forge-total">
        {t('dienvo.items.f_total', {
          ore: oreName(s.ore),
          per: `${fmt(s.cost.ore)} · ${fmt(s.cost.linhThach)}`,
          sum: `${fmt(s.total.ore)} · ${fmt(s.total.linhThach)}`,
          stone: I('hdr.stone'),
          time: fmtTime(s.seconds),
        })}
      </p>
    </section>
  );
}

/**
 * Dải dưới của tấm Vật phẩm (DV2-5b): ô xem trước 3D (bật/tắt) + Luyện Bảo mô phỏng. Ô xem trước tắt thì canvas game dừng vẽ (tiết kiệm GPU).
 */
export function ItemsLab({ ctx }: { ctx: DienVoCtx }) {
  const { b, v } = useLab();
  return (
    <div className="dv-it-lab" data-pv={v.preview} data-testid="dienvo-items-lab">
      <div className="dv-it-pvcol">
        <header className="dv-it-pvh">
          <h4 className="dv-it-sub">{t('dienvo.items.pv')}</h4>
          <button type="button" className="dv-it-chip" aria-pressed={v.preview} onClick={() => b.set({ preview: !v.preview })} data-testid="dienvo-items-pv-toggle">
            {v.preview ? t('dienvo.items.pv_off') : t('dienvo.items.pv_on')}
          </button>
        </header>
        {v.preview ? <Preview ctx={ctx} /> : <p className="dv-hint dv-it-pvoff">{t('dienvo.items.pv_hold')}</p>}
      </div>
      <ForgeLab />
    </div>
  );
}
