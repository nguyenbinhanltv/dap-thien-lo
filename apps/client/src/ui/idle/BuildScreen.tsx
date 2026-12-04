import { useEffect, useMemo, useState } from 'react';
import { IDLE_GEAR_SLOTS, gearIconId, itemPoints, type GearItem, type IdleErr, type IdleTacticCond, type IdleTacticRule } from '@dtl/shared';
import { Button } from '../u2/win';
import { type IdleApi, useIdleView } from './api';
import { GearIcon } from './GearIcon';
import { I, Row, Sec, bpName, fmt, qualityName, skillName, slotName, term } from './common';
import { COND_CHOICES, ITEM_SYS, buildOfState, swapSlots } from './model';
import { EmptyArt } from './ScreenArt';

/** Chuỗi điều kiện Pháp Lệnh. */
export function condText(c: IdleTacticCond): string {
  const n = c.n ?? 0;
  switch (c.kind) {
    case 'ready':
      return I('cond.ready');
    case 'targets_gte':
      return I('cond.targets', { n });
    case 'target_elite':
      return I('cond.elite');
    case 'hp_below':
      return I('cond.hp', { n: Math.round(n * 100) });
    case 'mp_gte':
      return I('cond.mp', { n: Math.round(n * 100) });
    case 'mark_has':
      return I('cond.mark');
  }
}
const condKey = (c: IdleTacticCond): string => c.kind;

const STATS = ['atk', 'def', 'hp', 'mp'] as const;

/**
 * Tên khí cụ của một món: tên Đồ Phổ cùng icon (`dp_<ô>_r<cảnh giới của ilvl>`) bỏ chữ "Đồ Phổ" đầu (glossary), vd. "Pháp Kiếm Thanh Mạch";
 * Đồ Phổ không có trong glossary thì về tên ô.
 */
export function gearName(slot: string, ilvl: number): string {
  const id = gearIconId(slot, ilvl);
  const bp = bpName(id);
  if (bp === id) return slotName(slot);
  const head = term('blueprint') + ' ';
  return bp.startsWith(head) ? bp.slice(head.length) : bp;
}

/** Chỉ số chính của ô (phần chia ngân sách lớn nhất ở `ITEM_SYS.slots[].main`), để in đậm; các chỉ số còn lại là phụ. */
export function mainStatOf(slot: string): (typeof STATS)[number] | null {
  const main = ITEM_SYS.slots.find((s) => s.id === slot)?.main ?? {};
  let best: (typeof STATS)[number] | null = null;
  for (const k of STATS) if ((main[k] ?? 0) > (best ? (main[best] ?? 0) : 0)) best = k;
  return best;
}

/**
 * Một món = thẻ "khí cụ" (vòng #C29): icon Đồ Phổ trên đĩa mực (tranh atlas, không tải thì ấn mực ghi tên ô) có ấn khí giai ở góc,
 * tên khí cụ thư pháp màu phẩm chất (+cường hóa kim), dòng phẩm chất · cấp Đồ Phổ, chỉ số chính đậm, chỉ số phụ nhạt.
 */
export function ItemCard({ slot, it, level }: { slot: string; it: GearItem; level: number }) {
  const p = itemPoints(ITEM_SYS, it, level);
  const has = STATS.filter((k) => p[k] > 0.5);
  const lead = mainStatOf(slot);
  const main = lead !== null && has.includes(lead) ? lead : has[0];
  const rest = has.filter((k) => k !== main).map((k) => `${I('stat.' + k)} ${fmt(p[k])}`);
  const lv = I('item.ilvl', { n: it.ilvl });
  return (
    <span className="idle-item" data-q={it.q}>
      <span className="idle-item-seat">
        <GearIcon id={gearIconId(slot, it.ilvl)} slot={slot} size={48} q={it.q} seal={slotName(slot)} />
        <span className="idle-item-lv" role="img" aria-label={lv} title={lv}>
          {it.ilvl}
        </span>
      </span>
      <span className="idle-item-txt">
        <small className="idle-item-slot">{slotName(slot)}</small>
        <b className="idle-item-name">
          {gearName(slot, it.ilvl)}
          {it.plus ? <em> +{it.plus}</em> : null}
        </b>
        <small className="idle-item-q">
          {qualityName(it.q)} · {I('item.bp', { n: it.bp ?? 1 })}
        </small>
        {main && (
          <span className="idle-item-main">
            {I('stat.' + main)} <b>{fmt(p[main])}</b>
          </span>
        )}
        {rest.length > 0 && <small className="idle-item-sub">{rest.join(' · ')}</small>}
      </span>
    </span>
  );
}

/** Bộ chỉnh Pháp Lệnh: đổi thứ tự ưu tiên, chiêu mỗi khe, điều kiện; lưu một lần (server kiểm lại). */
function TacticsEditor({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const known = useMemo(() => buildOfState({ ...v, tactics: [], ult: undefined }).skills.map((s) => s.id), [v]);
  const [draft, setDraft] = useState<IdleTacticRule[]>(v.tactics);
  const [ult, setUlt] = useState(v.ult);
  const [err, setErr] = useState<IdleErr | null>(null);
  useEffect(() => {
    setDraft(v.tactics);
    setUlt(v.ult);
  }, [v.tactics, v.ult]);
  const dirty = JSON.stringify([draft, ult]) !== JSON.stringify([v.tactics, v.ult]);
  const setRule = (i: number, patch: Partial<IdleTacticRule>) => setDraft(draft.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const condSelect = (cond: IdleTacticCond, on: (c: IdleTacticCond) => void, label: string) => (
    <select value={condKey(cond)} aria-label={label} onChange={(e) => on(COND_CHOICES.find((c) => c.kind === e.target.value) ?? { kind: 'ready' })} onKeyDown={(e) => e.stopPropagation()}>
      {COND_CHOICES.map((c) => (
        <option key={c.kind} value={c.kind}>
          {condText(c)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <ol className="idle-tactics" data-testid="idle-tactics">
        {ult && (
          <li data-ult="1">
            <b>{I('tactic.ult')}</b> {skillName(ult.skill)} {condSelect(ult.when, (when) => setUlt({ ...ult, when }), I('tactic.cond'))}
          </li>
        )}
        {draft.map((r, i) => (
          <li key={r.slot}>
            <b>{i + 1}</b>
            <select value={r.skill} aria-label={I('tactic.skill')} onChange={(e) => setRule(i, { skill: e.target.value })} onKeyDown={(e) => e.stopPropagation()}>
              {known.filter((id) => id === r.skill || !draft.some((x) => x.skill === id)).map((id) => (
                <option key={id} value={id}>
                  {skillName(id)}
                </option>
              ))}
            </select>
            {condSelect(r.when, (when) => setRule(i, { when }), I('tactic.cond'))}
            <Button size="s" aria-label={I('tactic.up')} disabled={i === 0} onClick={() => setDraft(swapSlots(draft, i, i - 1))}>
              ▲
            </Button>
            <Button size="s" aria-label={I('tactic.down')} disabled={i === draft.length - 1} onClick={() => setDraft(swapSlots(draft, i, i + 1))}>
              ▼
            </Button>
          </li>
        ))}
      </ol>
      <div className="idle-actions idle-actions-left">
        <Button
          size="s"
          variant="primary"
          disabled={!dirty}
          onClick={() => {
            void Promise.resolve(api.tactics(draft, ult)).then((r) => setErr(r.ok ? null : r.err));
          }}
        >
          {I('tactic.save')}
        </Button>
        {dirty && (
          <Button size="s" onClick={() => (setDraft(v.tactics), setUlt(v.ult))}>
            {I('tactic.reset')}
          </Button>
        )}
      </div>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </>
  );
}

/** Màn Trang bị/Build: 8 ô đang mặc (mỗi ô một món, rèn ở Luyện Bảo), Pháp Lệnh chỉnh được, lực chiến. */
export function BuildScreen({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const stats = useMemo(() => buildOfState(v).stats, [v]);
  return (
    <div className="idle-screen" data-testid="idle-build">
      <Sec title={I('build.gear')} aside={<small>{I('hdr.lc')} {fmt(v.lc.lc)}</small>}>
        <div className="idle-slots">
          {IDLE_GEAR_SLOTS.map((k) => {
            const it = v.items[k];
            return (
              <div key={k} className="idle-slot" data-q={it?.q} data-testid={'idle-slot-' + k}>
                {it ? <ItemCard slot={k} it={it} level={v.level} /> : <span className="idle-dim">{slotName(k)}: {I('build.empty')}</span>}
              </div>
            );
          })}
        </div>
        <EmptyArt kind="gear">{I('build.hint')}</EmptyArt>
      </Sec>
      <Sec title={term('tactic')} aside={<small>{I('tactic.hint')}</small>}>
        <TacticsEditor api={api} />
      </Sec>
      <Sec title={I('up.stats')}>
        <div className="idle-grid2">
          <Row label={I('stat.dps')}>{fmt(v.lc.dps)}</Row>
          <Row label={I('stat.ehp')}>{fmt(v.lc.ehp)}</Row>
          <Row label={I('stat.atk')}>{fmt(stats.atk)}</Row>
          <Row label={I('stat.def')}>{fmt(stats.def)}</Row>
          <Row label={I('stat.hp')}>{fmt(stats.hp)}</Row>
          <Row label={I('stat.mp')}>{fmt(stats.mp)}</Row>
        </div>
      </Sec>
    </div>
  );
}
