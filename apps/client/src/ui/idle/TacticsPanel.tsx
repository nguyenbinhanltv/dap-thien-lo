import { type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { IdleErr, IdleTacticCond, IdleTacticRule } from '@dtl/shared';
import { BrushButton, InkIconButton, inkMotionOff, usePresence } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { condText } from './BuildScreen';
import { I, skillName } from './common';
import { COND_CHOICES, buildOfState, swapSlots } from './model';
import { SkillArt } from './TmArt';

const sameCond = (a: IdleTacticCond, b: IdleTacticCond): boolean => a.kind === b.kind;

/**
 * Chữ trên ấn chiêu khi chưa có tranh: chữ đầu tiếng đầu + chữ đầu tiếng cuối, xếp dọc như ấn hai chữ ("Hoành Kiếm Phá Mạch" → H/M).
 * Một chữ thì trùng nhau quá nhiều (Kiếm Khí Trảm, Kiếm Ảnh Bộ, Kiếm Vũ Tam Điệp…).
 */
export function sealGlyph(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (w.length === 0) return '';
  const a = w[0]!.charAt(0).toUpperCase();
  return w.length > 1 ? a + w.at(-1)!.charAt(0).toUpperCase() : a;
}

/**
 * Ấn chiêu (vòng #C19): ấn chữ (luôn có, vòng mực đôi) dưới tranh chiêu `SkillArt`; tranh chỉ nhòe lên khi ô atlas tải được
 * (`:has(.tm-art__img)`, như `.ld-seal` #C15 / ấn Hướng Tu #C18), nên CDN hỏng vẫn là một ấn đã hoàn chỉnh. Trang trí thuần (`aria-hidden`).
 */
export function SkillSeal({ skill, size, ult }: { skill: string; size: number; ult?: boolean }) {
  const g = sealGlyph(skillName(skill));
  return (
    <span className="cu-seal" data-ult={ult || undefined} style={{ width: size, height: size }} aria-hidden="true">
      <span className="cu-seal-ch" data-n={g.length} style={{ fontSize: Math.round(size * (g.length > 1 ? 0.38 : 0.5)) }}>
        {[...g].map((c, k) => (
          <i key={k}>{c}</i>
        ))}
      </span>
      <SkillArt skill={skill} size={size} ult={ult} />
    </span>
  );
}

/** Phím di chuyển giữa các ấn chiêu (hàng ngang, xuống dòng ở màn hẹp): ←/↑ lùi, →/↓ tiến, Home/End về đầu/cuối, vòng quanh. */
export function seekSeal(key: string, at: number, n: number): number | null {
  if (n <= 0) return null;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (at + 1) % n;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (at - 1 + n) % n;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

/**
 * Hàng "Đổi chiêu" (vòng #C19): dải ấn chiêu nhỏ (listbox), ấn đang dùng có nét cọ kim dưới chân, tên chiêu thư pháp hiện dưới dải
 * (chiêu đang rê / có tiêu điểm, không thì chiêu đang dùng) và đổi qua sương. Bàn phím: Tab vào dải (ấn đang dùng), ←→↑↓/Home/End
 * chuyển tiêu điểm, Enter/Space chọn, Esc đóng. Mở = nổi từ sương (ấn nối đuôi), đóng = chìm vào sương (`usePresence` ở cha).
 * Chọn chiêu vẫn chỉ gọi `onPick` (cha `setRule` + đóng hàng), không lưu.
 */
export function SkillPick({ id, options, current, leaving, onPick, onClose }: { id: string; options: string[]; current: string; leaving: boolean; onPick: (skill: string) => void; onClose: () => void }) {
  const [peek, setPeek] = useState<string | null>(null);
  const [focus, setFocus] = useState(() => Math.max(0, options.indexOf(current)));
  const stripRef = useRef<HTMLDivElement>(null);
  const seals = () => stripRef.current?.querySelectorAll<HTMLButtonElement>('[role=option]');
  useEffect(() => {
    // mở hàng: tiêu điểm vào ấn đang dùng (bàn phím đi tiếp ngay bằng phím mũi tên)
    // (deps rỗng: chỉ lúc mở)
    seals()?.[focus]?.focus({ preventScroll: true });
  }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    const to = seekSeal(e.key, focus, options.length);
    if (to === null) return;
    e.preventDefault();
    setFocus(to);
    setPeek(options[to] ?? null);
    seals()?.[to]?.focus();
  };
  const shown = peek ?? current;
  return (
    <span className={'cu-pick ' + (leaving ? 'tm-mist-sink' : 'tm-mist-rise')} id={id} inert={leaving || undefined}>
      <div className="cu-pick-strip" role="listbox" aria-label={I('tactic.skill')} aria-orientation="horizontal" ref={stripRef} onKeyDown={onKey} onMouseLeave={() => setPeek(null)}>
        {options.map((sk, k) => (
          <button
            key={sk}
            type="button"
            role="option"
            className="cu-pick-seal"
            aria-selected={sk === current}
            aria-label={skillName(sk)}
            title={skillName(sk)}
            tabIndex={k === focus ? 0 : -1}
            style={{ animationDelay: `${40 + k * 40}ms` }}
            onMouseEnter={() => setPeek(sk)}
            onFocus={() => (setFocus(k), setPeek(sk))}
            onBlur={() => setPeek(null)}
            onClick={() => onPick(sk)}
          >
            <SkillSeal skill={sk} size={34} />
          </button>
        ))}
      </div>
      {/* tên chiêu đang xem: đổi khóa = dựng lại = nổi qua sương; trình đọc màn hình đã có tên ở từng ấn */}
      <b className="cu-pick-name" key={shown} data-cur={shown === current || undefined} aria-hidden="true">
        {skillName(shown)}
      </b>
    </span>
  );
}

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
  // hàng "Đổi chiêu" đang mở (hoặc đang chìm vào sương sau khi đóng); khe vừa đổi chiêu (ấn đóng xuống lệnh bài)
  const pick = usePresence(pickSkill);
  const [stamped, setStamped] = useState<number | null>(null);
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
    setStamped(null);
    setDraft(swapSlots(draft, i, j));
  };
  /** Đóng hàng chọn chiêu từ bàn phím / sau khi chọn: tiêu điểm về nút "Đổi chiêu" của lệnh bài đó (hàng sắp gỡ khỏi DOM). */
  const closePick = (i: number) => {
    setPickSkill(null);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-rule="${i}"] .cu-rule-skill button`)?.focus();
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
            <SkillSeal skill={ult.skill} size={40} ult />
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
          {/* đổi khóa theo chiêu: vừa chọn chiêu khác thì ấn mới đóng xuống + tên hiện qua sương (`data-stamp`) */}
          <span className="cu-rule-ico" key={r.skill} data-stamp={stamped === r.slot || undefined}>
            <SkillSeal skill={r.skill} size={40} />
          </span>
          <span className="cu-rule-skill">
            <b key={r.skill} data-stamp={stamped === r.slot || undefined}>
              {skillName(r.skill)}
            </b>
            <BrushButton variant="text" size="s" selected={pickSkill === i} aria-expanded={pickSkill === i} aria-controls={pickSkill === i ? `cu-pick-${r.slot}` : undefined} onClick={() => setPickSkill(pickSkill === i ? null : i)}>
              {I('cult.tactic.change')}
            </BrushButton>
          </span>
          <span className="cu-rule-move">
            <InkIconButton icon="up" label={I('tactic.up')} size={32} disabled={i === 0} onClick={() => move(i, i - 1)} />
            <InkIconButton icon="down" label={I('tactic.down')} size={32} disabled={i === draft.length - 1} onClick={() => move(i, i + 1)} />
          </span>
          {pick.item === i && (
            <SkillPick
              id={`cu-pick-${r.slot}`}
              options={known.filter((id) => id === r.skill || !draft.some((x) => x.skill === id))}
              current={r.skill}
              leaving={pick.leaving}
              onPick={(id) => {
                if (id !== r.skill) {
                  setRule(i, { skill: id });
                  setStamped(r.slot);
                }
                closePick(i);
              }}
              onClose={() => closePick(i)}
            />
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
