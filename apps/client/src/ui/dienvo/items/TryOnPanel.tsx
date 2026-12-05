import { useMemo, useState, type ReactNode } from 'react';
import { t } from '@dtl/content';
import type { Quality } from '@dtl/shared';
import { I, fmt, qualityName, slotName } from '../../idle/common';
import { cardItem, itemBench } from '../../../game/dienvo/items';
import { DV_PATHS, type DvPath } from '../../../game/dienvo/scene';
import { DUEL_SEC, PLUS_MAX, duelPair, effModel, trend, tryBuilds, tryPower, tryStats, type DuelResult, type StatRow } from '../../../game/dienvo/itemLab';
import { BoolField, EnumField, NumField } from '../inspect/controls';
import type { KnobSpec } from '../inspect/source';
import { useItemView, useLab } from './hooks';

const noop = (): void => undefined;
const enumSpec = (v: string, options: readonly string[]): KnobSpec => ({ v, kind: 'enum', options });
const numSpec = (v: number, min: number, max?: number): KnobSpec => ({ v, min, ...(max !== undefined ? { max } : {}), step: 1 });

/** Một hàng điều khiển cùng khung với hàng núm (`.dv-k`), không chấm "đã đổi": trạng thái xem, không phải núm. */
function Row({ kind, k, children }: { kind: string; k: string; children: ReactNode }) {
  return (
    <div className="dv-k" data-kind={kind} data-item-ctl={k} data-testid="dienvo-items-ctl">
      {children}
      <span className="dv-k-end" />
    </div>
  );
}


export const statLabel = (k: StatRow['key']): string => {
  switch (k) {
    case 'atk':
      return t('idle.stat.atk');
    case 'def':
      return t('idle.stat.def');
    case 'hp':
      return t('idle.stat.hp');
    case 'mp':
      return t('idle.stat.mp');
    case 'crit':
      return t('idle.stat.crit');
    case 'critMul':
      return t('idle.stat.critmul');
    case 'cdr':
      return t('idle.stat.cdr');
    case 'dmgPct':
      return t('dienvo.items.st_dmg');
    case 'dps':
      return t('idle.stat.dps');
    case 'ehp':
      return t('idle.stat.ehp');
    case 'lc':
      return I('hdr.lc');
    case 'dmg':
      return t('dienvo.items.st_total');
  }
};

const num = (x: number, pct: boolean): string => (pct ? `${(x * 100).toFixed(1).replace('.', ',')}%` : fmt(Math.round(x)));
const delta = (r: Pick<StatRow, 'before' | 'after' | 'pct'>): string => {
  const d = r.after - r.before;
  const s = d > 0 ? '+' : d < 0 ? '−' : '±';
  return s + (r.pct ? `${Math.abs(d * 100).toFixed(1).replace('.', ',')}%` : fmt(Math.abs(Math.round(d))));
};

/** Bảng trước/sau: thanh ngọc = tăng, thanh mực = giảm, độ dài theo |Δ| / max(trước, sau). */
export function DiffTable({ rows, caption, testid }: { rows: readonly StatRow[]; caption: string; testid: string }) {
  return (
    <table className="dv-it-diff" data-testid={testid}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t('dienvo.items.col_stat')}</th>
          <th scope="col">{t('dienvo.items.col_before')}</th>
          <th scope="col">{t('dienvo.items.col_after')}</th>
          <th scope="col">{t('dienvo.items.col_delta')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const tr = trend(r);
          const w = tr === 'same' ? 0 : Math.max(4, Math.min(100, (Math.abs(r.after - r.before) / Math.max(1e-9, Math.abs(r.before), Math.abs(r.after))) * 100));
          return (
            <tr key={r.key} data-k={r.key} data-trend={tr} data-before={r.before} data-after={r.after}>
              <th scope="row">{statLabel(r.key)}</th>
              <td>{num(r.before, r.pct)}</td>
              <td>{num(r.after, r.pct)}</td>
              <td className="dv-it-d">
                <i style={{ width: `${w}%` }} />
                <span>{tr === 'same' ? '·' : delta(r)}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const duelRows = (a: DuelResult, b: DuelResult): StatRow[] => [
  { key: 'dps', before: a.dps, after: b.dps, pct: false },
  { key: 'dmg', before: a.dmg, after: b.dmg, pct: false },
];

/**
 * Mặc thử (DV2-5b, ở Thanh tra mô-đun Vật phẩm): nhân vật mẫu = build tham chiếu của `pnpm idle:balance` (hướng tu, cấp, 8 món cùng phẩm/cường hóa/cấp Đồ Phổ),
 * thay món đang xem vào đúng ô → bảng chỉ số trước/sau (`statBlockFromItems`) + DPS/EHP/Lực chiến (`lcOf`); So DPS = hai trận Hình nộm 30 s
 * (`simulateBattle` cục bộ) cùng hạt giống. Chỉ gọi công thức thật, không ghi gì, không gửi server.
 */
export function TryOnPanel() {
  const iv = useItemView(itemBench());
  const { b, v } = useLab();
  const it = cardItem(iv);
  const m = effModel(v.model, it.ilvl);
  const key = JSON.stringify([m, it]);
  const { stats, power, worn } = useMemo(() => {
    const r = tryBuilds(m, it);
    return { stats: tryStats(r.before, r.after), power: tryPower(r.before, r.after), worn: r.worn };
    // khóa = nhân vật mẫu + món đang xem (m, it dựng lại mỗi lần vẽ)
  }, [key]);
  const [duel, setDuel] = useState<{ key: string; before: DuelResult; after: DuelResult } | null>(null);
  const duelKey = JSON.stringify([key, v.duelSeed, v.duelHp]);
  const cur = duel?.key === duelKey ? duel : null;
  const id = (k: string): string => `dv-it-${k}`;
  const kill = (r: DuelResult): string => (r.killSec === null ? t('dienvo.items.duel_alive') : t('dienvo.items.duel_kill', { s: r.killSec.toFixed(1).replace('.', ',') }));
  return (
    <section className="dv-it-try dv-knobs" aria-label={t('dienvo.items.try')} data-testid="dienvo-items-try" data-level={m.level} data-slot={it.slot}>
      <h4 className="dv-it-sub">{t('dienvo.items.try')}</h4>
      <Row kind="enum" k="path">
        <EnumField spec={enumSpec(m.path, DV_PATHS)} value={m.path} onEdit={(o) => b.set({ model: { path: o as DvPath } })} onCommit={noop} label={t('dienvo.items.c_path')} id={id('path')} optionLabel={(o) => t(`dienvo.path.${o}`)} />
      </Row>
      <Row kind="bool" k="follow">
        <BoolField spec={{ v: m.follow }} value={m.follow} onEdit={(x) => b.set({ model: { follow: x } })} onCommit={noop} label={t('dienvo.items.c_follow')} id={id('follow')} />
      </Row>
      {!m.follow && (
        <Row kind="num" k="level">
          <NumField spec={numSpec(m.level, 1, 47)} value={m.level} onEdit={(x) => b.set({ model: { level: x } })} onCommit={noop} label={t('dienvo.items.c_level')} id={id('level')} />
        </Row>
      )}
      <Row kind="enum" k="gq">
        <EnumField spec={enumSpec(String(m.q), ['0', '1', '2', '3', '4', '5'])} value={String(m.q)} onEdit={(o) => b.set({ model: { q: Number(o) as Quality } })} onCommit={noop} label={t('dienvo.items.c_gq')} id={id('gq')} optionLabel={(o) => qualityName(Number(o))} />
      </Row>
      <Row kind="num" k="plus">
        <NumField spec={numSpec(m.plus, 0, PLUS_MAX)} value={m.plus} onEdit={(x) => b.set({ model: { plus: x } })} onCommit={noop} label={t('dienvo.items.c_plus')} id={id('plus')} />
      </Row>
      <Row kind="num" k="gbp">
        <NumField spec={numSpec(m.bpLv, 1, 5)} value={m.bpLv} onEdit={(x) => b.set({ model: { bpLv: x } })} onCommit={noop} label={t('dienvo.items.c_gbp')} id={id('gbp')} />
      </Row>
      <p className="dv-it-swap" data-testid="dienvo-items-swap">
        {t('dienvo.items.swap', {
          slot: slotName(it.slot),
          lv: m.level,
          from: `${qualityName(worn.q)} +${worn.plus ?? 0} · ${worn.ilvl}`,
          to: `${qualityName(it.q)} +${it.plus ?? 0} · ${it.ilvl}`,
        })}
      </p>
      <DiffTable rows={stats} caption={t('dienvo.items.diff_stats')} testid="dienvo-items-diff" />
      <DiffTable rows={power} caption={t('dienvo.items.diff_power')} testid="dienvo-items-power" />

      <h4 className="dv-it-sub">{t('dienvo.items.duel')}</h4>
      <Row kind="num" k="dseed">
        <NumField spec={numSpec(v.duelSeed, 0)} value={v.duelSeed} onEdit={(x) => b.set({ duelSeed: x })} onCommit={noop} label={t('dienvo.items.c_dseed')} id={id('dseed')} />
      </Row>
      <Row kind="num" k="dhp">
        <NumField spec={{ v: v.duelHp, min: 0, step: 1000 }} value={v.duelHp} onEdit={(x) => b.set({ duelHp: x })} onCommit={noop} label={t('dienvo.items.c_dhp')} id={id('dhp')} />
      </Row>
      <div className="dv-it-act">
        <button
          type="button"
          className="dv-it-chip"
          data-testid="dienvo-items-duel-run"
          onClick={() => setDuel({ key: duelKey, ...duelPair(m, it, v.duelSeed, v.duelHp) })}
        >
          {t('dienvo.items.duel_run')}
        </button>
      </div>
      {cur && (
        <div data-testid="dienvo-items-duel" data-dps-before={cur.before.dps} data-dps-after={cur.after.dps} data-dmg-before={cur.before.dmg} data-dmg-after={cur.after.dmg}>
          <DiffTable rows={duelRows(cur.before, cur.after)} caption={t('dienvo.items.duel_cap', { s: DUEL_SEC, seed: v.duelSeed })} testid="dienvo-items-duel-table" />
          <p className="dv-it-kill">
            {t('dienvo.items.col_before')}: {kill(cur.before)} · {t('dienvo.items.col_after')}: {kill(cur.after)}
          </p>
        </div>
      )}
      <p className="dv-hint">{t('dienvo.items.try_hint')}</p>
    </section>
  );
}
