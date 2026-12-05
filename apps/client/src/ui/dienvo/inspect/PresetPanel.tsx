import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../../u2/tm';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { abKey, scenarioUrl, type AbSlot, type DvPresets, type TuneSnap } from '../../../game/dienvo/presets';
import { dvSelection } from '../../../game/dienvo/selection';
import { typingTarget } from '../../../game/dienvo/undo';

const SLOTS: readonly AbSlot[] = ['A', 'B'];

/** Số giá trị trong ảnh chụp (núm lệch gốc + thay đổi JSON). */
export const snapSize = (s: TuneSnap | null): number =>
  s ? Object.values(s.k).reduce((n, v) => n + Object.keys(v).length, 0) + Object.values(s.j ?? {}).reduce((n, ps) => n + ps.length, 0) : 0;

/** Vẽ lại khi bộ chỉnh/khe A-B đổi (dùng cả ở đầu Thanh tra và thanh trên, DV2-V). */
export function usePresets(p: DvPresets): void {
  const [, bump] = useState(0);
  useEffect(() => p.on(() => bump((n) => n + 1)), [p]);
}

/** Chép văn bản; trình duyệt chặn clipboard thì false (bảng hiện ô để tự chép). */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** URL kịch bản hiện tại: tham số chia sẻ + đối tượng đang chọn + bộ chỉnh (DV2-1c). */
export const currentScenarioUrl = (ctx: Pick<DienVoCtx, 'scene' | 'presets'>): string => scenarioUrl(location.href, ctx.scene.s, dvSelection.get(), ctx.presets.snapshot());

/** Một dòng bộ chỉnh đã lưu: tên (bấm Đổi tên thì thành ô nhập), số giá trị, Áp · →A · →B · Nhân bản · Đổi tên · Xóa. */
function PresetRow({ p, name, n }: { p: DvPresets; name: string; n: number }) {
  const [edit, setEdit] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const commit = (): void => {
    if (edit === null) return;
    if (edit.trim() === name || p.rename(name, edit)) {
      setEdit(null);
      setBad(false);
    } else setBad(true);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') commit();
    else if (e.key === 'Escape') {
      setEdit(null);
      setBad(false);
    }
  };
  return (
    <li className="dv-ps-row" data-testid="dienvo-preset" data-name={name}>
      {edit === null ? (
        <span className="dv-ps-name" title={name}>
          {name}
          <small>{t('dienvo.preset.n', { n })}</small>
        </span>
      ) : (
        <input
          className="dv-ps-in"
          value={edit}
          autoFocus
          aria-label={t('dienvo.preset.rename')}
          aria-invalid={bad}
          onChange={(e) => setEdit(e.currentTarget.value)}
          onKeyDown={onKey}
          onBlur={commit}
          data-testid="dienvo-preset-rename-in"
        />
      )}
      <span className="dv-ps-act">
        <button type="button" onClick={() => void p.apply(name)} data-testid="dienvo-preset-apply">
          {t('dienvo.preset.apply')}
        </button>
        {SLOTS.map((s) => (
          <button key={s} type="button" title={t('dienvo.preset.to_hint', { s })} onClick={() => p.assign(s, name)} data-testid={`dienvo-preset-to-${s}`}>
            {t('dienvo.preset.to', { s })}
          </button>
        ))}
        <button type="button" onClick={() => p.duplicate(name)} data-testid="dienvo-preset-dup">
          {t('dienvo.preset.dup')}
        </button>
        <button type="button" onClick={() => setEdit(name)} data-testid="dienvo-preset-rename">
          {t('dienvo.preset.rename')}
        </button>
        <button type="button" onClick={() => p.remove(name)} data-testid="dienvo-preset-del">
          {t('dienvo.preset.del')}
        </button>
      </span>
      {bad && (
        <small className="dv-ps-bad" role="alert">
          {t('dienvo.preset.rename_bad')}
        </small>
      )}
    </li>
  );
}

/**
 * Mục "Bộ chỉnh A/B" của Thanh tra (DV2-1c): hai khe A/B (bấm = áp, Lưu vào A/B = chụp trạng thái hiện tại, phím `\` đổi qua lại),
 * So A/B (bộ đo chạy cùng kịch bản cho từng khe, bảng ở mục Số đo), bộ chỉnh có tên (lưu/áp/gán khe/nhân bản/đổi tên/xóa, nhớ ở
 * localStorage), Xuất (bản vá hằng số, URL kịch bản). Logic ở game/dienvo/presets.ts (`__dienvo.presets`).
 */
export function PresetPanel({ ctx, onCompared }: { ctx: DienVoCtx; onCompared?: () => void }) {
  const p = ctx.presets;
  usePresets(p);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState('');
  const { A, B, active, names } = p.ab;
  const say = (m: string): void => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 2500);
  };
  const out = (text: string, note = ''): void => {
    if (!text) {
      setManual('');
      return say(t('dienvo.preset.no_diff'));
    }
    void copy(text).then((ok) => {
      say((ok ? t('dienvo.preset.copied') : t('dienvo.share.manual')) + (note ? ' ' + note : ''));
      setManual(ok ? '' : text);
    });
  };
  const save = (): void => {
    if (p.save(name)) setName('');
  };
  const compare = (): void => {
    setBusy(true);
    void p
      .compare(ctx.probe, 1000, ctx.time.restartable ? () => ctx.time.restart() : undefined)
      .then((r) => {
        if (r) {
          say(t('dienvo.preset.compare_done'));
          onCompared?.();
        }
      })
      .finally(() => setBusy(false));
  };
  return (
    <div className="dv-ps" data-testid="dienvo-presets" data-active={active ?? ''}>
      <div className="dv-row dv-ps-ab">
        {SLOTS.map((s) => {
          const snap = s === 'A' ? A : B;
          return (
            <button
              key={s}
              type="button"
              className="dv-ps-slot"
              aria-pressed={active === s}
              disabled={!snap}
              onClick={() => void p.use(s)}
              data-testid={`dienvo-ab-${s}`}
              data-n={snapSize(snap)}
            >
              <b>{s}</b>
              <small>{!snap ? t('dienvo.preset.empty_slot') : names[s] ? names[s] : t('dienvo.preset.n', { n: snapSize(snap) })}</small>
            </button>
          );
        })}
      </div>
      <div className="dv-row dv-tools">
        {SLOTS.map((s) => (
          <BrushButton key={s} size="s" variant="text" onClick={() => p.capture(s)} data-testid={`dienvo-ab-save-${s}`}>
            {t('dienvo.preset.capture', { s })}
          </BrushButton>
        ))}
        <BrushButton size="s" variant="text" disabled={!A || !B || busy} onClick={compare} data-testid="dienvo-ab-compare">
          {busy ? t('dienvo.preset.comparing') : t('dienvo.preset.compare')}
        </BrushButton>
      </div>
      <p className="dv-hint">{t('dienvo.preset.ab_hint')}</p>
      {p.warnings.length > 0 && (
        <div className="dv-ps-warn" role="status" data-testid="dienvo-preset-warn">
          {t('dienvo.preset.warn', { n: p.warnings.length })}
          <ul>
            {p.warnings.slice(0, 6).map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <h4 className="dv-ps-h">{t('dienvo.preset.list')}</h4>
      <div className="dv-row dv-ps-new">
        <input
          className="dv-ps-in"
          value={name}
          placeholder={t('dienvo.preset.name')}
          aria-label={t('dienvo.preset.name')}
          maxLength={60}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => (e.key === 'Enter' ? save() : undefined)}
          data-testid="dienvo-preset-name"
        />
        <BrushButton size="s" variant="text" disabled={!name.trim()} onClick={save} data-testid="dienvo-preset-save">
          {t('dienvo.preset.save')}
        </BrushButton>
      </div>
      {p.list().length ? (
        <ul className="dv-ps-list">
          {p.list().map((x) => (
            <PresetRow key={x.name} p={p} name={x.name} n={snapSize(x.snap)} />
          ))}
        </ul>
      ) : (
        <p className="dv-hint">{t('dienvo.preset.none')}</p>
      )}

      <h4 className="dv-ps-h">{t('dienvo.preset.export')}</h4>
      <div className="dv-row dv-tools">
        <BrushButton size="s" variant="text" onClick={() => out(p.patchText())} data-testid="dienvo-export-patch">
          {t('dienvo.preset.copy_patch')}
        </BrushButton>
        <BrushButton size="s" variant="text" onClick={() => out(currentScenarioUrl(ctx), ctx.liveJson.dirtyPaths().length ? t('dienvo.preset.url_no_json') : '')} data-testid="dienvo-export-url">
          {t('dienvo.preset.copy_url')}
        </BrushButton>
      </div>
      {msg && (
        <span className="dv-hint" role="status" data-testid="dienvo-preset-msg">
          {msg}
        </span>
      )}
      {manual && <textarea className="dv-wide dv-pr-manual" readOnly value={manual} onFocus={(e) => e.currentTarget.select()} data-testid="dienvo-export-manual" />}
    </div>
  );
}

/** Phím `\`: đổi khe A ↔ B (gắn ở cấp vỏ; nhường khi đang gõ trong ô chữ/số). */
export function useAbKey(p: DvPresets): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!abKey(e) || typingTarget(e.target)) return;
      e.preventDefault();
      void p.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [p]);
}
