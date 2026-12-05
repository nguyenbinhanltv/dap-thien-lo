import type { KeyboardEvent } from 'react';
import { t } from '@dtl/content';
import { DV_COLS, DV_MODULES, moduleLabel, moduleSoon, type DvCol, type DvShell } from '../../../game/dienvo/modules';

const colLabel = (c: DvCol): string => (c === 'lib' ? t('dienvo.col.lib') : c === 'insp' ? t('dienvo.col.insp') : t('dienvo.col.dock'));

/**
 * Thanh mô-đun trên cùng (DV2-0a): tên phòng · Trận · Chiêu · Nhân vật · Quái · Vật phẩm · Kiểm (mô-đun chưa có cả Thư viện lẫn Thanh tra vẫn hiện,
 * kèm dấu "sắp có") · nút thu gọn từng cột (phím 1/2/3; Chơi tay Alt+1/2/3) · nút thu gọn cả bảng (F3). ←/→ đổi mô-đun khi đang ở thanh.
 */
export function ModuleBar({ shell, actionMode }: { shell: DvShell; actionMode: boolean }) {
  const cur = shell.mod;
  const onKey = (e: KeyboardEvent): void => {
    const i = DV_MODULES.indexOf(cur);
    if (e.key === 'ArrowRight') shell.setMod(DV_MODULES[(i + 1) % DV_MODULES.length]!);
    else if (e.key === 'ArrowLeft') shell.setMod(DV_MODULES[(i + DV_MODULES.length - 1) % DV_MODULES.length]!);
  };
  return (
    <header className="dv-bar">
      <b className="dv-title">{t('dienvo.title')}</b>
      <nav className="dv-mods" role="tablist" aria-label={t('dienvo.mod.label')} onKeyDown={onKey}>
        {DV_MODULES.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className="dv-mod"
            aria-selected={cur === k}
            data-soon={moduleSoon(k)}
            onClick={() => shell.setMod(k)}
            data-testid={`dienvo-mod-${k}`}
          >
            {moduleLabel(k)}
            {moduleSoon(k) && <small>{t('dienvo.mod.soon')}</small>}
          </button>
        ))}
      </nav>
      <div className="dv-bar-tools">
        {shell.shown &&
          DV_COLS.map((c, i) => (
            <button key={c} type="button" className="dv-colbtn" aria-pressed={shell.cols[c]} onClick={() => shell.toggleCol(c)} title={colLabel(c)} data-testid={`dienvo-col-${c}`}>
              <kbd>{actionMode ? `Alt+${i + 1}` : i + 1}</kbd>
              <span>{colLabel(c)}</span>
            </button>
          ))}
        <button type="button" className="dv-colbtn" aria-expanded={shell.shown} onClick={() => shell.setShown(!shell.shown)} data-testid="dienvo-toggle">
          <kbd>F3</kbd>
          <span>{shell.shown ? t('dienvo.hide') : t('dienvo.show')}</span>
        </button>
      </div>
    </header>
  );
}
