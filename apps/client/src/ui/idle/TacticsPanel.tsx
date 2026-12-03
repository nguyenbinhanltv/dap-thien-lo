import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { IdleErr, IdleTacticCond, IdleTacticRule } from '@dtl/shared';
import { BrushButton, InkIconButton, inkMotionOff } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { condText } from './BuildScreen';
import { I, skillName } from './common';
import { COND_CHOICES, buildOfState, swapSlots } from './model';
import { SkillArt } from './TmArt';

const sameCond = (a: IdleTacticCond, b: IdleTacticCond): boolean => a.kind === b.kind;

/** Nhịp trôi của một lệnh bài khi đổi ưu tiên (ms, khớp `--tm-mist-ease`). */
export const RULE_MOVE_MS = 420;
const MIST_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * Lệnh bài vừa đổi chỗ trôi qua sương tới vị trí mới (vòng #C16), không nhảy cứng. Khe giữ nguyên DOM (`swapSlots` đánh lại số khe), nên
 * nội dung khe `from` giờ nằm ở hàng `to`: hàng đó bắt đầu lệch về chỗ cũ rồi trôi về 0. `lead` = lệnh bài người chơi vừa đẩy (rõ nét,
 * vệt mực loang theo), còn lại là lệnh bài bị nhường chỗ (mờ sương hơn). Thuần hình ảnh; giảm chuyển động thì không chạy.
 */
export function mistMove(el: HTMLElement, dy: number, lead: boolean): void {
  if (typeof el.animate !== 'function' || Math.abs(dy) < 1) return;
  el.animate(
    lead
      ? [
          { transform: `translateY(${dy}px) scale(1.012)`, opacity: 0.8, filter: 'blur(0.6px)' },
          { opacity: 1, filter: 'blur(0px)', offset: 0.55 },
          { transform: 'none', opacity: 1, filter: 'blur(0px)' },
        ]
      : [
          { transform: `translateY(${dy}px) scale(0.985)`, opacity: 0.35, filter: 'blur(2px)' },
          { opacity: 0.75, filter: 'blur(0.8px)', offset: 0.5 },
          { transform: 'none', opacity: 1, filter: 'blur(0px)' },
        ],
    { duration: RULE_MOVE_MS, easing: MIST_EASE },
  );
  if (lead) {
    // vệt mực loang dọc lệnh bài (`.cu-rule[data-moved]::after`); gỡ rồi gắn lại để bấm liên tiếp vẫn phát lại
    delete el.dataset.moved;
    void el.offsetWidth;
    el.dataset.moved = dy < 0 ? 'down' : 'up';
  }
}

/**
 * Bảng Pháp Lệnh (U4, "lệnh bài" từ vòng #C16): mỗi khe là một lệnh bài giấy: gáy mực ghi số ưu tiên, ấn chiêu, tên thư pháp, hàng chip
 * điều kiện (không `<select>`), ▲▼ đổi ưu tiên; tuyệt chiêu (gáy kim) chỉ chỉnh điều kiện. Lưu một lần qua `api.tactics`, server kiểm lại.
 * Logic đổi chỗ ở `model.ts` (`swapSlots`).
 */
export function TacticsPanel({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const known = useMemo(() => buildOfState({ ...v, tactics: [], ult: undefined }).skills.map((s) => s.id), [v]);
  const [draft, setDraft] = useState<IdleTacticRule[]>(v.tactics);
  const [ult, setUlt] = useState(v.ult);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [pickSkill, setPickSkill] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const moveRef = useRef<{ a: number; b: number; tops: number[] } | null>(null);
  useEffect(() => {
    setDraft(v.tactics);
    setUlt(v.ult);
  }, [v.tactics, v.ult]);
  useLayoutEffect(() => {
    const m = moveRef.current;
    moveRef.current = null;
    if (!m || inkMotionOff()) return;
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-rule]');
    if (!rows) return;
    for (const [from, to] of [[m.a, m.b], [m.b, m.a]] as const) {
      const el = rows[to];
      const top = m.tops[from];
      if (el && top !== undefined) mistMove(el, top - el.getBoundingClientRect().top, from === m.a);
    }
  }, [draft]);
  const dirty = JSON.stringify([draft, ult]) !== JSON.stringify([v.tactics, v.ult]);
  const setRule = (i: number, patch: Partial<IdleTacticRule>) => setDraft(draft.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const move = (i: number, j: number) => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-rule]');
    moveRef.current = rows ? { a: i, b: j, tops: [...rows].map((r) => r.getBoundingClientRect().top) } : null;
    setDraft(swapSlots(draft, i, j));
  };
  const conds = (cond: IdleTacticCond, on: (c: IdleTacticCond) => void) => (
    <span className="cu-conds" role="group" aria-label={I('tactic.cond')}>
      {COND_CHOICES.map((c) => (
        <BrushButton key={c.kind} variant="text" size="s" selected={sameCond(cond, c)} onClick={() => on(c)}>
          {condText(c)}
        </BrushButton>
      ))}
    </span>
  );
  return (
    <div className="cu-tactics" data-testid="idle-tactics" ref={listRef}>
      {ult && (
        <div className="cu-rule cu-rule-ult" data-ult="1">
          {/* gáy kim (không số: tuyệt chiêu không xếp ưu tiên) */}
          <i className="cu-rule-no" aria-hidden="true" />
          <span className="cu-rule-ico">
            <SkillArt skill={ult.skill} size={40} ult />
          </span>
          <span className="cu-rule-skill">
            <small>{I('tactic.ult')}</small>
            <b>{skillName(ult.skill)}</b>
          </span>
          {conds(ult.when, (when) => setUlt({ ...ult, when }))}
        </div>
      )}
      {draft.map((r, i) => (
        <div className="cu-rule" key={r.slot} data-rule={i}>
          {/* gáy mực ghi số thứ tự ưu tiên */}
          <i className="cu-rule-no">{i + 1}</i>
          <span className="cu-rule-ico">
            <SkillArt skill={r.skill} size={40} />
          </span>
          <span className="cu-rule-skill">
            <b>{skillName(r.skill)}</b>
            <BrushButton variant="text" size="s" selected={pickSkill === i} onClick={() => setPickSkill(pickSkill === i ? null : i)}>
              {I('cult.tactic.change')}
            </BrushButton>
          </span>
          <span className="cu-rule-move">
            <InkIconButton icon="up" label={I('tactic.up')} size={32} disabled={i === 0} onClick={() => move(i, i - 1)} />
            <InkIconButton icon="down" label={I('tactic.down')} size={32} disabled={i === draft.length - 1} onClick={() => move(i, i + 1)} />
          </span>
          {pickSkill === i && (
            <span className="cu-conds cu-pick tm-mist-rise" role="group" aria-label={I('tactic.skill')}>
              {known
                .filter((id) => id === r.skill || !draft.some((x) => x.skill === id))
                .map((id) => (
                  <BrushButton
                    key={id}
                    variant="text"
                    size="s"
                    selected={id === r.skill}
                    onClick={() => {
                      setRule(i, { skill: id });
                      setPickSkill(null);
                    }}
                  >
                    {skillName(id)}
                  </BrushButton>
                ))}
            </span>
          )}
          {conds(r.when, (when) => setRule(i, { when }))}
        </div>
      ))}
      <div className="cu-act">
        <BrushButton
          variant="gold"
          size="s"
          disabled={!dirty}
          onClick={() => {
            void Promise.resolve(api.tactics(draft, ult)).then((r) => setErr(r.ok ? null : r.err));
          }}
        >
          {I('tactic.save')}
        </BrushButton>
        {dirty && (
          <BrushButton size="s" onClick={() => (setDraft(v.tactics), setUlt(v.ult))}>
            {I('tactic.reset')}
          </BrushButton>
        )}
        <BrushButton variant="text" size="s" locked title={I('forge.soon')} icon="sword">
          {I('cult.tactic.try')}
        </BrushButton>
      </div>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </div>
  );
}
