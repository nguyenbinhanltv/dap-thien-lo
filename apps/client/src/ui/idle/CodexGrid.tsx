import type { CSSProperties } from 'react';
import { GLOSSARY } from '@dtl/content';
import { TmIcon } from '../u2/tm';
import { GearIcon } from './GearIcon';
import { I, bpShort, slotName } from './common';
import type { CodexEntry } from './forge';
import './codex.css';

/** Nhóm theo ô, giữ thứ tự của `codexEntries` (ô theo `IDLE_GEAR_SLOTS`, trong ô theo cảnh giới). */
export function codexGroups(entries: readonly CodexEntry[]): { slot: string; list: CodexEntry[] }[] {
  const out: { slot: string; list: CodexEntry[] }[] = [];
  for (const e of entries) {
    const g = out[out.length - 1];
    if (g && g.slot === e.bp.slot) g.list.push(e);
    else out.push({ slot: e.bp.slot, list: [e] });
  }
  return out;
}

/** Nhịp nổi từ sương tối đa (thẻ thứ 15 trở đi vào cùng lúc, lưới dài không phải chờ). */
const STAGGER_CAP = 14;
const realmOf = (r: number): string => (GLOSSARY.realms as string[])[r] ?? '';

/**
 * Lưới Đồ Phổ Lục của Luyện Bảo (vòng #C30; trước: `PaperCard` xám lục phẳng, tên dài lặp "Đồ Phổ …", icon mực trống).
 * Nhóm theo ô dưới tiêu đề thư pháp (đếm đã mở / tổng); mỗi Đồ Phổ một tờ giấy:
 *   data-state="have"   giấy loang mực, ấn khắc tên ô khi tranh `icons-idle` chưa tải (`GearIcon seal`), tên ngắn (bỏ "Đồ Phổ"), cảnh giới, cấp, nét cọ mảnh
 *   data-state="locked" giấy khô nhạt, ấn "dương khắc" mực khô + ổ khóa, dòng "chưa mở khóa · mảnh a / b"
 *   data-cur            Đồ Phổ lò đang dùng cho ô đang chọn ở Luyện Bảo: vành kim + nhãn ấn (`aria-current`)
 * Chỉ xem: không thao tác, nội dung / điều kiện mở khóa / lưu không đổi.
 */
export function CodexGrid({ entries, curId }: { entries: readonly CodexEntry[]; curId?: string }) {
  const groups = codexGroups(entries);
  const cur = I('forge.codex.cur');
  let n = 0;
  return (
    <div className="dpl">
      {groups.map((g) => {
        const have = g.list.filter((e) => e.unlocked).length;
        return (
          <section key={g.slot} className="dpl-g" aria-labelledby={'dpl-h-' + g.slot}>
            <h5 className="dpl-h" id={'dpl-h-' + g.slot}>
              <span className="dpl-h-t">{slotName(g.slot)}</span>
              <span className="dpl-h-n">
                {have}/{g.list.length}
              </span>
            </h5>
            <ul className="dpl-grid">
              {g.list.map((e) => {
                const isCur = e.bp.id === curId;
                const i = Math.min(n++, STAGGER_CAP);
                const fill = e.progress.maxed ? 1 : Math.min(1, e.progress.have / Math.max(1, e.progress.need));
                return (
                  <li
                    key={e.bp.id}
                    className="dpl-card"
                    data-state={e.unlocked ? 'have' : 'locked'}
                    data-cur={isCur ? '' : undefined}
                    aria-current={isCur ? 'true' : undefined}
                    data-testid={'idle-codex-' + e.bp.id}
                    style={{ '--dpl-i': i, '--dpl-f': fill } as CSSProperties}
                  >
                    <span className="dpl-seat">
                      <GearIcon id={e.bp.id} slot={e.bp.slot} size={48} seal={slotName(e.bp.slot)} />
                      {!e.unlocked && (
                        <span className="dpl-lock" aria-hidden="true">
                          <TmIcon name="lock" size={12} />
                        </span>
                      )}
                    </span>
                    <span className="dpl-txt">
                      <small className="dpl-realm">{realmOf(e.bp.realm)}</small>
                      <b className="dpl-name">{bpShort(e.bp.id)}</b>
                      <small className="dpl-lv">{e.unlocked ? I('forge.lv', { n: e.level, max: e.bp.maxLevel }) : I('forge.locked')}</small>
                      <span className="dpl-sh">
                        <i className="dpl-bar" aria-hidden="true" />
                        <small>{e.progress.maxed ? I('forge.maxed') : I('forge.shards.n', { have: e.progress.have, need: e.progress.need })}</small>
                      </span>
                    </span>
                    {isCur && <span className="dpl-cur">{cur}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
