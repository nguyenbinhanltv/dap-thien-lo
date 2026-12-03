import { useEffect, useMemo, useState } from 'react';
import type { IdleErr, IdleTacticCond, IdleTacticRule } from '@dtl/shared';
import { BrushButton, InkIconButton } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { condText } from './BuildScreen';
import { I, skillName } from './common';
import { COND_CHOICES, buildOfState, swapSlots } from './model';
import { SkillArt } from './TmArt';

const sameCond = (a: IdleTacticCond, b: IdleTacticCond): boolean => a.kind === b.kind;

/**
 * Bảng Pháp Lệnh (U4): mỗi khe là một hàng — số khe, chiêu (bấm "Đổi chiêu" để chọn bằng chip), điều kiện là hàng chip (không `<select>`),
 * ▲▼ đổi ưu tiên; tuyệt chiêu chỉ chỉnh điều kiện. Lưu một lần qua `api.tactics`, server kiểm lại. Logic đổi chỗ ở `model.ts` (`swapSlots`).
 */
export function TacticsPanel({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const known = useMemo(() => buildOfState({ ...v, tactics: [], ult: undefined }).skills.map((s) => s.id), [v]);
  const [draft, setDraft] = useState<IdleTacticRule[]>(v.tactics);
  const [ult, setUlt] = useState(v.ult);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [pickSkill, setPickSkill] = useState<number | null>(null);
  useEffect(() => {
    setDraft(v.tactics);
    setUlt(v.ult);
  }, [v.tactics, v.ult]);
  const dirty = JSON.stringify([draft, ult]) !== JSON.stringify([v.tactics, v.ult]);
  const setRule = (i: number, patch: Partial<IdleTacticRule>) => setDraft(draft.map((r, k) => (k === i ? { ...r, ...patch } : r)));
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
    <div className="cu-tactics" data-testid="idle-tactics">
      {ult && (
        <div className="cu-rule cu-rule-ult" data-ult="1">
          {/* icon chiêu (tranh Thủy Mặc) thay ★; khung kim của hàng tuyệt chiêu vẫn do `.cu-rule-ult` */}
          <span className="cu-rule-ico">
            <SkillArt skill={ult.skill} size={40} ult />
          </span>
          <div className="cu-rule-body">
            <b>
              {I('tactic.ult')}: {skillName(ult.skill)}
            </b>
            {conds(ult.when, (when) => setUlt({ ...ult, when }))}
          </div>
        </div>
      )}
      {draft.map((r, i) => (
        <div className="cu-rule" key={r.slot}>
          {/* icon chiêu + số thứ tự ưu tiên nhỏ ở góc (thay vòng số) */}
          <span className="cu-rule-ico">
            <SkillArt skill={r.skill} size={40} />
            <i className="cu-rule-no">{i + 1}</i>
          </span>
          <div className="cu-rule-body">
            <span className="cu-rule-skill">
              <b>{skillName(r.skill)}</b>
              <BrushButton variant="text" size="s" selected={pickSkill === i} onClick={() => setPickSkill(pickSkill === i ? null : i)}>
                {I('cult.tactic.change')}
              </BrushButton>
            </span>
            {pickSkill === i && (
              <span className="cu-conds" role="group" aria-label={I('tactic.skill')}>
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
          <span className="cu-rule-move">
            <InkIconButton icon="up" label={I('tactic.up')} size={28} disabled={i === 0} onClick={() => setDraft(swapSlots(draft, i, i - 1))} />
            <InkIconButton icon="down" label={I('tactic.down')} size={28} disabled={i === draft.length - 1} onClick={() => setDraft(swapSlots(draft, i, i + 1))} />
          </span>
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
