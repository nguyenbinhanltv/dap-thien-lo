// Linh căn: thẻ trong bảng nhân vật và bộ chọn lúc tạo nhân vật. Dùng bộ khung `ui/u2/win`.
import './realm.css';
import { isRootId, originOpen, type RootId, ROOT_IDS } from '@dtl/shared';
import { ORIGINS, t } from '@dtl/content';
import { UiIcon } from './ContentIcon';

/** Thẻ linh căn trong bảng nhân vật. */
export function RootCard({ root }: { root: string }) {
  if (!isRootId(root)) return null;
  return (
    <div className="k-card root-card" data-root={root}>
      <span className="root-glyph" aria-hidden="true">
        <UiIcon id={`root_${root}`} fallback={t(`elem.${root}`)} />
      </span>
      <div>
        <div className="root-name">
          {t('ui.root.title')}: {t(`origin.${root}.name`)}
        </div>
        <div className="k-dim">{t(`root.${root}.desc`)}</div>
      </div>
    </div>
  );
}

/** Chọn linh căn lúc tạo nhân vật (đăng nhập): `null` = để thiên ý định đoạt. */
export function RootPicker({ value, onChange }: { value: RootId | null; onChange: (r: RootId | null) => void }) {
  return (
    <div className="root-picker">
      <label>{t('ui.root.pick')}</label>
      <div className="root-row">
        {ROOT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className={'root-opt' + (value === id ? ' sel' : '')}
            data-root={id}
            title={t(`root.${id}.desc`)}
            onClick={() => onChange(id)}
          >
            <UiIcon id={`root_${id}`} fallback={t(`elem.${id}`)} className="inline" /> {t(`origin.${id}.name`)}
          </button>
        ))}
        <button type="button" className={'root-opt rnd' + (value === null ? ' sel' : '')} onClick={() => onChange(null)}>
          {t('ui.root.random')}
        </button>
      </div>
      <div className="k-dim root-pick-desc">{value ? t(`root.${value}.desc`) : ''}</div>
      <LockedOrigins />
    </div>
  );
}

/** Tám Bản Nguyên chưa mở (TN-1): chỉ để biết phía trước còn gì, gom theo chương mở; không bấm được. */
export function LockedOrigins() {
  const locked = ORIGINS.filter((o) => !originOpen(o));
  const chapters = [...new Set(locked.map((o) => o.chapter!))].sort((a, b) => a - b);
  return (
    <div className="root-locked" data-testid="root-locked">
      <span className="root-locked-label">{t('ui.root.locked')}</span>
      {chapters.map((ch) => (
        <div key={ch} className="root-locked-row">
          <span className="root-locked-ch">
            <span aria-hidden="true">🔒</span> {t('ui.root.locked_at', { n: ch })}
          </span>
          {locked
            .filter((o) => o.chapter === ch)
            .map((o) => (
              <span
                key={o.id}
                className="root-lock"
                data-origin={o.id}
                title={t('ui.root.locked_hint', { desc: t(`origin.${o.id}.desc`), n: ch })}
              >
                {t(`origin.${o.id}.name`)}
              </span>
            ))}
        </div>
      ))}
    </div>
  );
}
