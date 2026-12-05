import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { IDLE_GEAR_SLOTS, realmStartLevel, type Quality } from '@dtl/shared';
import { t } from '@dtl/content';
import { contentIconStatus, onContentIcons, type ContentIconStatus } from '../../ContentIcon';
import { GearIcon } from '../../idle/GearIcon';
import { ItemCard, gearName } from '../../idle/BuildScreen';
import { fmt, qualityName, slotName } from '../../idle/common';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { findItem, pickItem } from '../../../game/dienvo/library';
import {
  BP_REALMS,
  ITEM_SIZES,
  ITEM_SIZE_KEYS,
  QUALITIES,
  bpAt,
  cardItem,
  cardStats,
  gearIconIds,
  itemBench,
  realmLabel,
  setById,
  setTiers,
  type ItemBench,
  type ItemSize,
  type ItemView,
} from '../../../game/dienvo/items';
import '../../idle/idle.css';
import '../../idle/gear.css';
import { ItemsLab } from './ItemsLab';
import { useItemView } from './hooks';
import './items.css';

export { useItemView } from './hooks';

/** Trạng thái ô atlas của mọi icon trang bị, vẽ lại khi manifest/bảng tải xong. */
function useIconStatus(ids: readonly string[]): Map<string, ContentIconStatus> {
  const [, bump] = useState(0);
  useEffect(() => onContentIcons(() => bump((x) => x + 1)), []);
  // 72 lần tra bảng băm mỗi lần vẽ: rẻ, khỏi nhớ (đổi khi manifest/bảng tải xong qua `bump`)
  return new Map(ids.map((id) => [id, contentIconStatus(id)]));
}

export interface IconTally {
  total: number;
  ok: number;
  seal: number;
  missing: number;
  loading: number;
}
export function tally(st: ReadonlyMap<string, ContentIconStatus>): IconTally {
  const out: IconTally = { total: st.size, ok: 0, seal: 0, missing: 0, loading: 0 };
  for (const s of st.values()) out[s]++;
  return out;
}

const sizeLabel = (s: ItemSize): string => (s === 's' ? t('dienvo.items.size_s') : s === 'm' ? t('dienvo.items.size_m') : t('dienvo.items.size_l'));
const statusLabel = (s: ContentIconStatus): string =>
  s === 'ok' ? t('dienvo.items.st_ok') : s === 'seal' ? t('dienvo.items.st_seal') : s === 'missing' ? t('dienvo.items.st_missing') : t('dienvo.items.st_loading');

function Chip({ on, onClick, children, testid }: { on: boolean; onClick(): void; children: ReactNode; testid?: string }) {
  return (
    <button type="button" className="dv-it-chip" aria-pressed={on} onClick={onClick} data-testid={testid}>
      {children}
    </button>
  );
}

/** Thanh lọc / cỡ / nền + đếm icon (có tranh · rơi về ấn · thiếu). */
function Bar({ v, b, n }: { v: ItemView; b: ItemBench; n: IconTally }) {
  return (
    <header className="dv-it-bar">
      <h3 className="dv-col-h dv-it-h">
        {t('dienvo.items.title')}
        <span className="dv-col-sub" data-testid="dienvo-items-count" data-total={n.total} data-ok={n.ok} data-seal={n.seal} data-missing={n.missing}>
          {t('dienvo.items.count', { n: n.total, ok: n.ok, seal: n.seal, miss: n.missing })}
          {n.loading > 0 && ` · ${t('dienvo.items.count_loading', { n: n.loading })}`}
        </span>
      </h3>
      <div className="dv-it-tools" role="toolbar" aria-label={t('dienvo.items.tools')}>
        <span className="dv-it-grp" role="group" aria-label={t('dienvo.items.f_slot')}>
          <Chip on={v.slot === 'all'} onClick={() => b.set({ slot: 'all' })}>
            {t('dienvo.items.all')}
          </Chip>
          {IDLE_GEAR_SLOTS.map((s) => (
            <Chip key={s} on={v.slot === s} onClick={() => b.set({ slot: s })} testid={`dienvo-items-slot-${s}`}>
              {slotName(s)}
            </Chip>
          ))}
        </span>
        <span className="dv-it-grp" role="group" aria-label={t('dienvo.items.f_q')}>
          <Chip on={v.qf === 'all'} onClick={() => b.set({ qf: 'all' })} testid="dienvo-items-q-all">
            {t('dienvo.items.all')}
          </Chip>
          {QUALITIES.map((q) => (
            <Chip key={q} on={v.qf === q} onClick={() => b.set({ qf: q })} testid={`dienvo-items-q-${q}`}>
              {qualityName(q)}
            </Chip>
          ))}
        </span>
        <span className="dv-it-grp" role="group" aria-label={t('dienvo.items.size')}>
          {ITEM_SIZE_KEYS.map((s) => (
            <Chip key={s} on={v.size === s} onClick={() => b.set({ size: s })} testid={`dienvo-items-size-${s}`}>
              {sizeLabel(s)} <small>{ITEM_SIZES[s]}</small>
            </Chip>
          ))}
        </span>
        <Chip on={v.bg === 'dark'} onClick={() => b.set({ bg: v.bg === 'dark' ? 'light' : 'dark' })} testid="dienvo-items-bg">
          {v.bg === 'dark' ? t('dienvo.items.bg_dark') : t('dienvo.items.bg_light')}
        </Chip>
      </div>
    </header>
  );
}

/**
 * Lưới icon: mỗi ô trang bị một nhóm (hàng = cảnh giới của Đồ Phổ, cột = phẩm chất), nhóm xếp tràn dòng. Ô = `GearIcon` thật của UI idle
 * (khung phẩm chất CSS, ấn tên ô khi tranh không vẽ được). Dấu: `ấn` = ô rơi về ấn dự phòng, `✕` = manifest không có ô (thiếu icon).
 */
function Grid({ ctx, v, b, st }: { ctx: DienVoCtx; v: ItemView; b: ItemBench; st: ReadonlyMap<string, ContentIconStatus> }) {
  const slots = v.slot === 'all' ? IDLE_GEAR_SLOTS : [v.slot];
  const qs: readonly Quality[] = v.qf === 'all' ? QUALITIES : [v.qf];
  const size = ITEM_SIZES[v.size];
  const cardQ = cardItem(v).q;
  const pick = (id: string, q: Quality): void => {
    b.set({ q });
    const it = findItem(ctx.lib, 'item', id);
    if (it) void pickItem(ctx, it);
  };
  return (
    <div className="dv-it-grid" data-testid="dienvo-items-grid" data-size={v.size}>
      {slots.map((slot) => (
        <section key={slot} className="dv-it-slot" aria-label={slotName(slot)} data-slot={slot}>
          <h4 className="dv-it-slot-h">{slotName(slot)}</h4>
          <div className="dv-it-tab" style={{ gridTemplateColumns: `auto repeat(${qs.length}, ${size + 6}px)` }}>
            <span className="dv-it-corner" />
            {qs.map((q) => (
              <span key={q} className="dv-it-qh" data-q={q}>
                {qualityName(q)}
              </span>
            ))}
            {BP_REALMS.map((r) => {
              const bp = bpAt(slot, r);
              return [
                <span key={`r${r}`} className="dv-it-rh">
                  {realmLabel(r)}
                </span>,
                ...qs.map((q) => {
                  if (!bp) return <span key={`${r}-${q}`} className="dv-it-cell is-none" />;
                  const s = st.get(bp.id) ?? 'loading';
                  const sel = v.bp === bp.id && cardQ === q;
                  const name = `${gearName(slot, realmStartLevel(r))} · ${qualityName(q)} · ${statusLabel(s)}`;
                  return (
                    <button
                      key={`${r}-${q}`}
                      type="button"
                      className="dv-it-cell"
                      aria-pressed={sel}
                      aria-label={name}
                      title={`${name}\n${bp.id}`}
                      data-st={s}
                      data-id={bp.id}
                      data-q={q}
                      data-testid="dienvo-items-cell"
                      onClick={() => pick(bp.id, q)}
                    >
                      <GearIcon id={bp.id} slot={slot} size={size} q={q} seal={slotName(slot)} />
                      {s === 'seal' && <i className="dv-it-mk is-seal">{t('dienvo.items.mk_seal')}</i>}
                      {s === 'missing' && <i className="dv-it-mk is-miss">✕</i>}
                    </button>
                  );
                }),
              ];
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const STAT_KEYS = ['atk', 'def', 'hp', 'mp'] as const;
const statLabel = (k: (typeof STAT_KEYS)[number]): string => t(`idle.stat.${k}`);

/** Thẻ món đồ: `ItemCard` thật của tab Trang bị trong tờ giấy khí cụ (`.cu-kc` như `GearCards`), bảng chỉ số chỉ đọc, bậc bộ (nếu đang xem một bộ). */
function Card({ v }: { v: ItemView }) {
  const it = cardItem(v);
  const s = cardStats(v);
  const tiers = setTiers(v.set, v.pieces);
  const set = setById(v.set);
  return (
    <aside className="dv-it-card" data-testid="dienvo-items-card" data-bp={v.bp} data-q={it.q} aria-label={t('dienvo.items.card')}>
      <article className="cu-kc" data-state="worn" data-q={it.q}>
        <ItemCard slot={it.slot} it={it} level={it.ilvl} />
      </article>
      <code className="dv-it-id">
        {v.bp} · {s.icon}
        {!s.iconOk && ` · ${t('dienvo.items.icon_off')}`}
      </code>
      <table className="dv-it-stats" data-testid="dienvo-items-stats">
        <caption>{t('dienvo.items.stats', { n: it.ilvl })}</caption>
        <tbody>
          {STAT_KEYS.map((k) => (
            <tr key={k} data-zero={s[k] < 0.5}>
              <th>{statLabel(k)}</th>
              <td>{fmt(s[k])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {set && (
        <section className="dv-it-set" data-testid="dienvo-items-set">
          <h4>{t('dienvo.items.set_h', { name: t(`set.${set.id}.name`), n: v.pieces, total: set.pieces.length })}</h4>
          <ul>
            {tiers.map((tr) => (
              <li key={tr.n} data-on={tr.on}>
                <b>{t('dienvo.items.set_tier', { n: tr.n })}</b> {tr.text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

/**
 * Tấm giữa của mô-đun Vật phẩm (DV2-5a): phủ ô sân (nền giấy), lưới icon + thẻ món đồ; dải dưới (DV2-5b) = ô xem trước 3D (cửa sổ nhìn xuống
 * canvas, tắt thì canvas dừng vẽ) + Luyện Bảo mô phỏng.
 * Bấm một ô = chọn món như ở Thư viện (`pickItem`: lựa chọn + Gần đây) và đặt phẩm của ô cho thẻ.
 */
export function ItemsPanel({ ctx }: { ctx: DienVoCtx }) {
  const b = itemBench();
  const v = useItemView(b);
  const ids = useMemo(gearIconIds, []);
  const st = useIconStatus(ids);
  const n = tally(st);
  return (
    <section className="dv-items" data-bg={v.bg} data-testid="dienvo-items" aria-label={t('dienvo.items.title')}>
      <Bar v={v} b={b} n={n} />
      <div className="dv-it-body">
        <Grid ctx={ctx} v={v} b={b} st={st} />
        <Card v={v} />
      </div>
      <ItemsLab ctx={ctx} />
    </section>
  );
}
