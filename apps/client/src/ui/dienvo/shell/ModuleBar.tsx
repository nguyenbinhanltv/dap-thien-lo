import { useEffect, useState, type KeyboardEvent } from 'react';
import { t } from '@dtl/content';
import { FLAGS } from '../../../base/flags';
import { DV_COLS, DV_MODULES, moduleLabel, moduleSoon, type DvCol, type DvShell } from '../../../game/dienvo/modules';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { pickItem, type LibItem } from '../../../game/dienvo/library';
import { dvSelection, type DvSel } from '../../../game/dienvo/selection';
import { startCheck, useCheckBusy } from '../CheckButton';
import { usePresets } from '../inspect/PresetPanel';
import { copyShare } from '../share';
import { DvIco, InkMountains, InkPine, type DvIcoName } from './Deco';
import { InkArt } from './DecoArt';

const colLabel = (c: DvCol): string => (c === 'lib' ? t('dienvo.col.lib') : c === 'insp' ? t('dienvo.col.insp') : t('dienvo.col.dock'));
const COL_ICO: Record<DvCol, DvIcoName> = { lib: 'colLib', insp: 'colInsp', dock: 'colDock' };

/** Mở palette Ctrl/⌘+K (Palette.tsx nghe phím ở `window`, pha bắt): nút "Mở" của thanh trên gửi đúng phím đó. */
const openPalette = (): void => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));

/** Nút icon ấn mực vuông của thanh trên; `soon` = khóa mờ, tooltip "sắp có". */
function BarIco({ ico, label, onClick, soon, busy, testid }: { ico: DvIcoName; label: string; onClick?: () => void; soon?: boolean; busy?: boolean; testid?: string }) {
  return (
    <button
      type="button"
      className="dv-icob"
      title={soon ? t('dienvo.bar.soon_of', { name: label }) : label}
      aria-label={label}
      disabled={soon || busy}
      data-soon={soon || undefined}
      data-busy={busy || undefined}
      onClick={onClick}
      data-testid={testid}
    >
      <DvIco name={ico} size={18} />
    </button>
  );
}

/**
 * Cụm phải của thanh trên (DV2-V, theo concept): chọn Cảnh (= mục cảnh của Thư viện mô-đun Trận, áp như bấm ở Thư viện), Bộ chỉnh (áp một bộ chỉnh đã lưu của DV2-1c, như nút Áp ở mục Bộ chỉnh A/B; chưa có bộ nào thì mờ),
 * rồi các icon ấn mực Mở (palette Ctrl/⌘+K) · Lưu (chép liên kết kịch bản = Chia sẻ) · Chạy (Kiểm toàn bộ). Chỉ nối chức năng đã có.
 */
function BarTools({ ctx }: { ctx: DienVoCtx }) {
  const [sel, setSel] = useState<DvSel | null>(dvSelection.get);
  const [msg, setMsg] = useState('');
  useEffect(() => dvSelection.on(setSel), []);
  const { busy, total } = useCheckBusy();
  usePresets(ctx.presets);
  const presets = ctx.presets.list();
  const [pick, setPick] = useState('');
  const cur0 = presets.some((p) => p.name === pick) ? pick : '';
  const scenes: LibItem[] = FLAGS.dienvoGm ? [] : ctx.lib.battle.flatMap((g) => g.items);
  const cur = sel?.kind === 'scene' ? sel.id : '';
  const save = (): void => {
    void copyShare(ctx).then((r) => {
      setMsg(r.ok ? t('dienvo.share.copied') : t('dienvo.share.manual'));
      window.setTimeout(() => setMsg(''), 2500);
    });
  };
  return (
    <div className="dv-bar-tools2" data-testid="dienvo-bar-tools">
      {scenes.length > 0 && (
        <label className="dv-bar-f">
          <span>{t('dienvo.bar.scene')}</span>
          <select
            value={cur}
            onChange={(e) => {
              const it = scenes.find((x) => x.id === e.target.value);
              if (it) void pickItem(ctx, it);
            }}
            data-testid="dienvo-bar-scene"
          >
            {!cur && <option value="">{t('dienvo.bar.scene_none')}</option>}
            {scenes.map((it) => (
              <option key={it.key} value={it.id}>
                {it.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <i className="dv-bar-sep" aria-hidden="true" />
      <label className="dv-bar-f" title={presets.length ? t('dienvo.preset.list') : t('dienvo.preset.none')}>
        <span>{t('dienvo.bar.preset')}</span>
        <select
          value={cur0}
          disabled={presets.length === 0}
          onChange={(e) => {
            const name = e.target.value;
            setPick(name);
            if (name) void ctx.presets.apply(name);
          }}
          data-testid="dienvo-bar-preset"
        >
          <option value="">{t('dienvo.bar.preset_pick')}</option>
          {presets.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <i className="dv-bar-sep" aria-hidden="true" />
      <BarIco ico="open" label={t('dienvo.bar.open')} onClick={openPalette} testid="dienvo-bar-open" />
      {!FLAGS.dienvoGm && <BarIco ico="save" label={t('dienvo.bar.save')} onClick={save} testid="dienvo-bar-save" />}
      {!FLAGS.dienvoGm && <BarIco ico="run" label={busy !== null ? t('dienvo.check.busy', { n: busy, total }) : t('dienvo.check.btn')} onClick={() => startCheck(ctx)} busy={busy !== null} testid="dienvo-bar-run" />}
      {msg && (
        <span className="dv-bar-msg" role="status">
          {msg}
        </span>
      )}
    </div>
  );
}

/**
 * Thanh mô-đun trên cùng (DV2-0a; hình DV2-V theo concept): tùng mực + tên phòng (chữ có chân) · Trận · Chiêu · Nhân vật · Quái · Vật phẩm · Kiểm
 * (mô-đun đang chọn nền kim tuyến đậm; chưa có nội dung vẫn hiện kèm "sắp có") · núi xa mờ · cụm công cụ (khi có `ctx`) · nút thu gọn từng cột
 * (phím 1/2/3; Chơi tay Alt+1/2/3) · nút thu gọn cả bảng (F3). ←/→ đổi mô-đun khi đang ở thanh.
 */
export function ModuleBar({ shell, actionMode, ctx }: { shell: DvShell; actionMode: boolean; ctx?: DienVoCtx }) {
  const cur = shell.mod;
  const onKey = (e: KeyboardEvent): void => {
    const i = DV_MODULES.indexOf(cur);
    if (e.key === 'ArrowRight') shell.setMod(DV_MODULES[(i + 1) % DV_MODULES.length]!);
    else if (e.key === 'ArrowLeft') shell.setMod(DV_MODULES[(i + DV_MODULES.length - 1) % DV_MODULES.length]!);
  };
  return (
    <header className="dv-bar">
      <InkArt id="pine" artClass="dv-bar-pine-art" fallback={<InkPine className="dv-deco dv-bar-pine" />} />
      <InkArt id="mountains" artClass="dv-bar-mtn-art" fallback={<InkMountains className="dv-deco dv-bar-mtn" seed={21} />} />
      <b className="dv-title">{t('dienvo.title')}</b>
      <i className="dv-bar-sep" aria-hidden="true" />
      <nav className="dv-mods" role="tablist" aria-label={t('dienvo.mod.label')} onKeyDown={onKey}>
        {DV_MODULES.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className="dv-mod"
            aria-selected={cur === k}
            data-soon={moduleSoon(k)}
            title={moduleSoon(k) ? t('dienvo.bar.soon_of', { name: moduleLabel(k) }) : undefined}
            onClick={() => shell.setMod(k)}
            data-testid={`dienvo-mod-${k}`}
          >
            {moduleLabel(k)}
            {moduleSoon(k) && <small>{t('dienvo.mod.soon')}</small>}
          </button>
        ))}
      </nav>
      {ctx && shell.shown && <BarTools ctx={ctx} />}
      <div className="dv-bar-tools">
        {shell.shown &&
          DV_COLS.map((c, i) => (
            <button key={c} type="button" className="dv-colbtn" aria-pressed={shell.cols[c]} onClick={() => shell.toggleCol(c)} title={colLabel(c)} aria-label={colLabel(c)} data-testid={`dienvo-col-${c}`}>
              <DvIco name={COL_ICO[c]} size={15} />
              <kbd>{actionMode ? `Alt+${i + 1}` : i + 1}</kbd>
            </button>
          ))}
        <button type="button" className="dv-colbtn" aria-expanded={shell.shown} onClick={() => shell.setShown(!shell.shown)} title={shell.shown ? t('dienvo.hide') : t('dienvo.show')} data-testid="dienvo-toggle">
          <DvIco name="fold" size={15} />
          <kbd>F3</kbd>
          <span>{shell.shown ? t('dienvo.hide') : t('dienvo.show')}</span>
        </button>
      </div>
    </header>
  );
}
