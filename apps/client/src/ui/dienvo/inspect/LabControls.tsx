import { t } from '@dtl/content';
import type { ClipLab } from '../../../game/dienvo/clipLab';
import { BLEND_MAX, FOOT_FPS } from '../../../game/dienvo/clipMarks';
import { NumField } from './controls';
import '../shell/clip.css';

/** Giây với 3 số lẻ, dấu phẩy thập phân. */
export const sec = (v: number): string => v.toFixed(3).replace('.', ',');
const DEFAULT_BLEND = { dur: 0.3, at: 0 };

/**
 * Phần điều khiển chung của trình phát clip (DV2-2a; dùng chung với mô-đun Quái từ DV2-4a): chiều phát (xuôi/ngược), hòa sang clip B (thời gian hòa
 * + mốc bắt đầu), danh sách mốc TRÚNG (dữ liệu) / CHẠM ĐẤT (suy) bấm để tua. `name(g)` = nhãn model trước mốc (rỗng khi hàng chỉ có một model),
 * `tid` = tiền tố testid (`clip` nhân vật, `mon` quái), `noMarks` = chữ khi clip không có mốc nào.
 */
export function LabControls<K extends string>({ lab, clips, name, tid, noMarks }: { lab: ClipLab<K>; clips: readonly string[]; name: (g: K) => string; tid: string; noMarks: string }) {
  const st = lab.state();
  const blend = st.blend;
  const durA = lab.durA();
  const marks = lab.marks();
  const others = clips.filter((c) => c !== st.clip);
  return (
    <>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.anim.dir')}>
        <small>{t('dienvo.anim.dir')}</small>
        <button type="button" className="dv-tl-btn" aria-pressed={st.dir === 1} onClick={() => lab.setDir(1)} data-testid={`dienvo-${tid}-fwd`}>
          {`▶ ${t('dienvo.anim.fwd')}`}
        </button>
        <button type="button" className="dv-tl-btn" aria-pressed={st.dir === -1} onClick={() => lab.setDir(-1)} data-testid={`dienvo-${tid}-rev`}>
          {`◀ ${t('dienvo.anim.rev')}`}
        </button>
      </div>
      <label className="dv-clip-row">
        <small>{t('dienvo.anim.blend_to')}</small>
        <select
          value={blend?.clip ?? ''}
          onChange={(e) => lab.setBlend(e.target.value ? { clip: e.target.value, dur: blend?.dur ?? DEFAULT_BLEND.dur, at: blend?.at ?? Math.min(durA, durA * 0.5) } : null)}
          data-testid={`dienvo-${tid}-blend`}
        >
          <option value="">{t('dienvo.anim.blend_none')}</option>
          {others.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      {blend && (
        <>
          <div className="dv-k" data-kind="num" data-testid={`dienvo-${tid}-blend-dur`}>
            <NumField
              spec={{ v: DEFAULT_BLEND.dur, min: 0, max: BLEND_MAX, step: 0.05, unit: 's' }}
              value={blend.dur}
              onEdit={(d) => lab.setBlend({ ...blend, dur: d })}
              onCommit={() => undefined}
              label={t('dienvo.anim.blend_dur')}
              id={`dv-${tid}-blend-dur`}
            />
          </div>
          <div className="dv-k" data-kind="num" data-testid={`dienvo-${tid}-blend-at`}>
            <NumField
              spec={{ v: 0, min: 0, max: Math.max(0.05, durA), step: 1 / FOOT_FPS, unit: 's' }}
              value={blend.at}
              onEdit={(a) => lab.setBlend({ ...blend, at: a })}
              onCommit={() => undefined}
              label={t('dienvo.anim.blend_at')}
              id={`dv-${tid}-blend-at`}
            />
          </div>
        </>
      )}
      <div className="dv-clip-row" data-testid={`dienvo-${tid}-marks`}>
        <small>{t('dienvo.anim.marks')}</small>
        {marks.every((m) => !m.a.length && !m.b.length) ? (
          <span className="dv-hint" data-testid={`dienvo-${tid}-nomarks`}>
            {noMarks}
          </span>
        ) : (
          <span className="dv-clip-marks">
            {marks.flatMap((m) =>
              [...m.a, ...m.b].map((k, i) => {
                const who = name(m.g);
                const src = t(k.src === 'data' ? 'dienvo.anim.src_data' : 'dienvo.anim.src_infer');
                return (
                  <button
                    key={`${m.g}:${i}`}
                    type="button"
                    className="dv-clip-mark"
                    data-kind={k.kind}
                    data-src={k.src}
                    title={who ? `${who} · ${src}` : src}
                    onClick={() => lab.seek(k.t)}
                    data-testid={`dienvo-${tid}-mark-${k.kind}`}
                  >
                    {`${who ? `${who} ` : ''}${k.kind === 'hit' ? '◆' : `○${t(`dienvo.anim.side_s.${k.side ?? 'L'}`)}`} ${sec(k.t)}`}
                  </button>
                );
              }),
            )}
          </span>
        )}
      </div>
    </>
  );
}
